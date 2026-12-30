import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { User, UserRole } from '../entities/user.entity';
import { addCash, onlyOpenShiftId } from '../cash.util';
import { SalePoint } from '../entities/sale-point.entity';
import { Shift, ShiftStatus } from '../entities/shift.entity';
import { CashExpense } from '../entities/cash-expense.entity';
import { BalanceAdjustment, TargetType } from '../entities/balance-adjustment.entity';

@Injectable()
export class PointsService {
  constructor(
    @InjectRepository(SalePoint)
    private readonly pointRepo: Repository<SalePoint>,
    @InjectRepository(Shift)
    private readonly shiftRepo: Repository<Shift>,
    @InjectRepository(CashExpense)
    private readonly expenseRepo: Repository<CashExpense>,
    @InjectRepository(BalanceAdjustment)
    private readonly adjustmentRepo: Repository<BalanceAdjustment>,
    @InjectDataSource()
    private readonly ds: DataSource,
  ) {}

  /** Administrador vê todos os pontos; operador só o seu. */
  async findAll(user?: User) {
    if (user && user.role !== UserRole.ADMIN) {
      if (!user.salePointId) return [];
      return this.pointRepo.find({ where: { id: user.salePointId } });
    }
    return this.pointRepo.find({ order: { name: 'ASC' } });
  }

  /** O turno aberto do próprio utilizador (se tiver). */
  async myShift(user: User) {
    const shift = await this.shiftRepo.findOne({
      where: { userId: user.id, status: ShiftStatus.OPEN },
      order: { openedAt: 'DESC' },
    });
    if (!shift) return { shift: null };
    return {
      shift: {
        id: shift.id,
        pointId: shift.salePoint?.id,
        openedAt: shift.openedAt,
        openingCash: Number(shift.openingCash),
        cashBalance: shift.cashBalance === null ? null : Number(shift.cashBalance),
      },
    };
  }

  private assertOwnPoint(user: User, pointId: string) {
    if (user.role !== UserRole.ADMIN && user.salePointId !== pointId) {
      throw new ForbiddenException('Só pode trabalhar no seu ponto de venda.');
    }
  }

  // Ajustar Saldo com Histórico de Auditoria
  async adjustCashBalance(
    pointId: string,
    newBalance: number,
    reason: string,
    operatorName: string,
  ) {
    const point = await this.pointRepo.findOneBy({ id: pointId });
    if (!point) throw new NotFoundException('Ponto não encontrado');

    const previousBalance = Number(point.currentCashBalance);
    const targetBalance = Number(newBalance);
    const diff = targetBalance - previousBalance;

    const savedPoint = await this.ds.transaction(async (m) => {
      const shiftId = await onlyOpenShiftId(m, point.id);
      await addCash(m, point.id, diff, shiftId);
      await m.query(`UPDATE "sale_points" SET "currentCashBalance" = $1 WHERE "id" = $2`, [targetBalance, point.id]);
      return (await m.findOne(SalePoint, { where: { id: point.id } }))!;
    });

    const adjustment = this.adjustmentRepo.create({
      targetType: TargetType.SALE_POINT,
      targetId: point.id,
      targetName: point.name,
      previousBalance,
      newBalance: targetBalance,
      difference: diff,
      reason: reason || 'Retificação de saldo em caixa',
      adjustedBy: operatorName || 'Operador',
    });
    await this.adjustmentRepo.save(adjustment);

    return { point: savedPoint, adjustment };
  }

  // Obter Histórico de Ajustes
  async getAdjustments(pointId?: string) {
    if (pointId) {
      return this.adjustmentRepo.find({
        where: { targetId: pointId },
        order: { createdAt: 'DESC' },
        take: 50,
      });
    }
    return this.adjustmentRepo.find({ order: { createdAt: 'DESC' }, take: 100 });
  }

  // Criar novo Ponto de Venda
  async createPoint(data: { name: string; location?: string; assignedOperatorName?: string; initialCash?: number }) {
    if (!data?.name?.trim()) throw new BadRequestException('Dê um nome ao ponto de venda.');
    await this.assertNameFree(data.name);
    const point = this.pointRepo.create({
      name: data.name.trim(),
      location: data.location || 'Luanda',
      assignedOperatorName: data.assignedOperatorName || null,
      currentCashBalance: data.initialCash || 0,
      isOpen: false,
    });
    return this.pointRepo.save(point);
  }

  // Atualizar / Renomear Ponto e alocar operador
  async updatePoint(id: string, data: { name?: string; location?: string; assignedOperatorName?: string }) {
    const point = await this.pointRepo.findOneBy({ id });
    if (!point) throw new NotFoundException('Ponto não encontrado');

    if (data.name !== undefined) {
      if (!data.name.trim()) throw new BadRequestException('O nome do ponto não pode ficar vazio.');
      await this.assertNameFree(data.name, id);
      point.name = data.name.trim();
    }
    if (data.location !== undefined) point.location = data.location;
    if (data.assignedOperatorName !== undefined) point.assignedOperatorName = data.assignedOperatorName;

    return this.pointRepo.save(point);
  }

  // Registar Saída / Despesa de Dinheiro no Ponto
  async addExpense(pointId: string, amount: number, reason: string, user: User) {
    this.assertOwnPoint(user, pointId);
    const point = await this.pointRepo.findOneBy({ id: pointId });
    if (!point) throw new NotFoundException('Ponto não encontrado');
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) throw new BadRequestException('Valor da saída inválido.');
    if (!String(reason ?? '').trim()) throw new BadRequestException('Escreva o motivo da saída.');

    return this.ds.transaction(async (m) => {
      const shift = await m.findOne(Shift, { where: { salePoint: { id: pointId }, status: ShiftStatus.OPEN, userId: user.id } });
      if (user.role !== UserRole.ADMIN && !shift) throw new BadRequestException('Abra o seu turno antes de registar saídas.');
      const limit = shift && shift.cashBalance !== null ? Number(shift.cashBalance) : Number(point.currentCashBalance);
      if (limit < value) throw new BadRequestException('Dinheiro em caixa insuficiente para esta saída.');
      await addCash(m, pointId, -value, shift?.id);
      return m.save(CashExpense, m.create(CashExpense, { salePoint: point, amount: value, reason: String(reason).trim(), operatorName: user.name }));
    });
  }

  // Listar saídas de caixa
  async getExpenses(pointId?: string) {
    if (pointId) {
      return this.expenseRepo.find({
        where: { salePoint: { id: pointId } },
        order: { createdAt: 'DESC' },
        take: 50,
      });
    }
    return this.expenseRepo.find({ order: { createdAt: 'DESC' }, take: 50 });
  }

  async openShift(pointId: string, operatorName: string, openingCash: number, user: User) {
    this.assertOwnPoint(user, pointId);
    const opening = Number(openingCash);
    if (!Number.isFinite(opening) || opening < 0) throw new BadRequestException('Fundo de caixa inicial inválido.');
    const point = await this.pointRepo.findOneBy({ id: pointId });
    if (!point) throw new NotFoundException('Ponto não encontrado');

    return this.ds.transaction(async (m) => {
      const mine = await m.findOne(Shift, { where: { userId: user.id, status: ShiftStatus.OPEN } });
      if (mine) throw new BadRequestException('Já tem um turno aberto. Feche-o antes de abrir outro.');
      const others = await m.count(Shift, { where: { salePoint: { id: pointId }, status: ShiftStatus.OPEN } });
      const label = user.role === UserRole.ADMIN && operatorName?.trim() ? operatorName.trim() : user.name;

      const shift = await m.save(
        Shift,
        m.create(Shift, {
          salePoint: point,
          operatorName: label,
          userId: user.id,
          openedAt: new Date(),
          openingCash: opening,
          cashBalance: opening,
          status: ShiftStatus.OPEN,
        }),
      );

      if (others === 0) {
        // Primeiro turno do ponto: o fundo declarado passa a ser o dinheiro do ponto.
        // Se for diferente do que o sistema tinha, fica registado como ajuste (auditoria).
        const before = Number(point.currentCashBalance);
        if (before !== opening) {
          await m.save(
            BalanceAdjustment,
            m.create(BalanceAdjustment, {
              targetType: TargetType.SALE_POINT,
              targetId: point.id,
              targetName: point.name,
              previousBalance: before,
              newBalance: opening,
              difference: opening - before,
              reason: `Abertura de turno por ${label}: fundo de caixa declarado`,
              adjustedBy: user.name,
            }),
          );
        }
        await m.query(`UPDATE "sale_points" SET "currentCashBalance" = $1, "updatedAt" = now() WHERE "id" = $2`, [opening, pointId]);
      } else {
        // Já há outro operador com caixa aberto: o fundo deste soma-se ao dinheiro do ponto
        await addCash(m, pointId, opening, null);
      }
      await m.query(`UPDATE "sale_points" SET "isOpen" = true, "currentOperatorName" = $1, "updatedAt" = now() WHERE "id" = $2`, [label, pointId]);
      const fresh = await m.findOne(SalePoint, { where: { id: pointId } });
      return { point: fresh, shift };
    });
  }

  async closeShift(pointId: string, declaredCash: number, user: User) {
    this.assertOwnPoint(user, pointId);
    const declared = Number(declaredCash);
    if (!Number.isFinite(declared) || declared < 0) throw new BadRequestException('Valor contado inválido.');
    const point = await this.pointRepo.findOneBy({ id: pointId });
    if (!point) throw new NotFoundException('Ponto não encontrado');

    return this.ds.transaction(async (m) => {
      let openShift = await m.findOne(Shift, {
        where: { salePoint: { id: pointId }, status: ShiftStatus.OPEN, userId: user.id },
        order: { openedAt: 'DESC' },
      });
      // Turno antigo (aberto antes do login existir): o administrador pode fechá-lo
      if (!openShift && user.role === UserRole.ADMIN) {
        openShift = await m.findOne(Shift, {
          where: { salePoint: { id: pointId }, status: ShiftStatus.OPEN, userId: IsNull() },
          order: { openedAt: 'DESC' },
        });
      }
      // Caixa do operador; turnos antigos (sem caixa próprio) usam o caixa do ponto
      const calculatedCash =
        openShift && openShift.cashBalance !== null ? Number(openShift.cashBalance) : Number(point.currentCashBalance);
      const difference = declared - calculatedCash;

      let savedShift: Shift | null = null;
      if (openShift) {
        openShift.status = ShiftStatus.CLOSED;
        openShift.closedAt = new Date();
        openShift.closingCashCalculated = calculatedCash;
        openShift.closingCashDeclared = declared;
        openShift.notes =
          difference === 0
            ? 'Caixa sem discrepâncias (Perfeito)'
            : difference > 0
            ? `Sobra de caixa de +${difference.toLocaleString('pt-AO')} Kz`
            : `Quebra de caixa de ${difference.toLocaleString('pt-AO')} Kz`;
        savedShift = await m.save(Shift, openShift);
      }

      const stillOpen = await m.find(Shift, { where: { salePoint: { id: pointId }, status: ShiftStatus.OPEN }, order: { openedAt: 'DESC' } });
      // Há outro turno ainda aberto: o dinheiro deste turno sai do caixa do ponto (vai com quem fechou).
      // Sem isto, o fundo seria somado outra vez na próxima abertura e o caixa inflacionava.
      if (openShift && stillOpen.length > 0) {
        await m.query(`UPDATE "sale_points" SET "currentCashBalance" = GREATEST("currentCashBalance" - $1, 0), "updatedAt" = now() WHERE "id" = $2`, [calculatedCash, pointId]);
      }
      await m.query(`UPDATE "sale_points" SET "isOpen" = $1, "currentOperatorName" = $2, "updatedAt" = now() WHERE "id" = $3`, [
        stillOpen.length > 0,
        stillOpen[0]?.operatorName ?? null,
        pointId,
      ]);
      const fresh = await m.findOne(SalePoint, { where: { id: pointId } });
      return { success: true, point: fresh, shift: savedShift, calculatedCash, declaredCash: declared, difference };
    });
  }

  /** Nomes de pontos e carteiras não podem repetir-se: as transferências usam o nome. */
  private async assertNameFree(name: string, ignoreId?: string) {
    const wanted = name.trim().toLowerCase();
    const points = await this.pointRepo.find();
    if (points.some((p) => p.id !== ignoreId && p.name.trim().toLowerCase() === wanted)) {
      throw new BadRequestException(`Já existe um ponto chamado "${name.trim()}".`);
    }
    const reserved = ['caixa geral', 'mseller', 'afrimoney', 'telplay'];
    if (reserved.some((r) => wanted.startsWith(r))) {
      throw new BadRequestException('Esse nome está reservado a uma carteira. Escolha outro.');
    }
  }

  /**
   * Cria o ponto inicial só na primeira vez (base de dados vazia), com 0 Kz e fechado.
   * Não inventa saldos nem operadores.
   */
  async seedDefaultPoints() {
    const count = await this.pointRepo.count();
    if (count === 0) {
      await this.pointRepo.save([
        {
          name: 'Ponto Morro Bento (Sede)',
          location: 'Distrito Urbano de Samba, Morro Bento, junto ao Imetro',
          currentCashBalance: 0,
          isOpen: false,
        },
      ]);
    }
  }
}
