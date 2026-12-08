import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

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

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  costPrice: number; // preço de compra

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  salePrice: number; // preço de venda

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ type: 'int', default: 0 })
  minStock: number; // abaixo disto, avisa

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** Cada entrada, venda, anulação, ajuste ou inventário fica aqui (histórico do stock). */
@Entity('stock_movements')
export class StockMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column()
  productName: string;

  @Column()
  type: string; // ENTRADA | VENDA | ANULACAO | AJUSTE | INVENTARIO

  @Column({ type: 'int' })
  quantity: number; // com sinal: +entra, −sai

  @Column({ type: 'int' })
  stockAfter: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  unitCost: number | null;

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

  @Column({ type: 'int', default: 0 })
  totalDifference: number; // soma das diferenças (unidades)

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  valueDifference: number; // diferença ao preço de compra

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

  @Column({ type: 'int' })
  expected: number;

  @Column({ type: 'int' })
  counted: number;

  @Column({ type: 'int' })
  difference: number;
}
