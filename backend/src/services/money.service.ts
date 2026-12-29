import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../entities/user.entity';
import { DailyClosing, MoneyAccount, MoneyEntry } from '../entities/money.entity';

const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const hojeLuanda = (d = new Date()) => new Date(d.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ['POSTO', 'GUARDADO'];

type Place = { key: string; kind: 'wallet' | 'account'; id: string; name: string; accKind?: string };

@Injectable()
export class MoneyService implements OnModuleInit {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Garante que a Reserva existe (só uma). */
  async onModuleInit() {
    try {
      await this.ds.query(
        `INSERT INTO "money_accounts" ("kind","name","balance") SELECT 'RESERVA','Reserva',0 WHERE NOT EXISTS (SELECT 1 FROM "money_accounts" WHERE "kind" = 'RESERVA')`,
      );
    } catch (e) {
      console.warn('Reserva: ', (e as Error).message);
    }
  }

  private async resolve(m: EntityManager, key: string | null | undefined): Promise<Place | null> {
    if (!key) return null;
    const [type, id] = String(key).split(':');
    if (!UUID.test(id ?? '')) throw new BadRequestException('Lugar inválido.');
    if (type === 'wallet') {
      const [w] = await m.query(`SELECT "id","name" FROM "wallets" WHERE "id" = $1`, [id]);
      if (!w) throw new NotFoundException('Carteira não encontrada.');
      return { key, kind: 'wallet', id, name: w.name };
    }
    if (type === 'account') {
      const [a] = await m.query(`SELECT "id","name","kind","isActive" FROM "money_accounts" WHERE "id" = $1`, [id]);
      if (!a || !a.isActive) throw new NotFoundException('Conta não encontrada.');
      return { key, kind: 'account', id, name: a.name, accKind: a.kind };
    }
    throw new BadRequestException('Lugar inválido.');
  }

  private async bump(m: EntityManager, p: Place, delta: number, extra = '') {
    const table = p.kind === 'wallet' ? 'wallets' : 'money_accounts';
    const sql =
      delta < 0
        ? `UPDATE "${table}" SET "balance" = "balance" + $1, "updatedAt" = now() WHERE "id" = $2 AND "balance" + $1 >= 0`
        : `UPDATE "${table}" SET "balance" = "balance" + $1, "updatedAt" = now() WHERE "id" = $2`;
    const res = await m.query(sql, [delta, p.id]);
    const affected = Array.isArray(res) ? res[1] : res?.rowCount;
    if (!affected) throw new BadRequestException(`Não há dinheiro suficiente em "${p.name}" para esta saída.${extra}`);
  }

  /** Todos os lugares com os seus valores, e o total que é teu. */
  async overview() {
    const wallets = await this.ds.query(`SELECT "id","type","name","balance" FROM "wallets" ORDER BY "name"`);
    const accounts = await this.ds.query(`SELECT "id","kind","name","balance" FROM "money_accounts" WHERE "isActive" = true ORDER BY "kind","name"`);
    const [st] = await this.ds.query(`SELECT COALESCE(SUM(GREATEST("stock",0) * "costPrice"),0) AS v FROM "products" WHERE "isActive" = true`);
    const [pc] = await this.ds.query(`SELECT COALESCE(SUM("currentCashBalance"),0) AS v FROM "sale_points"`);
    const w = wallets.map((x: any) => ({ key: `wallet:${x.id}`, id: x.id, type: x.type, name: x.name, balance: Number(x.balance) }));
    const a = accounts.map((x: any) => ({ key: `account:${x.id}`, id: x.id, kind: x.kind, name: x.name, balance: Number(x.balance) }));
    const reserva = a.filter((x: any) => x.kind === 'RESERVA').reduce((s: number, x: any) => s + x.balance, 0);
    const postos = a.filter((x: any) => x.kind === 'POSTO').reduce((s: number, x: any) => s + x.balance, 0);
    const guardado = a.filter((x: any) => x.kind === 'GUARDADO').reduce((s: number, x: any) => s + x.balance, 0);
    const saldo = w.reduce((s: number, x: any) => s + x.balance, 0);
    const stockCost = Number(st.v);
    const pointsCash = Number(pc.v);
    return {
      wallets: w,
      accounts: a,
      totals: {
        reserva: r2(reserva),
        saldo: r2(saldo),
        postos: r2(postos),
        stockCost: r2(stockCost),
        pointsCash: r2(pointsCash),
        mine: r2(reserva + saldo + postos + stockCost + pointsCash),
        guardado: r2(guardado),
        withMe: r2(reserva + saldo + postos + stockCost + pointsCash + guardado),
      },
    };
  }

  async createAccount(b: any, user: User) {
    const kind = String(b?.kind ?? '').toUpperCase();
    if (!KINDS.includes(kind)) throw new BadRequestException('Tipo de conta inválido (POSTO ou GUARDADO).');
    const name = String(b?.name ?? '').trim();
    if (name.length < 2) throw new BadRequestException('Dê um nome à conta (ex.: Cabo Ledo).');
    const opening = b?.openingBalance === undefined || b?.openingBalance === '' ? 0 : r2(Number(String(b.openingBalance).replace(',', '.')));
    if (!Number.isFinite(opening) || opening < 0) throw new BadRequestException('Saldo inicial inválido.');
    return this.ds.transaction(async (m) => {
      const dup = await m.query(`SELECT 1 FROM "money_accounts" WHERE lower("name") = lower($1) AND "isActive" = true`, [name]);
      if (dup.length) throw new BadRequestException('Já existe uma conta com esse nome.');
      const acc = await m.save(MoneyAccount, m.create(MoneyAccount, { kind, name, balance: opening }));
      if (opening > 0) {
        await m.save(
          MoneyEntry,
          m.create(MoneyEntry, {
            day: hojeLuanda(), fromKey: null, fromName: null, toKey: `account:${acc.id}`, toName: name, amount: opening,
            category: kind === 'GUARDADO' ? 'DEPOSITO_TERCEIRO' : 'ABERTURA', note: 'Saldo inicial', userName: user.name,
          }),
        );
      }
      return acc;
    });
  }

  /**
   * Mover dinheiro. from/to são "wallet:<id>" ou "account:<id>"; vazio = de fora / para fora.
   * Tira de um lugar e põe noutro na mesma transacção (o total só muda quando entra ou sai de fora).
   */
  async move(b: any, user: User) {
    const amount = r2(Number(String(b?.amount ?? '').replace(',', '.')));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) throw new BadRequestException('Valor inválido.');
    const fromKey = b?.from ? String(b.from) : null;
    const toKey = b?.to ? String(b.to) : null;
    if (!fromKey && !toKey) throw new BadRequestException('Escolha de onde sai ou para onde vai.');
    if (fromKey === toKey) throw new BadRequestException('A origem e o destino não podem ser iguais.');
    const note = String(b?.note ?? '').trim() || null;
    const opening = b?.opening === true;
    return this.ds.transaction(async (m) => {
      const from = await this.resolve(m, fromKey);
      const to = await this.resolve(m, toKey);
      const fromG = from?.accKind === 'GUARDADO';
      const toG = to?.accKind === 'GUARDADO';
      if ((fromG && to) || (toG && from)) throw new BadRequestException('O dinheiro guardado de terceiros não se mistura com o teu: use "entrada de fora" (depósito) ou "saída para fora" (devolução).');
      if ((!from || !to) && (!note || note.length < 3)) throw new BadRequestException('Escreva uma nota (de onde veio ou para que foi).');
      let category = 'TRANSFERENCIA';
      if (!from && to) category = toG ? 'DEPOSITO_TERCEIRO' : opening ? 'ABERTURA' : 'ENTRADA';
      if (from && !to) category = fromG ? 'DEVOLUCAO_TERCEIRO' : 'SAIDA';
      if (from) await this.bump(m, from, -amount);
      if (to) await this.bump(m, to, +amount);
      return m.save(
        MoneyEntry,
        m.create(MoneyEntry, {
          day: hojeLuanda(), fromKey: from?.key ?? null, fromName: from?.name ?? null, toKey: to?.key ?? null, toName: to?.name ?? null,
          amount, category, note, userName: user.name,
        }),
      );
    });
  }

  async entries(limit = 300) {
    const rows = await this.ds.query(`SELECT * FROM "money_entries" ORDER BY "createdAt" DESC LIMIT $1`, [Math.min(Math.max(limit, 1), 1000)]);
    return rows.map((r: any) => ({ ...r, amount: Number(r.amount), day: String(r.day).slice(0, 10) }));
  }

  /** Antes de fechar: o que o sistema diz que existe e o que aconteceu hoje. */
  async closingPreview(day = hojeLuanda()) {
    const ov = await this.overview();
    const [mv] = await this.ds.query(
      `SELECT COUNT(*)::int AS "n",
              COALESCE(SUM("amount") FILTER (WHERE "fromKey" IS NULL),0) AS "in",
              COALESCE(SUM("amount") FILTER (WHERE "toKey" IS NULL),0) AS "out"
         FROM "money_entries" WHERE "day" = $1`,
      [day],
    );
    const [sal] = await this.ds.query(
      `SELECT COALESCE(SUM(ii."totalPrice") FILTER (WHERE ii."productId" IS NULL),0) AS "saldo",
              COALESCE(SUM(ii."totalPrice") FILTER (WHERE ii."productId" IS NOT NULL),0) AS "cantina"
         FROM "invoice_items" ii JOIN "invoices" i ON i."id" = ii."invoiceId"
        WHERE i."status" <> 'ANULADA' AND (i."createdAt" AT TIME ZONE 'Africa/Luanda')::date = $1::date`,
      [day],
    );
    const [done] = await this.ds.query(`SELECT * FROM "daily_closings" WHERE "day" = $1`, [day]);
    const places = [
      ...ov.wallets.map((w: any) => ({ key: w.key, name: w.name, balance: w.balance })),
      ...ov.accounts.filter((a: any) => a.kind !== 'GUARDADO').map((a: any) => ({ key: a.key, name: a.name, balance: a.balance })),
      ...ov.accounts.filter((a: any) => a.kind === 'GUARDADO').map((a: any) => ({ key: a.key, name: a.name + ' (de terceiros)', balance: a.balance })),
    ];
    return {
      day,
      places,
      totals: ov.totals,
      movements: { count: mv.n, in: Number(mv.in), out: Number(mv.out) },
      sales: { saldo: Number(sal.saldo), cantina: Number(sal.cantina) },
      closed: done ? { id: done.id, userName: done.userName, createdAt: done.createdAt, totalDifference: Number(done.totalDifference) } : null,
    };
  }

  async closeDay(b: any, user: User) {
    const day = b?.day && /^\d{4}-\d{2}-\d{2}$/.test(String(b.day)) ? String(b.day) : hojeLuanda();
    if (day !== hojeLuanda()) throw new BadRequestException('Só pode fechar o dia de hoje.');
    const pv = await this.closingPreview(day);
    const counted: Record<string, number> = {};
    let totalDifference = 0;
    for (const [k, v] of Object.entries(b?.counted ?? {})) {
      const place = pv.places.find((p: any) => p.key === k);
      if (!place) continue;
      const n = r2(Number(String(v).replace(',', '.')));
      if (!Number.isFinite(n) || n < 0) throw new BadRequestException(`Valor contado inválido em "${place.name}".`);
      counted[k] = n;
      totalDifference += n - place.balance;
    }
    const repo = this.ds.getRepository(DailyClosing);
    const existing = await repo.findOne({ where: { day } });
    const data = { day, snapshot: { places: pv.places, totals: pv.totals, movements: pv.movements, sales: pv.sales }, counted, totalDifference: r2(totalDifference), note: String(b?.note ?? '').trim() || null, userName: user.name };
    const saved = existing ? await repo.save(repo.merge(existing, data)) : await repo.save(repo.create(data));
    return { id: saved.id, day, totalDifference: saved.totalDifference };
  }

  async closings() {
    const rows = await this.ds.query(`SELECT * FROM "daily_closings" ORDER BY "day" DESC LIMIT 60`);
    return rows.map((r: any) => ({ ...r, day: String(r.day).slice(0, 10), totalDifference: Number(r.totalDifference) }));
  }
}
