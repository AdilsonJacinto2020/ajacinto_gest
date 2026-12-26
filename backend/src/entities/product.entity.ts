import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Colunas numéricas voltam como número (e não como texto) da base de dados.
const num = { to: (v: number) => v, from: (v: any) => (v === null || v === undefined ? v : Number(v)) };

/** Produto da cantina (stock próprio). O stock pode ficar negativo se o administrador o autorizar. */
@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  code: string | null;

  @Column({ type: 'varchar', nullable: true })
  category: string | null;

  /** UN (unidade), KG (quilo), LT (litro), CX (caixa), SC (saco) */
  @Column({ type: 'varchar', default: 'UN' })
  unit: string;

  /** Custo MÉDIO (é com este que se calcula o lucro) */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: num })
  costPrice: number;

  /** Último preço pago ao fornecedor */
  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true, transformer: num })
  lastCost: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: num })
  salePrice: number; // preço de venda (por unidade ou por kg)

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0, transformer: num })
  stock: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0, transformer: num })
  minStock: number; // abaixo disto, avisa

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** Cada entrada de mercadoria é um lote, com data e (opcional) validade. As vendas gastam os lotes por ordem. */
@Entity('stock_lots')
export class ProductLot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  /** ENTRADA | INICIAL | ANULACAO | AJUSTE | INVENTARIO (só ENTRADA e INICIAL contam para o tempo de saída) */
  @Column()
  source: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  quantity: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  remaining: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: num })
  unitCost: number;

  @Column({ type: 'date', nullable: true })
  expiryDate: string | null;

  @Column({ type: 'varchar', nullable: true })
  supplier: string | null;

  /** Quando o último pedaço do lote foi vendido */
  @Column({ type: 'timestamp', nullable: true })
  soldOutAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}

/** Cada entrada, venda, anulação, perda, ajuste ou inventário fica aqui (histórico do stock). */
@Entity('stock_movements')
export class StockMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column()
  productName: string;

  @Column()
  type: string; // ENTRADA | VENDA | VENDA_MANUAL | ANULACAO | PERDA | AJUSTE | INVENTARIO

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  quantity: number; // com sinal: +entra, −sai

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  stockAfter: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true, transformer: num })
  unitCost: number | null;

  /** Preço de venda (só nas vendas feitas à mão, apanhadas no inventário) */
  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true, transformer: num })
  unitPrice: number | null;

  @Column({ type: 'varchar', nullable: true })
  supplier: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'uuid', nullable: true })
  invoiceId: string | null;

  @Column({ type: 'varchar', nullable: true })
  userName: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('inventory_counts')
export class InventoryCount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userName: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0, transformer: num })
  totalDifference: number; // soma das diferenças

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  valueDifference: number; // diferença ao custo médio

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('inventory_lines')
export class InventoryLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  inventoryId: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column()
  productName: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  expected: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  counted: number;

  @Column({ type: 'decimal', precision: 12, scale: 3, transformer: num })
  difference: number;

  /** Motivo da correcção: VENDA (venda não registada) | PERDA | ENTRADA (entrada não registada) | ERRO (contagem errada) */
  @Column({ type: 'varchar', nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;
}
