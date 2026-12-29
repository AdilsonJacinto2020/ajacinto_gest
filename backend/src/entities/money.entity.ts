import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

const num = { to: (v: number) => v, from: (v: any) => (v === null || v === undefined ? v : Number(v)) };

/**
 * Um "lugar" onde há dinheiro: a Reserva, um Posto (ex.: Cabo Ledo) ou dinheiro guardado de terceiros.
 * (As carteiras Unitel/Africell/ZAP continuam a ser as carteiras de sempre.)
 */
@Entity('money_accounts')
export class MoneyAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** RESERVA | POSTO | GUARDADO (dinheiro de terceiros, fora do património) */
  @Column()
  kind: string;

  @Column()
  name: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: num })
  balance: number;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** Livro de movimentos: cada linha tira de um lugar e põe noutro (ou vem de fora / sai para fora). */
@Entity('money_entries')
export class MoneyEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Dia (hora de Luanda) */
  @Column({ type: 'date' })
  day: string;

  /** wallet:<id> | account:<id> | null (= de fora) */
  @Column({ type: 'varchar', nullable: true })
  fromKey: string | null;

  @Column({ type: 'varchar', nullable: true })
  fromName: string | null;

  @Column({ type: 'varchar', nullable: true })
  toKey: string | null;

  @Column({ type: 'varchar', nullable: true })
  toName: string | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, transformer: num })
  amount: number;

  /** TRANSFERENCIA | ENTRADA | SAIDA | ABERTURA | DEPOSITO_TERCEIRO | DEVOLUCAO_TERCEIRO */
  @Column()
  category: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'varchar', nullable: true })
  userName: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

/** Fecho do dia: fotografia dos saldos + o que foi contado de verdade. */
@Entity('daily_closings')
export class DailyClosing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date', unique: true })
  day: string;

  @Column({ type: 'jsonb' })
  snapshot: any;

  @Column({ type: 'jsonb', nullable: true })
  counted: any;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0, transformer: num })
  totalDifference: number;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'varchar', nullable: true })
  userName: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
