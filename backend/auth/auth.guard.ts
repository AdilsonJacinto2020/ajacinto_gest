import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { User, UserRole } from '../entities/user.entity';
import { ADMIN_ONLY, IS_PUBLIC } from './decorators';
import { readToken } from './auth.util';

/** Protege TODAS as rotas. Carrega o utilizador da base de dados em cada pedido (permissões sempre actuais). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    if (req.method === 'OPTIONS') return true;
    const header: string = req.headers?.authorization || '';
    const userId = readToken(header.startsWith('Bearer ') ? header.slice(7) : undefined);
    if (!userId) throw new UnauthorizedException('Sessão inválida ou expirada. Entre de novo.');

    const user = await this.ds.getRepository(User).findOne({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException('Utilizador inactivo ou inexistente.');
    req.user = user;

    if (this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY, targets) && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Só o administrador pode fazer isto.');
    }
    return true;
  }
}
