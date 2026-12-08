import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Product, StockMovement } from '../entities/product.entity';
import { User, UserRole } from '../entities/user.entity';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const intOf = (v: any) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN);

/** Regista um movimento de stock (histórico). */
export async function logMovement(
  m: EntityManager,
  p: { id: string; name: string },
  type: string,
  quantity: number,
  stockAfter: number,
  extra: { unitCost?: number | null; supplier?: string | null; note?: string | null; invoiceId?: string | null; userName?: string | null } = {},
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
      supplier: extra.supplier ?? null,
      note: extra.note ?? null,
      invoiceId: extra.invoiceId ?? null,
      userName: extra.userName ?? null,
    }),
  );
}

@Injectable()
export class ProductsService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private view(p: Product, admin: boolean) {
    const base = {
      id: p.id,
      name: p.name,
      code: p.code,
      category: p.category,
      salePrice: Number(p.salePrice),
      stock: p.stock,
      isActive: p.isActive,
    };
    return admin ? { ...base, costPrice: Number(p.costPrice), minStock: p.minStock } : base;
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
    const minStock = b?.minStock === undefined || b?.minStock === '' ? 0 : intOf(b.minStock);
    const initial = b?.initialStock === undefined || b?.initialStock === '' ? 0 : intOf(b.initialStock);
    if (!name) throw new BadRequestException('Escreva o nome do produto.');
    if (!Number.isFinite(salePrice) || salePrice <= 0) throw new BadRequestException('Preço de venda inválido.');
    if (!Number.isFinite(costPrice) || costPrice < 0) throw new BadRequestException('Preço de compra inválido.');
    if (!Number.isInteger(minStock) || minStock < 0) throw new BadRequestException('Stock mínimo inválido.');
    if (!Number.isInteger(initial) || initial < 0) throw new BadRequestException('Stock inicial inválido.');
    return this.ds.transaction(async (m) => {
      const dup = await m.query(`SELECT 1 FROM "products" WHERE lower("name") = lower($1)`, [name]);
      if (dup.length) throw new BadRequestException(`Já existe um produto chamado "${name}".`);
      const p = await m.save(
        Product,
        m.create(Product, { name, code: b?.code?.trim() || null, category: b?.category?.trim() || null, salePrice, costPrice, minStock, stock: initial, isActive: true }),
      );
      if (initial > 0) await logMovement(m, p, 'ENTRADA', initial, initial, { unitCost: costPrice, note: 'Stock inicial', userName: user.name });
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
      if (!Number.isInteger(v) || v < 0) throw new BadRequestException('Stock mínimo inválido.');
      p.minStock = v;
    }
    if (b.isActive !== undefined) p.isActive = !!b.isActive;
    return this.view(await repo.save(p), true);
  }

  /** Compra/entrada de mercadoria: o stock sobe e o preço de compra passa a ser o último pago. */
  async entry(id: string, b: any, user: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const q = intOf(b?.quantity);
    if (!Number.isInteger(q) || q < 1 || q > 100000) throw new BadRequestException('Quantidade inválida.');
    const cost = b?.unitCost === undefined || b?.unitCost === '' ? null : r2(Number(b.unitCost));
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) throw new BadRequestException('Preço de compra inválido.');
    return this.ds.transaction(async (m) => {
      const rows = await m.query(
        `UPDATE "products" SET "stock" = "stock" + $1, "costPrice" = COALESCE($2, "costPrice"), "updatedAt" = now() WHERE "id" = $3 RETURNING "id","name","stock"`,
        [q, cost, id],
      );
      const row = Array.isArray(rows[0]) ? rows[0][0] : rows[0];
      if (!row) throw new NotFoundException('Produto não encontrado.');
      await logMovement(m, row, 'ENTRADA', q, row.stock, { unitCost: cost, supplier: b?.supplier?.trim() || null, note: b?.note?.trim() || null, userName: user.name });
      return { id, stock: row.stock };
    });
  }

  /** Correcção manual do stock (com motivo obrigatório). */
  async adjust(id: string, b: any, user: User) {
    if (!UUID.test(String(id))) throw new NotFoundException('Produto não encontrado.');
    const target = intOf(b?.newStock);
    const reason = String(b?.reason ?? '').trim();
    if (!Number.isInteger(target)) throw new BadRequestException('Stock novo inválido.');
    if (reason.length < 3) throw new BadRequestException('Escreva o motivo da correcção.');
    return this.ds.transaction(async (m) => {
      const [p] = await m.query(`SELECT "id","name","stock" FROM "products" WHERE "id" = $1 FOR UPDATE`, [id]);
      if (!p) throw new NotFoundException('Produto não encontrado.');
      const diff = target - p.stock;
      await m.query(`UPDATE "products" SET "stock" = $1, "updatedAt" = now() WHERE "id" = $2`, [target, id]);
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

  /** Números para o painel: valor em stock, produtos a acabar/negativos e lucro dos últimos 30 dias. */
  async summary() {
    const [s] = await this.ds.query(`
      SELECT
        COALESCE(SUM(GREATEST("stock",0) * "costPrice"),0) AS "valueCost",
        COALESCE(SUM(GREATEST("stock",0) * "salePrice"),0) AS "valueSale",
        COUNT(*) FILTER (WHERE "stock" < 0) AS "negative",
        COUNT(*) FILTER (WHERE "stock" >= 0 AND "minStock" > 0 AND "stock" <= "minStock") AS "low"
      FROM "products" WHERE "isActive" = true`);
    const [p] = await this.ds.query(`
      SELECT COALESCE(SUM(ii."totalPrice"),0) AS "revenue",
             COALESCE(SUM(ii."totalPrice" - COALESCE(ii."unitCost",0) * ii."quantity"),0) AS "profit"
      FROM "invoice_items" ii JOIN "invoices" i ON i."id" = ii."invoiceId"
      WHERE ii."productId" IS NOT NULL AND i."status" <> 'ANULADA' AND i."createdAt" >= now() - interval '30 days'`);
    return {
      stockValueCost: Number(s.valueCost),
      stockValueSale: Number(s.valueSale),
      negativeCount: Number(s.negative),
      lowCount: Number(s.low),
      revenue30d: Number(p.revenue),
      profit30d: Number(p.profit),
    };
  }
}
