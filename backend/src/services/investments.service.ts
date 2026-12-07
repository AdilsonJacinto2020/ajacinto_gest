import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Investment, InvestmentMovement } from '../entities/investment.entity';

const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class InvestmentsService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Lista investimentos com o que já foi pago e o que ainda se deve. */
  async findAll() {
    const invs = await this.ds.getRepository(Investment).find({ order: { createdAt: 'DESC' } });
    const movs = await this.ds.getRepository(InvestmentMovement).find({ order: { createdAt: 'DESC' } });
    return invs.map((i) => {
      const mine = movs.filter((m) => m.investmentId === i.id);
      const sum = (t: string) => r2(mine.filter((m) => m.type === t).reduce((s, m) => s + Number(m.amount), 0));
      const returned = sum('DEVOLUCAO');
      const interestPaid = sum('JUROS');
      const outstanding = r2(Math.max(Number(i.amount) - returned, 0));
      return {
        ...i,
        amount: Number(i.amount),
        monthlyRate: Number(i.monthlyRate),
        returned,
        interestPaid,
        outstanding,
        monthlyInterest: r2((outstanding * Number(i.monthlyRate)) / 100),
        movements: mine.map((m) => ({ ...m, amount: Number(m.amount) })),
      };
    });
  }

  async create(b: { investorName: string; amount: number; monthlyRate?: number; startDate?: string; termMonths?: number; notes?: string }) {
    const name = String(b?.investorName || '').trim();
    const amount = r2(Number(b?.amount));
    const rate = Number(b?.monthlyRate ?? 0);
    const term = Number(b?.termMonths ?? 12);
    if (!name) throw new BadRequestException('Escreva o nome do investidor.');
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Valor do investimento inválido.');
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new BadRequestException('Taxa mensal inválida (0 a 100).');
    if (!Number.isInteger(term) || term < 1 || term > 120) throw new BadRequestException('Prazo inválido (1 a 120 meses).');
    const start = b?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(b.startDate) ? b.startDate : new Date().toISOString().slice(0, 10);
    const repo = this.ds.getRepository(Investment);
    return repo.save(repo.create({ investorName: name, amount, monthlyRate: rate, termMonths: term, startDate: start, notes: b?.notes?.trim() || null }));
  }

  /** Regista um pagamento ao investidor (juros ou devolução). Tudo numa transacção. */
  async addMovement(id: string, b: { type: string; amount: number; note?: string }) {
    if (!UUID.test(String(id))) throw new NotFoundException('Investimento não encontrado.');
    const type = String(b?.type || '').toUpperCase();
    if (type !== 'JUROS' && type !== 'DEVOLUCAO') throw new BadRequestException('Tipo inválido (JUROS ou DEVOLUCAO).');
    const amount = r2(Number(b?.amount));
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Valor inválido.');
    return this.ds.transaction(async (m) => {
      const inv = await m.findOne(Investment, { where: { id } });
      if (!inv) throw new NotFoundException('Investimento não encontrado.');
      if (type === 'DEVOLUCAO') {
        const [{ s }] = await m.query(
          `SELECT COALESCE(SUM("amount"),0) AS s FROM "investment_movements" WHERE "investmentId" = $1 AND "type" = 'DEVOLUCAO'`,
          [id],
        );
        const left = r2(Number(inv.amount) - Number(s));
        if (amount > left) throw new BadRequestException(`Só falta devolver ${left.toLocaleString('pt-AO')} Kz deste investimento.`);
      }
      return m.save(InvestmentMovement, m.create(InvestmentMovement, { investmentId: id, type, amount, note: b?.note?.trim() || null }));
    });
  }
}
