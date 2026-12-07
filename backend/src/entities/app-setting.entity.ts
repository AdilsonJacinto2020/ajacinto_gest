import { Entity, PrimaryColumn, Column } from 'typeorm';

/** Definições editáveis (ex.: texto fixo das faturas com IBAN). */
@Entity('app_settings')
export class AppSetting {
  @PrimaryColumn()
  key: string;

  @Column({ type: 'text', default: '' })
  value: string;
}
