import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum UserRole {
  ADMIN = 'ADMIN',
  OPERATOR = 'OPERATOR',
  ACCOUNTANT = 'ACCOUNTANT',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  phone: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.OPERATOR,
  })
  role: UserRole;

  @Column({ default: true })
  isActive: boolean;

  /** "sal:hash" (scrypt). Nunca a senha em claro. */
  @Column({ type: 'text', nullable: true, select: false })
  passwordHash: string | null;

  /** Pode vender saldo (recargas e planos Unitel, Africell, ZAP, DStv) */
  @Column({ default: true })
  canSellBalance: boolean;

  /** Pode vender produtos (cantina) */
  @Column({ default: false })
  canSellProducts: boolean;

  /** Ponto de venda onde trabalha (os operadores só vendem aí) */
  @Column({ type: 'uuid', nullable: true })
  salePointId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
