import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Product, StockMovement } from '../entities/product.entity';
import { User, UserRole } from '../entities/user.entity';
import { UNITS, addLot, consumeLots, round3, validQty } from '../stock.util';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const intOf = (v: any) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(String(v).replace(',', '.')) : NaN);
const unitOf = (v: any) => {
  const u = String(v ?? 'UN').toUpperCase();
  if (!UNITS[u]) throw new BadRequestException('Unidade inválida (use UN, KG, LT, CX ou SC).');
  return u;
};
const DAY = 86400000;

/** Regista um movimento de stock (histórico). */
export async function logMovement(
  m: EntityManager,
  p: { id: string; name: string },
  type: string,
  quantity: number,
  stockAfter: number,
  extra: { unitCost?: number | null; supplier?: string | null; note?: string | null; invoiceId?: string | null; userName?: string | null; unitPrice?: number | null } = {},
) {
  await m.save(
    StockMovement,
    m.create(StockMovement, {
      productId: p.id,
      productName: p.name,
      type,
      quantity,
      stockAfter,
      unitCost: extra.unitCost ?? null,
      unitPrice: extra.unitPrice ?? null,
      supplier: extra.supplier ?? null,
      note: extra.note ?? null,
      invoiceId: extra.invoiceId ?? null,
      userName: extra.userName ?? null,
    }),
  );
}

/** Mantém os lotes certos quando o stock muda por ajuste/inventário (sobe → novo lote; desce → gasta lotes). */
export async function syncLots(m: EntityManager, productId: string, diff: number, cost: number, source: string) {
  if (diff > 0) await addLot(m, { productId, qty: diff, unitCost: cost, source });
  else if (diff < 0) await consumeLots(m, productId, -diff, false);
}

@Injectable()
export class ProductsService implements OnModuleInit {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Produtos antigos (de antes dos lotes) com stock mas sem lote: cria um lote inicial para o tempo de saída funcionar. */
  async onModuleInit() {
    try {
      await this.ds.query(`
        INSERT INTO "stock_lots" ("productId","source","quantity","remaining","unitCost")
        SELECT p."id",'INICIAL',p."stock",p."stock",p."costPrice" FROM "products" p
        WHERE p."stock" > 0 AND NOT EXISTS (SELECT 1 FROM "stock_lots" l WHERE l."productId" = p."id")`);
    } catch (e) {
      console.warn('Lotes iniciais: ', (e as Error).message);
    }
  }

  private view(p: Product, admin: boolean) {
    const base = {
      id: p.id,
      name: p.name,
      code: p.code,
      category: p.category,
      salePrice: Number(p.salePrice),
      unit: p.unit,
      stock: p.stock,
      isActive: p.isActive,
    };
    return admin ? { ...base, costPrice: Number(p.costPrice), lastCost: p.lastCost, minStock: p.minStock, createdAt: p.createdAt } : base;
  }

  /** Administrador vê tudo (incl. preço de compra); operador só os activos e sem preço de compra. */
  async list(user: User) {
    const admin = user.role === UserRole.ADMIN;
    const rows = await this.ds.getRepository(Product).find({ where: admin ? {} : { isActive: true }, order: { name: 'ASC' } });
    return rows.map((p) => this.view(p, admin));
  }

  async create(b: any, user: User) {
    const name = String(b?.name ?? '').trim();
    const salePrice = r2(Number(b?.salePrice));
    const costPrice = r2(Number(b?.costPrice ?? 0));
    const unit = unitOf(b?.unit);
    const minStock = b?.minStock === undefined || b?.minStock === '' ? 0 : intOf(b.minStock);
    const initial = b?.initialStock === undefined || b?.initialStock === '' ? 0 : intOf(b.initialStock);
    const expiry = this.expiry(b?.expiryDate);
    if (!name) throw new BadRequestException('Escreva o nome do produto.');
    if (!Number.isFinite(salePrice) || salePrice <= 0) throw new BadRequestException('Preço de venda inválido.');
    if (!Number.isFinite(costPrice) || costPrice < 0) throw new BadRequestException('Preço de compra inválido.');
    if (!validQty(minStock, unit, true)) throw new BadRequestException('Stock mínimo inválido.');
    if (!validQty(initial, unit, true)) throw new BadRequestException('Stock inicial inválido (unidades inteiras; só quilo e litro aceitam decimais).');
    return this.ds.transaction(async (m) => {
      const dup = await m.query(`SELECT 1 FROM "products" WHERE lower("name") = lower($1)`, [name]);
      if (dup.length) throw new BadRequestException(`Já existe um produto chamado "${name}".`);
      const p = await m.save(
        Product,
        m.create(Product, { name, code: b?.code?.trim() || null, category: b?.category?.trim() || null, unit, salePrice, costPrice, lastCost: costPrice || null, minStock, stock: initial, isActive: true }),
      );
      if (initial > 0) {
        await logMovement(m, p, 'ENTRADA', initial, initial, { unitCost: costPrice, note: 'Stock inicial', userName: user.name });
        await addLot(m, { productId: p.id, qty: initial, unitCost: costPrice, source: 'INICIAL', expiryDate: expiry });
      }
      return this.view(p, true);
    });
  }

  async update(id: string, b: any) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const repo = this.ds.getRepository(Product);
    const p = await repo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Produto não encontrado.');
    if (b.name !== undefined) {
      const name = String(b.name).trim();
      if (!name) throw new BadRequestException('O nome não pode ficar vazio.');
      const dup = await this.ds.query(`SELECT 1 FROM "products" WHERE lower("name") = lower($1) AND "id" <> $2`, [name, id]);
      if (dup.length) throw new BadRequestException(`Já existe um produto chamado "${name}".`);
      p.name = name;
    }
    if (b.code !== undefined) p.code = String(b.code).trim() || null;
    if (b.category !== undefined) p.category = String(b.category).trim() || null;
    if (b.salePrice !== undefined) {
      const v = r2(Number(b.salePrice));
      if (!Number.isFinite(v) || v <= 0) throw new BadRequestException('Preço de venda inválido.');
      p.salePrice = v;
    }
    if (b.costPrice !== undefined) {
      const v = r2(Number(b.costPrice));
      if (!Number.isFinite(v) || v < 0) throw new BadRequestException('Preço de compra inválido.');
      p.costPrice = v;
    }
    if (b.minStock !== undefined) {
      const v = intOf(b.minStock);
      if (!validQty(v, p.unit, true)) throw new BadRequestException('Stock mínimo inválido.');
      p.minStock = v;
    }
    if (b.unit !== undefined) {
      const u = unitOf(b.unit);
      if (u !== p.unit && Number(p.stock) !== 0) throw new BadRequestException('Só pode mudar a unidade quando o stock está a zero.');
      p.unit = u;
    }
    if (b.isActive !== undefined) p.isActive = !!b.isActive;
    return this.view(await repo.save(p), true);
  }

  private expiry(v: any): string | null {
    if (v === undefined || v === null || v === '') return null;
    const d = String(v);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(new Date(d).getTime())) throw new BadRequestException('Data de validade inválida.');
    return d;
  }

  /** Compra/entrada de mercadoria: o stock sobe, o custo MÉDIO é recalculado e nasce um lote (com validade opcional). */
  async entry(id: string, b: any, user: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const q = intOf(b?.quantity);
    const cost = b?.unitCost === undefined || b?.unitCost === '' ? null : r2(Number(String(b.unitCost).replace(',', '.')));
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) throw new BadRequestException('Preço de compra inválido.');
    const expiry = this.expiry(b?.expiryDate);
    return this.ds.transaction(async (m) => {
      const [p] = await m.query(`SELECT "id","name","stock","costPrice","unit" FROM "products" WHERE "id" = $1 FOR UPDATE`, [id]);
      if (!p) throw new NotFoundException('Produto não encontrado.');
      if (!validQty(q, p.unit)) throw new BadRequestException('Quantidade inválida (este produto vende-se em ' + (p.unit === 'KG' ? 'quilos' : p.unit === 'LT' ? 'litros' : 'unidades inteiras') + ').');
      const before = Number(p.stock);
      const oldCost = Number(p.costPrice);
      const base = Math.max(before, 0);
      const newCost = cost === null ? oldCost : base > 0 ? r2((base * oldCost + q * cost) / (base + q)) : cost;
      const after = round3(before + q);
      await m.query(`UPDATE "products" SET "stock" = $1, "costPrice" = $2, "lastCost" = COALESCE($3, "lastCost"), "updatedAt" = now() WHERE "id" = $4`, [after, newCost, cost, id]);
      // se o stock estava negativo, parte da entrada só cobre a falta (não fica nas prateleiras)
      const deficit = Math.max(-before, 0);
      await addLot(m, { productId: id, qty: round3(q - Math.min(q, deficit)), unitCost: cost ?? oldCost, source: 'ENTRADA', expiryDate: expiry, supplier: b?.supplier?.trim() || null });
      await logMovement(m, p, 'ENTRADA', q, after, { unitCost: cost, supplier: b?.supplier?.trim() || null, note: b?.note?.trim() || null, userName: user.name });
      return { id, stock: after, costPrice: newCost };
    });
  }

  /**
   * Muda a unidade de um produto, convertendo stock, custo, lotes e stock mínimo.
   * Ex.: garrafas de 5 L → litros: factor 5 → 3 garrafas viram 15 L e o custo por garrafa passa a custo por litro.
   */
  async convertUnit(id: string, b: any, user: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const unit = unitOf(b?.unit);
    const factor = intOf(b?.factor);
    const salePrice = r2(Number(String(b?.salePrice ?? '').replace(',', '.')));
    if (!Number.isFinite(factor) || factor <= 0 || factor > 100000 || round3(factor) !== factor) throw new BadRequestException('Factor de conversão inválido (ex.: 5 se cada unidade antiga tem 5 litros).');
    if (!Number.isFinite(salePrice) || salePrice <= 0) throw new BadRequestException('Indique o novo preço de venda por ' + unit + '.');
    return this.ds.transaction(async (m) => {
      const [p] = await m.query(`SELECT * FROM "products" WHERE "id" = $1 FOR UPDATE`, [id]);
      if (!p) throw new NotFoundException('Produto não encontrado.');
      if (p.unit === unit) throw new BadRequestException('O produto já está nessa unidade.');
      const before = Number(p.stock);
      if (before < 0) throw new BadRequestException('O stock está negativo. Corrija o stock antes de mudar a unidade.');
      const newStock = round3(before * factor);
      if (!validQty(newStock, unit, true)) throw new BadRequestException('Com este factor o stock não fica um número válido para a nova unidade.');
      const newCost = r2(Number(p.costPrice) / factor);
      const newLast = p.lastCost === null ? null : r2(Number(p.lastCost) / factor);
      const newMin = round3(Number(p.minStock) * factor);
      await m.query(
        `UPDATE "products" SET "unit" = $1, "stock" = $2, "costPrice" = $3, "lastCost" = $4, "salePrice" = $5, "minStock" = $6, "updatedAt" = now() WHERE "id" = $7`,
        [unit, newStock, newCost, newLast, salePrice, newMin, id],
      );
      await m.query(
        `UPDATE "stock_lots" SET "quantity" = ROUND("quantity" * $1::numeric, 3), "remaining" = ROUND("remaining" * $1::numeric, 3), "unitCost" = ROUND("unitCost" / $1::numeric, 2) WHERE "productId" = $2`,
        [factor, id],
      );
      await logMovement(m, p, 'AJUSTE', round3(newStock - before), newStock, { unitCost: newCost, note: `Conversão de unidade: 1 ${p.unit} = ${factor} ${unit}`, userName: user.name });
      return { id, unit, stock: newStock, costPrice: newCost, salePrice };
    });
  }

  /** Perda (validade, estragado, roubo…): sai do stock e conta como prejuízo ao custo médio. */
  async loss(id: string, b: any, user: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const q = intOf(b?.quantity);
    const kind = String(b?.kind ?? 'OUTRO').toUpperCase();
    const labels: Record<string, string> = { VALIDADE: 'Fora de validade', ESTRAGADO: 'Estragado/danificado', ROUBO: 'Roubo/extravio', OUTRO: 'Outro motivo' };
    if (!labels[kind]) throw new BadRequestException('Motivo da perda inválido.');
    const note = String(b?.note ?? '').trim();
    if (kind === 'OUTRO' && note.length < 3) throw new BadRequestException('Escreva o que aconteceu.');
    return this.ds.transaction(async (m) => {
      const [p] = await m.query(`SELECT "id","name","stock","costPrice","unit" FROM "products" WHERE "id" = $1 FOR UPDATE`, [id]);
      if (!p) throw new NotFoundException('Produto não encontrado.');
      if (!validQty(q, p.unit)) throw new BadRequestException('Quantidade inválida.');
      const before = Number(p.stock);
      if (q > before) throw new BadRequestException(`Só há ${before} em stock; não pode registar uma perda maior.`);
      const after = round3(before - q);
      await m.query(`UPDATE "products" SET "stock" = $1, "updatedAt" = now() WHERE "id" = $2`, [after, id]);
      await consumeLots(m, id, q, false);
      await logMovement(m, p, 'PERDA', -q, after, { unitCost: Number(p.costPrice), note: labels[kind] + (note ? ': ' + note : ''), userName: user.name });
      return { id, stock: after, lossValue: r2(q * Number(p.costPrice)) };
    });
  }

  /** Correcção manual do stock (com motivo obrigatório). */
  async adjust(id: string, b: any, user: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const target = intOf(b?.newStock);
    const reason = String(b?.reason ?? '').trim();
    if (reason.length < 3) throw new BadRequestException('Escreva o motivo da correcção.');
    return this.ds.transaction(async (m) => {
      const [p] = await m.query(`SELECT "id","name","stock","costPrice","unit" FROM "products" WHERE "id" = $1 FOR UPDATE`, [id]);
      if (!p) throw new NotFoundException('Produto não encontrado.');
      if (!Number.isFinite(target) || round3(target) !== target || (!['KG', 'LT'].includes(p.unit) && !Number.isInteger(target))) throw new BadRequestException('Stock novo inválido.');
      const diff = round3(target - Number(p.stock));
      await m.query(`UPDATE "products" SET "stock" = $1, "updatedAt" = now() WHERE "id" = $2`, [target, id]);
      await syncLots(m, id, diff, Number(p.costPrice), 'AJUSTE');
      if (diff !== 0) await logMovement(m, p, 'AJUSTE', diff, target, { note: reason, userName: user.name });
      return { id, stock: target };
    });
  }

  async movements(productId?: string) {
    const repo = this.ds.getRepository(StockMovement);
    const rows = await repo.find({
      where: productId && UUID.test(productId) ? { productId } : {},
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return rows.map((r) => ({ ...r, unitCost: r.unitCost === null ? null : Number(r.unitCost) }));
  }

  /** Números para o painel: valor em stock, lucro esperado, perdas, validade e lucro dos últimos 30 dias. */
  async summary() {
    const [s] = await this.ds.query(`
      SELECT
        COALESCE(SUM(GREATEST("stock",0) * "costPrice"),0) AS "valueCost",
        COALESCE(SUM(GREATEST("stock",0) * "salePrice"),0) AS "valueSale",
        COUNT(*) FILTER (WHERE "stock" < 0) AS "negative",
        COUNT(*) FILTER (WHERE "stock" >= 0 AND "minStock" > 0 AND "stock" <= "minStock") AS "low",
        COUNT(*) FILTER (WHERE "stock" > 0 AND "salePrice" < "costPrice") AS "belowCost",
        COUNT(*) FILTER (WHERE "salePrice" > 0 AND "costPrice" > 0 AND "salePrice" >= "costPrice" AND ("salePrice" - "costPrice") / "salePrice" < 0.15) AS "lowMargin"
      FROM "products" WHERE "isActive" = true`);
    const [p] = await this.ds.query(`
      SELECT COALESCE(SUM(ii."totalPrice"),0) AS "revenue",
             COALESCE(SUM(ii."totalPrice" - COALESCE(ii."unitCost",0) * ii."quantity"),0) AS "profit"
      FROM "invoice_items" ii JOIN "invoices" i ON i."id" = ii."invoiceId"
      WHERE ii."productId" IS NOT NULL AND i."status" <> 'ANULADA' AND i."createdAt" >= now() - interval '30 days'`);
    const [ms] = await this.ds.query(`
      SELECT COALESCE(SUM(-"quantity" * COALESCE("unitPrice",0)),0) AS "revenue",
             COALESCE(SUM(-"quantity" * (COALESCE("unitPrice",0) - COALESCE("unitCost",0))),0) AS "profit"
      FROM "stock_movements" WHERE "type" = 'VENDA_MANUAL' AND "createdAt" >= now() - interval '30 days'`);
    const [l] = await this.ds.query(`
      SELECT COALESCE(SUM(-"quantity" * COALESCE("unitCost",0)),0) AS "loss"
      FROM "stock_movements" WHERE "type" = 'PERDA' AND "createdAt" >= now() - interval '30 days'`);
    const [e] = await this.ds.query(`
      SELECT COUNT(DISTINCT lt."productId") AS "n" FROM "stock_lots" lt JOIN "products" p ON p."id" = lt."productId"
      WHERE p."isActive" = true AND lt."remaining" > 0 AND lt."expiryDate" IS NOT NULL AND lt."expiryDate" <= (CURRENT_DATE + 15)`);
    const insights = await this.insights();
    const profit = Number(p.profit) + Number(ms.profit);
    const loss = Number(l.loss);
    return {
      stockValueCost: Number(s.valueCost),
      stockValueSale: Number(s.valueSale),
      expectedProfit: r2(Number(s.valueSale) - Number(s.valueCost)),
      negativeCount: Number(s.negative),
      lowCount: Number(s.low),
      belowCostCount: Number(s.belowCost),
      lowMarginCount: Number(s.lowMargin),
      expiringCount: Number(e.n),
      stalledCount: insights.filter((x) => x.stalled).length,
      revenue30d: Number(p.revenue) + Number(ms.revenue),
      manualSales30d: Number(ms.revenue),
      profit30d: profit,
      loss30d: r2(loss),
      netProfit30d: r2(profit - loss),
    };
  }

  /** Por produto: quanto tempo demora a sair, quantos dias de stock restam, se está parado e a validade mais próxima. */
  async insights() {
    const prods = await this.ds.query(`SELECT "id","stock","createdAt" FROM "products" WHERE "isActive" = true`);
    const sold = await this.ds.query(`
      SELECT "productId", AVG(EXTRACT(EPOCH FROM ("soldOutAt" - "createdAt")) / 86400.0) AS "avgDays", COUNT(*) AS "lots"
      FROM "stock_lots" WHERE "soldOutAt" IS NOT NULL AND "source" IN ('ENTRADA','INICIAL') GROUP BY "productId"`);
    const sales = await this.ds.query(`
      SELECT ii."productId", COALESCE(SUM(ii."quantity") FILTER (WHERE i."createdAt" >= now() - interval '30 days'),0) AS "q30", MAX(i."createdAt") AS "last"
      FROM "invoice_items" ii JOIN "invoices" i ON i."id" = ii."invoiceId"
      WHERE ii."productId" IS NOT NULL AND i."status" <> 'ANULADA' GROUP BY ii."productId"
      UNION ALL
      SELECT "productId", COALESCE(SUM(-"quantity") FILTER (WHERE "createdAt" >= now() - interval '30 days'),0), MAX("createdAt")
      FROM "stock_movements" WHERE "type" = 'VENDA_MANUAL' GROUP BY "productId"`);
    const exp = await this.ds.query(`SELECT "productId", MIN("expiryDate")::text AS "next" FROM "stock_lots" WHERE "remaining" > 0 AND "expiryDate" IS NOT NULL GROUP BY "productId"`);
    const now = Date.now();
    const today = new Date(new Date().toISOString().slice(0, 10)).getTime();
    return prods.map((p: any) => {
      const sd = sold.find((x: any) => x.productId === p.id);
      const sls = sales.filter((x: any) => x.productId === p.id);
      const sl = sls.length ? { q30: sls.reduce((a: number, x: any) => a + Number(x.q30), 0), last: sls.map((x: any) => x.last).filter(Boolean).sort((a: any, b: any) => new Date(a).getTime() - new Date(b).getTime()).pop() ?? null } : undefined;
      const ex = exp.find((x: any) => x.productId === p.id);
      const stock = Number(p.stock);
      const ageDays = Math.max((now - new Date(p.createdAt).getTime()) / DAY, 1);
      const rate = sl ? Number(sl.q30) / Math.min(30, ageDays) : 0; // vendas por dia
      const lastSaleAt = sl?.last ?? null;
      const idleDays = lastSaleAt ? (now - new Date(lastSaleAt).getTime()) / DAY : ageDays;
      const nextExpiry: string | null = ex?.next ?? null;
      const daysToExpiry = nextExpiry ? Math.round((new Date(nextExpiry).getTime() - today) / DAY) : null;
      return {
        productId: p.id,
        avgDaysToSell: sd ? Math.round(Number(sd.avgDays) * 10) / 10 : null,
        soldLots: sd ? Number(sd.lots) : 0,
        dailyRate: Math.round(rate * 100) / 100,
        daysOfStock: rate > 0 && stock > 0 ? Math.round(stock / rate) : null,
        lastSaleAt,
        stalled: stock > 0 && idleDays >= 15,
        idleDays: Math.floor(idleDays),
        nextExpiry,
        daysToExpiry,
        expiring: daysToExpiry !== null && daysToExpiry <= 15,
      };
    });
  }
}
