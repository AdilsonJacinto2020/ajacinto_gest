import { EntityManager } from 'typeorm';

/**
 * Mexe no dinheiro físico de um ponto e, se indicado, no caixa do turno (operador) em causa.
 * Turnos antigos (sem caixa próprio) são deixados como estão: ao fechar usam o caixa do ponto.
 */
export async function addCash(m: EntityManager, pointId: string, delta: number, shiftId?: string | null) {
  await m.query(
    `UPDATE "sale_points" SET "currentCashBalance" = GREATEST("currentCashBalance" + $1, 0), "updatedAt" = now() WHERE "id" = $2`,
    [delta, pointId],
  );
  if (shiftId) {
    await m.query(
      `UPDATE "shifts" SET "cashBalance" = GREATEST("cashBalance" + $1, 0), "updatedAt" = now()
        WHERE "id" = $2 AND "status" = 'OPEN' AND "cashBalance" IS NOT NULL`,
      [delta, shiftId],
    );
  }
}

/** Se o ponto tem exactamente um turno aberto, devolve o seu id (movimentos do administrador entram aí). */
export async function onlyOpenShiftId(m: EntityManager, pointId: string): Promise<string | null> {
  const rows = await m.query(`SELECT "id" FROM "shifts" WHERE "salePointId" = $1 AND "status" = 'OPEN'`, [pointId]);
  return rows.length === 1 ? rows[0].id : null;
}
