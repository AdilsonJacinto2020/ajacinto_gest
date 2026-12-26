import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { User, UserRole } from '../entities/user.entity';
import { SalePoint } from '../entities/sale-point.entity';
import { timingSafeEqual } from 'crypto';
import { hashPassword, signToken, verifyPassword } from '../auth/auth.util';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME = /^[a-z0-9._-]{3,30}$/;

/** Tentativas falhadas por utilizador (em memória; trava 5 erros durante 5 minutos). */
const fails = new Map<string, { n: number; until: number }>();
/** Tentativas falhadas de recuperação (globais: 5 erros trava 15 minutos). */
const recoverFails = { n: 0, until: 0 };

@Injectable()
export class UsersService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async view(u: User) {
    let salePointName: string | null = null;
    if (u.salePointId) {
      const p = await this.ds.getRepository(SalePoint).findOne({ where: { id: u.salePointId } });
      salePointName = p?.name ?? null;
    }
    const admin = u.role === UserRole.ADMIN;
    return {
      id: u.id,
      name: u.name,
      username: u.username,
      phone: u.phone,
      role: u.role,
      isActive: u.isActive,
      canSellBalance: admin || u.canSellBalance,
      canSellProducts: admin || u.canSellProducts,
      salePointId: u.salePointId,
      salePointName,
    };
  }

  async status() {
    const n = await this.ds.getRepository(User).count();
    return { needsSetup: n === 0, setupKeyRequired: !!(process.env.ADMIN_SETUP_KEY || process.env.ADMIN_RESET_KEY) };
  }

  /** Cria o primeiro administrador. Só funciona enquanto não existir nenhum utilizador. */
  async setup(b: { name: string; username: string; password: string; setupKey?: string }) {
    const key = process.env.ADMIN_SETUP_KEY || process.env.ADMIN_RESET_KEY;
    if (key && b?.setupKey !== key) throw new ForbiddenException('Chave de configuração incorrecta.');
    const data = this.check(b, true);
    return this.ds.transaction(async (m) => {
      if ((await m.count(User)) > 0) throw new ForbiddenException('O sistema já está configurado. Entre com o seu utilizador.');
      const u = await m.save(
        User,
        m.create(User, {
          name: data.name,
          username: data.username,
          role: UserRole.ADMIN,
          isActive: true,
          canSellBalance: true,
          canSellProducts: true,
          passwordHash: hashPassword(b.password),
        }),
      );
      return { token: signToken(u.id), user: await this.view(u) };
    });
  }

  async login(username: string, password: string) {
    const uname = String(username ?? '').trim().toLowerCase();
    const f = fails.get(uname);
    if (f && f.n >= 5 && f.until > Date.now()) {
      throw new UnauthorizedException('Demasiadas tentativas. Espere 5 minutos e tente de novo.');
    }
    const u = await this.ds.getRepository(User).createQueryBuilder('u').addSelect('u.passwordHash').where('u.username = :n', { n: uname }).getOne();
    if (!u || !u.isActive || !verifyPassword(String(password ?? ''), u.passwordHash)) {
      const cur = fails.get(uname);
      fails.set(uname, { n: (cur && cur.until > Date.now() ? cur.n : 0) + 1, until: Date.now() + 5 * 60000 });
      throw new UnauthorizedException('Utilizador ou senha incorrectos.');
    }
    fails.delete(uname);
    return { token: signToken(u.id), user: await this.view(u) };
  }

  /**
   * Recuperar o acesso do administrador (esqueceu a senha).
   * Exige a chave do servidor (ADMIN_SETUP_KEY ou ADMIN_RESET_KEY, definida na Vercel) — só quem controla o servidor a tem.
   */
  async recoverAdmin(b: { username?: string; newPassword?: string; key?: string }) {
    const serverKey = process.env.ADMIN_SETUP_KEY || process.env.ADMIN_RESET_KEY;
    if (!serverKey) throw new ForbiddenException('Recuperação desactivada: defina ADMIN_SETUP_KEY (ou ADMIN_RESET_KEY) no servidor e volte a publicar.');
    if (recoverFails.n >= 5 && recoverFails.until > Date.now()) throw new UnauthorizedException('Demasiadas tentativas. Espere 15 minutos.');
    const given = Buffer.from(String(b?.key ?? ''));
    const real = Buffer.from(serverKey);
    const ok = given.length === real.length && timingSafeEqual(given, real);
    if (!ok) {
      recoverFails.n = (recoverFails.until > Date.now() ? recoverFails.n : 0) + 1;
      recoverFails.until = Date.now() + 15 * 60000;
      throw new ForbiddenException('Chave incorrecta.');
    }
    recoverFails.n = 0;
    if (String(b?.newPassword ?? '').length < 6) throw new BadRequestException('A nova senha precisa de pelo menos 6 caracteres.');
    const uname = String(b?.username ?? '').trim().toLowerCase();
    const repo = this.ds.getRepository(User);
    const u = await repo.findOne({ where: { username: uname } });
    if (!u || u.role !== UserRole.ADMIN) throw new NotFoundException('Não existe um administrador com esse utilizador.');
    await repo.update(u.id, { passwordHash: hashPassword(String(b.newPassword)), isActive: true });
    fails.delete(uname);
    return { token: signToken(u.id), user: await this.view(u) };
  }

  async changeOwnPassword(userId: string, current: string, next: string) {
    if (String(next ?? '').length < 6) throw new BadRequestException('A nova senha precisa de pelo menos 6 caracteres.');
    const u = await this.ds.getRepository(User).createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id: userId }).getOne();
    if (!u || !verifyPassword(String(current ?? ''), u.passwordHash)) throw new BadRequestException('A senha actual está incorrecta.');
    await this.ds.getRepository(User).update(userId, { passwordHash: hashPassword(next) });
    return { ok: true };
  }

  async list() {
    const users = await this.ds.getRepository(User).find({ order: { createdAt: 'ASC' } });
    return Promise.all(users.map((u) => this.view(u)));
  }

  async create(b: any) {
    const data = this.check(b, true);
    const repo = this.ds.getRepository(User);
    if (await repo.findOne({ where: { username: data.username } })) throw new BadRequestException('Esse nome de utilizador já existe.');
    const salePointId = await this.pointId(b.salePointId);
    if (!salePointId) throw new BadRequestException('Escolha o ponto de venda do operador.');
    if (!b.canSellBalance && !b.canSellProducts) throw new BadRequestException('Marque pelo menos uma coisa que o operador pode vender.');
    const u = await repo.save(
      repo.create({
        name: data.name,
        username: data.username,
        phone: b.phone?.trim() || null,
        role: UserRole.OPERATOR,
        isActive: true,
        canSellBalance: !!b.canSellBalance,
        canSellProducts: !!b.canSellProducts,
        salePointId,
        passwordHash: hashPassword(b.password),
      }),
    );
    return this.view(u);
  }

  async update(id: string, b: any, actor: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Utilizador não encontrado.');
    const repo = this.ds.getRepository(User);
    const u = await repo.findOne({ where: { id } });
    if (!u) throw new NotFoundException('Utilizador não encontrado.');
    const patch: Partial<User> = {};
    if (b.name !== undefined) {
      if (!String(b.name).trim()) throw new BadRequestException('O nome não pode ficar vazio.');
      patch.name = String(b.name).trim();
    }
    if (b.phone !== undefined) patch.phone = String(b.phone).trim() || null;
    if (u.role !== UserRole.ADMIN) {
      if (b.canSellBalance !== undefined) patch.canSellBalance = !!b.canSellBalance;
      if (b.canSellProducts !== undefined) patch.canSellProducts = !!b.canSellProducts;
      if (b.salePointId !== undefined) {
        const pid = await this.pointId(b.salePointId);
        if (!pid) throw new BadRequestException('Escolha o ponto de venda.');
        patch.salePointId = pid;
      }
    }
    if (b.isActive !== undefined) {
      if (u.id === actor.id && !b.isActive) throw new BadRequestException('Não pode desactivar o seu próprio utilizador.');
      patch.isActive = !!b.isActive;
    }
    if (b.newPassword) {
      if (String(b.newPassword).length < 6) throw new BadRequestException('A senha precisa de pelo menos 6 caracteres.');
      patch.passwordHash = hashPassword(String(b.newPassword));
    }
    await repo.update(id, patch);
    return this.view((await repo.findOne({ where: { id } }))!);
  }

  private check(b: any, withPassword: boolean) {
    const name = String(b?.name ?? '').trim();
    const username = String(b?.username ?? '').trim().toLowerCase();
    if (!name) throw new BadRequestException('Escreva o nome.');
    if (!USERNAME.test(username)) throw new BadRequestException('Utilizador: 3 a 30 caracteres (letras, números, ponto, traço).');
    if (withPassword && String(b?.password ?? '').length < 6) throw new BadRequestException('A senha precisa de pelo menos 6 caracteres.');
    return { name, username };
  }

  private async pointId(id: any): Promise<string | null> {
    if (!id) return null;
    if (!UUID.test(String(id))) throw new NotFoundException('Ponto de venda não encontrado.');
    const p = await this.ds.getRepository(SalePoint).findOne({ where: { id: String(id) } });
    if (!p) throw new NotFoundException('Ponto de venda não encontrado.');
    return p.id;
  }
}
