import { Client } from 'pg';

/**
 * Passos que têm de acontecer ANTES de o TypeORM acertar a estrutura das tabelas.
 * Mudar uma coluna de "inteiro" para "decimal" pelo TypeORM apagava e recriava a coluna
 * (perdia os dados). Aqui a coluna é convertida no sítio, sem perder nada.
 * Só mexe nas colunas que ainda são inteiras; se já foram convertidas (ou a tabela ainda
 * não existe), não faz nada.
 */
const INT_TO_DECIMAL: Array<[string, string]> = [
  ['invoice_items', 'quantity'],
  ['products', 'stock'],
  ['stock_movements', 'quantity'],
  ['stock_movements', 'stockAfter'],
  ['inventory_counts', 'totalDifference'],
  ['inventory_lines', 'expected'],
  ['inventory_lines', 'counted'],
  ['inventory_lines', 'difference'],
];

export async function runPreSyncMigrations(url: string, ssl: any) {
  if (process.env.DB_SYNC === 'false') return;
  const client = new Client({ connectionString: url, ssl });
  await client.connect();
  try {
    for (const [table, col] of INT_TO_DECIMAL) {
      await client.query(`
        DO $$ BEGIN
          IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = '${table}' AND column_name = '${col}' AND data_type = 'integer'
          ) THEN
            ALTER TABLE "${table}" ALTER COLUMN "${col}" TYPE numeric(12,3);
          END IF;
        END $$;`);
    }
  } finally {
    await client.end();
  }
}
