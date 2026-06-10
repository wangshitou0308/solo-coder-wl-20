import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ResourceMode {
  EXCLUSIVE = 'exclusive',
  SHARED = 'shared',
}

export enum ResourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
}

@Entity('resources')
export class Resource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100, unique: true })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index()
  @Column({ type: 'uuid' })
  groupId: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  location: string | null;

  @Column({ type: 'int', default: 1 })
  capacity: number;

  @Column({ type: 'int', default: 30 })
  bookingGranularityMinutes: number;

  @Column({ type: 'int', default: 240 })
  maxDurationMinutes: number;

  @Column({ type: 'int', default: 30 })
  minDurationMinutes: number;

  @Column({ type: 'enum', enum: ResourceMode, default: ResourceMode.EXCLUSIVE })
  mode: ResourceMode;

  @Column({ type: 'varchar', length: 10, default: '09:00' })
  dailyStartTime: string;

  @Column({ type: 'varchar', length: 10, default: '18:00' })
  dailyEndTime: string;

  @Column({ type: 'int', default: 30 })
  maxAdvanceDays: number;

  @Column({ type: 'int', default: 0 })
  minAdvanceMinutes: number;

  @Column({ type: 'varchar', length: 50, default: '1,2,3,4,5,6,7' })
  weeklyAvailableDays: string;

  @Index()
  @Column({ type: 'enum', enum: ResourceStatus, default: ResourceStatus.ACTIVE })
  status: ResourceStatus;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'jsonb', nullable: true })
  customFields: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt: Date;
}
