import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum CreditChangeType {
  INITIAL = 'initial',
  CANCEL_OVERTIME = 'cancel_overtime',
  NO_SHOW = 'no_show',
  FORCE_CANCEL = 'force_cancel',
  ADMIN_ADJUST = 'admin_adjust',
  RESTORE = 'restore',
}

@Entity('credit_records')
export class CreditRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  bookingId: string | null;

  @Index()
  @Column({ type: 'enum', enum: CreditChangeType })
  changeType: CreditChangeType;

  @Column({ type: 'int' })
  changeAmount: number;

  @Column({ type: 'int' })
  balanceAfter: number;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  operatorId: string | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;
}
