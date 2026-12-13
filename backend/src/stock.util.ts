import { EntityManager } from 'typeorm';
import { ProductLot } from './entities/product.entity';

/** Unidades de venda. KG e LT aceitam decimais (até 3 casas: grama / mililitro). */
export const UNITS: Record<string, string> = { UN: 'Unidade', KG: 'Quilo (kg)', LT: 'Litro', CX: 'Caixa', SC: 'Saco' };
export const DECIMAL_UNITS = ['KG', 'LT'];

export const round3 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
export const round2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Quantidade válida para a unidade: > 0, no máximo 3 casas, e inteira se a unidade não for KG/LT. */
export function validQty(q: number, unit: string, allowZero = false): boolean {
  if (!Number.isFinite(q) || q > 1000000) return false;
  if (allowZero ? q < 0 : q <= 0) return false;
  if (round3(q) !== q) return false;
  return DECIMAL_UNITS.includes(unit) || Number.isInteger(q);
}

export const fmtQty = (q: number, unit: string) => `${round3(q).toLocaleString('pt-AO')} ${unit === 'UN' ? 'un' : unit.toLowerCase()}`;

/** Cria um lote (uma entrada de mercadoria, com data e validade). */
export async function addLot(
  m: EntityManager,
  l: { productId: string; qty: number; unitCost: number; source: string; expiryDate?: string | null; supplier?: string | null },
) {
  if (!(l.qty > 0)) return;
  await m.save(
    ProductLot,
    m.create(ProductLot, {
      productId: l.productId,
      source: l.source,
      quantity: l.qty,
      remaining: l.qty,
      unitCost: l.unitCost,
      expiryDate: l.expiryDate || null,
      supplier: l.supplier || null,
    }),
  );
}

/**
 * Tira quantidade dos lotes: primeiro o que caduca mais cedo (FEFO) e, depois, o mais antigo (FIFO).
 * Só as vendas marcam o lote como "vendido" (usado para medir quanto tempo demora a sair).
 */
export async function consumeLots(m: EntityManager, productId: string, qty: number, bySale: boolean) {
  let left = round3(qty);
  if (left <= 0) return;
  const lots = await m.query(
    `SELECT "id","remaining" FROM "stock_lots" WHERE "productId" = $1 AND "remaining" > 0
     ORDER BY "expiryDate" ASC NULLS LAST, "createdAt" ASC, "id" FOR UPDATE`,
    [productId],
  );
  for (const l of lots) {
    if (left <= 0) break;
    const rem = Number(l.remaining);
    const take = Math.min(rem, left);
    const newRem = round3(rem - take);
    await m.query(
      `UPDATE "stock_lots" SET "remaining" = $1::numeric,
         "soldOutAt" = CASE WHEN $1::numeric = 0 AND $3::boolean THEN now() ELSE "soldOutAt" END
       WHERE "id" = $2`,
      [newRem, l.id, bySale],
    );
    left = round3(left - take);
  }
}
