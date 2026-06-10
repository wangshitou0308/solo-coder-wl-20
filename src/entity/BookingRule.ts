import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum BookingRuleType {
  DAILY_LIMIT = 'daily_limit',
  WEEKLY_LIMIT = 'weekly_limit',
  DURATION_LIMIT = 'duration_limit',
  ADVANCE_BOOKING = 'advance_booking',
  CANCEL_WINDOW = 'cancel_window',
  APPROVAL_REQUIRED = 'approval_required',
  RECURRING_ENABLED = 'recurring_enabled',
}

@Entity('booking_rules')
export class BookingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  resourceId: string;

  @Index()
  @Column({ type: 'enum', enum: BookingRuleType })
  ruleType: BookingRuleType;

  @Column({ type: 'varchar', length: 500 })
  ruleValue: string;

  @Column({ type: 'jsonb', nullable: true })
  ruleConfig: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Index()
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt: Date;
}
