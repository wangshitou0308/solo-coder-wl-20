import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('booking_conflicts')
export class BookingConflict {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  resourceId: string;

  @Column({ type: 'jsonb' })
  conflictingBookingIds: string[];

  @Index()
  @CreateDateColumn({ type: 'timestamp' })
  detectedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;
}
