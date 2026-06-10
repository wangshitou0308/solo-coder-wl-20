import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum BookingStatus {
  PENDING_APPROVAL = 'pending_approval',
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
  NO_SHOW = 'no_show',
}

export enum BookingApprovalStatus {
  NONE = 'none',
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

@Entity('bookings')
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50, unique: true })
  bookingNo: string;

  @Index()
  @Column({ type: 'uuid' })
  resourceId: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Index()
  @Column({ type: 'timestamp' })
  startTime: Date;

  @Index()
  @Column({ type: 'timestamp' })
  endTime: Date;

  @Column({ type: 'int' })
  durationMinutes: number;

  @Column({ type: 'int', default: 1 })
  attendees: number;

  @Index()
  @Column({ type: 'enum', enum: BookingStatus, default: BookingStatus.CONFIRMED })
  status: BookingStatus;

  @Index()
  @Column({ type: 'enum', enum: BookingApprovalStatus, default: BookingApprovalStatus.NONE })
  approvalStatus: BookingApprovalStatus;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  approverId: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  approvalRemark: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  cancelReason: string | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  cancelledBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'boolean', default: false })
  isRecurring: boolean;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  recurringId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  recurringPattern: Record<string, unknown> | null;

  @Column({ type: 'boolean', default: false })
  reminderSent: boolean;

  @Column({ type: 'jsonb', nullable: true })
  customFields: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt: Date;
}
