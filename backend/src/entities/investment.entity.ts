import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

/** Dinheiro de um investidor que entrou no negócio (conta como dívida/passivo até ser devolvido). */
@Entity('investments')
export class Investment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  investorName: string;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: number; // valor investido

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  monthlyRate: number; // % ao mês combinada (ex.: 1.5)

  @Column({ type: 'date' })
  startDate: string;

  @Column({ type: 'int', default: 12 })
  termMonths: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

/** Pagamentos feitos ao investidor: juros ou devolução de capital. */
@Entity('investment_movements')
export class InvestmentMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  investmentId: string;

  @Column()
  type: string; // 'JUROS' | 'DEVOLUCAO'

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: number;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
