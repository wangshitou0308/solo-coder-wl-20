import { Repository, EntityManager } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { Booking, BookingStatus, BookingApprovalStatus } from '../entity/Booking';
import { Resource, ResourceStatus, ResourceMode } from '../entity/Resource';
import { User } from '../entity/User';
import { CreditRecord, CreditChangeType } from '../entity/CreditRecord';
import {
  CreateBookingDto,
  QueryMyBookingDto,
  QueryAllBookingDto,
} from '../types/dto';
import { PaginationResult } from '../types';
import {
  NotFoundError,
  BusinessError,
  ValidationError,
  AuthorizationError,
} from '../utils/errors';
import { bookingRuleService } from './BookingRuleService';
import { config } from '../config/env';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import axios from 'axios';
import {
  formatDateTime,
  formatTime,
  diffMinutes,
  getWeekDay,
  isTimeOverlap,
} from '../utils/date';

interface RecurringPattern {
  frequency: 'daily' | 'weekly' | 'monthly';
  interval: number;
  endDate: string;
  weekdays?: number[];
}

interface ValidateOptions {
  excludeBookingId?: string;
  skipUserCreditCheck?: boolean;
  isRecurring?: boolean;
}

class BookingService {
  private bookingRepository: Repository<Booking>;
  private resourceRepository: Repository<Resource>;
  private userRepository: Repository<User>;
  private creditRecordRepository: Repository<CreditRecord>;

  constructor() {
    this.bookingRepository = AppDataSource.getRepository(Booking);
    this.resourceRepository = AppDataSource.getRepository(Resource);
    this.userRepository = AppDataSource.getRepository(User);
    this.creditRecordRepository = AppDataSource.getRepository(CreditRecord);
  }

  generateBookingNo(): string {
    const timestamp = Date.now().toString();
    const random = Math.floor(100000 + Math.random() * 900000).toString();
    return `BK${timestamp}${random}`;
  }

  async validate(
    resourceId: string,
    userId: string,
    startTime: Date,
    endTime: Date,
    options?: ValidateOptions
  ): Promise<{ valid: boolean; errors: string[]; conflicts: Booking[] }> {
    const errors: string[] = [];
    const conflicts: Booking[] = [];

    const resource = await this.resourceRepository.findOne({ where: { id: resourceId } });
    if (!resource) {
      errors.push('资源不存在');
      return { valid: false, errors, conflicts };
    }

    if (resource.status !== ResourceStatus.ACTIVE) {
      errors.push('资源当前不可用');
      return { valid: false, errors, conflicts };
    }

    if (!options?.skipUserCreditCheck) {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (!user) {
        errors.push('用户不存在');
        return { valid: false, errors, conflicts };
      }
      if (!user.isActive) {
        errors.push('用户账号已被禁用');
        return { valid: false, errors, conflicts };
      }
      if (user.creditScore < config.credit.threshold) {
        throw new AuthorizationError('信用分不足，无法预约');
      }
    }

    if (startTime >= endTime) {
      errors.push('开始时间必须早于结束时间');
    }

    const durationMinutes = diffMinutes(startTime, endTime);

    const [dailyStartHour, dailyStartMin] = resource.dailyStartTime.split(':').map(Number);
    const dailyStartOfBookingDay = dayjs(startTime)
      .hour(dailyStartHour)
      .minute(dailyStartMin)
      .second(0)
      .millisecond(0);

    const startDiffFromDailyStart = dayjs(startTime).diff(dailyStartOfBookingDay, 'minute');
    if (startDiffFromDailyStart % resource.bookingGranularityMinutes !== 0) {
      errors.push(`开始时间必须对齐到预约粒度（${resource.bookingGranularityMinutes}分钟）`);
    }

    const endDiffFromDailyStart = dayjs(endTime).diff(dailyStartOfBookingDay, 'minute');
    if (endDiffFromDailyStart % resource.bookingGranularityMinutes !== 0) {
      errors.push(`结束时间必须对齐到预约粒度（${resource.bookingGranularityMinutes}分钟）`);
    }

    const now = dayjs();
    const minAdvanceTime = now.add(resource.minAdvanceMinutes, 'minute');
    const maxAdvanceTime = now.add(resource.maxAdvanceDays, 'day');

    if (dayjs(startTime).isBefore(minAdvanceTime)) {
      errors.push(`预约开始时间不能早于当前时间后${resource.minAdvanceMinutes}分钟`);
    }

    if (dayjs(startTime).isAfter(maxAdvanceTime)) {
      errors.push(`预约开始时间不能晚于当前时间后${resource.maxAdvanceDays}天`);
    }

    const weekDay = getWeekDay(startTime);
    const weeklyAvailableDays = resource.weeklyAvailableDays.split(',').map(Number);
    if (!weeklyAvailableDays.includes(weekDay)) {
      errors.push('该日期不在资源可用星期范围内');
    }

    const startTimeStr = formatTime(startTime);
    const endTimeStr = formatTime(endTime);
    if (startTimeStr < resource.dailyStartTime || endTimeStr > resource.dailyEndTime) {
      errors.push(`预约时间必须在每日可用时段内（${resource.dailyStartTime} - ${resource.dailyEndTime}）`);
    }

    if (durationMinutes < resource.minDurationMinutes) {
      errors.push(`预约时长不能少于${resource.minDurationMinutes}分钟`);
    }
    if (durationMinutes > resource.maxDurationMinutes) {
      errors.push(`预约时长不能超过${resource.maxDurationMinutes}分钟`);
    }

    const foundConflicts = await this.findConflictingBookings(
      resource,
      startTime,
      endTime,
      options?.excludeBookingId
    );

    if (resource.mode === ResourceMode.EXCLUSIVE) {
      if (foundConflicts.length > 0) {
        conflicts.push(...foundConflicts);
        for (const c of foundConflicts) {
          errors.push(
            `时段冲突：${formatDateTime(c.startTime)} - ${formatDateTime(c.endTime)} 已被独占预约占用`
          );
        }
      }
    } else {
      if (foundConflicts.length >= resource.capacity) {
        conflicts.push(...foundConflicts);
        errors.push(
          `时段冲突：${formatDateTime(startTime)} - ${formatDateTime(endTime)} 已有${foundConflicts.length}个预约，达到容量上限${resource.capacity}`
        );
      }
    }

    if (!options?.skipUserCreditCheck) {
      const ruleResults = await bookingRuleService.checkRules(
        resource.id,
        userId,
        startTime,
        endTime,
        {
          isRecurring: options?.isRecurring,
        }
      );

      for (const result of ruleResults) {
        if (!result.passed && result.message) {
          errors.push(result.message);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      conflicts,
    };
  }

  async create(userId: string, dto: CreateBookingDto): Promise<Booking> {
    const startTime = dayjs(dto.startTime).toDate();
    const endTime = dayjs(dto.endTime).toDate();

    const validateResult = await this.validate(dto.resourceId, userId, startTime, endTime, {
      isRecurring: dto.isRecurring,
    });

    if (!validateResult.valid) {
      throw new BusinessError(validateResult.errors.join('; '));
    }

    const requiresApproval = await bookingRuleService.isApprovalRequired(dto.resourceId);
    const initialStatus = requiresApproval ? BookingStatus.PENDING_APPROVAL : BookingStatus.CONFIRMED;
    const initialApprovalStatus = requiresApproval
      ? BookingApprovalStatus.PENDING
      : BookingApprovalStatus.NONE;

    const resource = await this.resourceRepository.findOne({ where: { id: dto.resourceId } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    const durationMinutes = diffMinutes(startTime, endTime);

    if (dto.isRecurring && dto.recurringPattern) {
      const pattern = dto.recurringPattern as unknown as RecurringPattern;
      const recurringDates = this.expandRecurringDates(startTime, endTime, pattern);

      return await AppDataSource.transaction(async (manager) => {
        const recurringId = uuidv4();
        let firstBooking: Booking | null = null;

        for (let i = 0; i < recurringDates.length; i++) {
          const rd = recurringDates[i];

          const singleValidate = await this.validate(
            dto.resourceId,
            userId,
            rd.start,
            rd.end,
            { skipUserCreditCheck: i > 0, isRecurring: true }
          );

          if (!singleValidate.valid) {
            const dateStr = dayjs(rd.start).format('YYYY-MM-DD');
            throw new BusinessError(
              `周期预约校验失败：${dateStr} - ${singleValidate.errors.join('; ')}`
            );
          }

          const booking = manager.create(Booking, {
            bookingNo: this.generateBookingNo(),
            resourceId: dto.resourceId,
            userId,
            title: dto.title,
            startTime: rd.start,
            endTime: rd.end,
            durationMinutes,
            attendees: dto.attendees ?? 1,
            status: initialStatus,
            approvalStatus: initialApprovalStatus,
            isRecurring: true,
            recurringId,
            recurringPattern: dto.recurringPattern ?? null,
            customFields: null,
          });

          const saved = await manager.save(booking);
          if (i === 0) {
            firstBooking = saved;
          }
        }

        if (!firstBooking) {
          throw new BusinessError('周期预约未生成任何实例');
        }

        return firstBooking;
      });
    }

    return await AppDataSource.transaction(async (manager) => {
      const booking = manager.create(Booking, {
        bookingNo: this.generateBookingNo(),
        resourceId: dto.resourceId,
        userId,
        title: dto.title,
        startTime,
        endTime,
        durationMinutes,
        attendees: dto.attendees ?? 1,
        status: initialStatus,
        approvalStatus: initialApprovalStatus,
        isRecurring: false,
        recurringId: null,
        recurringPattern: null,
        customFields: null,
      });

      return await manager.save(booking);
    });
  }

  async findConflictingBookings(
    resource: Resource,
    startTime: Date,
    endTime: Date,
    excludeBookingId?: string
  ): Promise<Booking[]> {
    const qb = this.bookingRepository
      .createQueryBuilder('b')
      .where('b.resourceId = :resourceId', { resourceId: resource.id })
      .andWhere('b.status != :cancelledStatus', { cancelledStatus: BookingStatus.CANCELLED })
      .andWhere('b.startTime < :inputEndTime AND b.endTime > :inputStartTime', {
        inputStartTime: startTime,
        inputEndTime: endTime,
      });

    if (excludeBookingId) {
      qb.andWhere('b.id != :excludeBookingId', { excludeBookingId });
    }

    return await qb.orderBy('b.startTime', 'ASC').getMany();
  }

  expandRecurringDates(
    startTime: Date,
    endTime: Date,
    pattern: RecurringPattern
  ): Array<{ start: Date; end: Date }> {
    const result: Array<{ start: Date; end: Date }> = [];

    const originalStart = dayjs(startTime);
    const originalEnd = dayjs(endTime);
    const patternEndDate = dayjs(pattern.endDate).endOf('day');

    const durationMinutes = originalEnd.diff(originalStart, 'minute');

    const startHour = originalStart.hour();
    const startMinute = originalStart.minute();
    const startSecond = originalStart.second();
    const startMillisecond = originalStart.millisecond();

    let current = originalStart.startOf('day');

    const interval = pattern.interval || 1;
    const weekdays = pattern.weekdays?.length ? pattern.weekdays : [getWeekDay(startTime)];

    const maxIterations = 365 * 2;
    let iterations = 0;

    while (current.isBefore(patternEndDate) || current.isSame(patternEndDate)) {
      iterations++;
      if (iterations > maxIterations) break;

      let advanceBy: number;

      switch (pattern.frequency) {
        case 'daily':
          advanceBy = interval;
          break;
        case 'weekly':
          advanceBy = 0;
          break;
        case 'monthly':
          advanceBy = 0;
          break;
        default:
          advanceBy = interval;
      }

      if (pattern.frequency === 'weekly') {
        const currentWeekDay = getWeekDay(current.toDate());
        if (weekdays.includes(currentWeekDay)) {
          if (current.isAfter(originalStart.startOf('day')) || current.isSame(originalStart.startOf('day'))) {
            const candidateStart = current
              .hour(startHour)
              .minute(startMinute)
              .second(startSecond)
              .millisecond(startMillisecond);

            if (candidateStart.isBefore(patternEndDate) || candidateStart.isSame(patternEndDate)) {
              const candidateEnd = candidateStart.add(durationMinutes, 'minute');
              result.push({
                start: candidateStart.toDate(),
                end: candidateEnd.toDate(),
              });
            }
          }
        }
        current = current.add(1, 'day');
        continue;
      }

      if (pattern.frequency === 'monthly') {
        if (current.date() === originalStart.date()) {
          if (current.isAfter(originalStart.startOf('day')) || current.isSame(originalStart.startOf('day'))) {
            const candidateStart = current
              .hour(startHour)
              .minute(startMinute)
              .second(startSecond)
              .millisecond(startMillisecond);

            if (candidateStart.isBefore(patternEndDate) || candidateStart.isSame(patternEndDate)) {
              const candidateEnd = candidateStart.add(durationMinutes, 'minute');
              result.push({
                start: candidateStart.toDate(),
                end: candidateEnd.toDate(),
              });
            }
          }
        }
        current = current.add(1, 'day');
        continue;
      }

      if (pattern.frequency === 'daily') {
        if (result.length === 0 || advanceBy === interval) {
          if (current.isAfter(originalStart.startOf('day')) || current.isSame(originalStart.startOf('day'))) {
            const candidateStart = current
              .hour(startHour)
              .minute(startMinute)
              .second(startSecond)
              .millisecond(startMillisecond);

            if (candidateStart.isBefore(patternEndDate) || candidateStart.isSame(patternEndDate)) {
              const candidateEnd = candidateStart.add(durationMinutes, 'minute');
              result.push({
                start: candidateStart.toDate(),
                end: candidateEnd.toDate(),
              });
            }
          }
        }
        current = current.add(interval, 'day');
        continue;
      }

      current = current.add(1, 'day');
    }

    return result;
  }

  private getCreditService() {
    return require('./CreditService').creditService;
  }

  private getRuleConfig(ruleConfig: Record<string, unknown> | null): {
    cancelPenaltyPoints: number;
    forceCancelPenaltyPoints: number;
  } {
    const cfg = ruleConfig || {};
    return {
      cancelPenaltyPoints:
        typeof (cfg as any).cancelPenaltyPoints === 'number'
          ? (cfg as any).cancelPenaltyPoints
          : 5,
      forceCancelPenaltyPoints:
        typeof (cfg as any).forceCancelPenaltyPoints === 'number'
          ? (cfg as any).forceCancelPenaltyPoints
          : 10,
    };
  }

  async getMyBookings(
    userId: string,
    query: QueryMyBookingDto
  ): Promise<PaginationResult<Booking & { resourceName?: string }>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const qb = this.bookingRepository
      .createQueryBuilder('b')
      .leftJoin(Resource, 'r', 'r.id = b.resourceId')
      .addSelect('r.name', 'resourceName')
      .where('b.userId = :userId', { userId });

    if (query.status) {
      qb.andWhere('b.status = :status', { status: query.status });
    }

    if (query.startDate) {
      qb.andWhere('b.startTime >= :startDate', { startDate: query.startDate });
    }

    if (query.endDate) {
      qb.andWhere('b.endTime <= :endDate', { endDate: query.endDate });
    }

    if (query.resourceId) {
      qb.andWhere('b.resourceId = :resourceId', { resourceId: query.resourceId });
    }

    qb.orderBy('b.startTime', 'DESC').skip(skip).take(pageSize);

    const { entities, raw } = await qb.getRawAndEntities();
    const total = entities.length > 0 ? await qb.getCount() : 0;

    const items = entities.map((entity, idx) => ({
      ...entity,
      resourceName: (raw[idx] as any)?.resourceName,
    }));

    return {
      items: items as any,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 0,
    };
  }

  async getAllBookings(
    query: QueryAllBookingDto
  ): Promise<
    PaginationResult<
      Booking & { resourceName?: string; username?: string; realName?: string }
    >
  > {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const qb = this.bookingRepository
      .createQueryBuilder('b')
      .leftJoin(Resource, 'r', 'r.id = b.resourceId')
      .leftJoin(User, 'u', 'u.id = b.userId')
      .addSelect('r.name', 'resourceName')
      .addSelect('u.username', 'username')
      .addSelect('u.realName', 'realName');

    if (query.userId) {
      qb.andWhere('b.userId = :userId', { userId: query.userId });
    }

    if (query.status) {
      qb.andWhere('b.status = :status', { status: query.status });
    }

    if (query.approvalStatus) {
      qb.andWhere('b.approvalStatus = :approvalStatus', {
        approvalStatus: query.approvalStatus,
      });
    }

    if (query.startDate) {
      qb.andWhere('b.startTime >= :startDate', { startDate: query.startDate });
    }

    if (query.endDate) {
      qb.andWhere('b.endTime <= :endDate', { endDate: query.endDate });
    }

    if (query.resourceId) {
      qb.andWhere('b.resourceId = :resourceId', { resourceId: query.resourceId });
    }

    qb.orderBy('b.startTime', 'DESC').skip(skip).take(pageSize);

    const { entities, raw } = await qb.getRawAndEntities();
    const total = entities.length > 0 ? await qb.getCount() : 0;

    const items = entities.map((entity, idx) => ({
      ...entity,
      resourceName: (raw[idx] as any)?.resourceName,
      username: (raw[idx] as any)?.username,
      realName: (raw[idx] as any)?.realName,
    }));

    return {
      items: items as any,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 0,
    };
  }

  async getDetail(
    bookingId: string,
    userId?: string,
    isAdmin?: boolean
  ): Promise<Booking & { resource?: Resource; user?: any }> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new NotFoundError('预约不存在');
    }

    if (!isAdmin && booking.userId !== userId) {
      throw new AuthorizationError('无权查看该预约');
    }

    const resource = await this.resourceRepository.findOne({
      where: { id: booking.resourceId },
    });

    const user = await this.userRepository
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.username',
        'u.email',
        'u.realName',
        'u.phone',
        'u.role',
        'u.creditScore',
        'u.isActive',
        'u.callbackUrl',
        'u.createdAt',
      ])
      .where('u.id = :id', { id: booking.userId })
      .getRawOne();

    const userResult = user
      ? {
          id: user.u_id,
          username: user.u_username,
          email: user.u_email,
          realName: user.u_realName,
          phone: user.u_phone,
          role: user.u_role,
          creditScore: user.u_creditScore,
          isActive: user.u_isActive,
          callbackUrl: user.u_callbackUrl,
          createdAt: user.u_createdAt,
        }
      : undefined;

    return {
      ...booking,
      resource: resource ?? undefined,
      user: userResult,
    };
  }

  async cancelBooking(
    bookingId: string,
    userId: string,
    isAdmin: boolean,
    reason?: string
  ): Promise<{ booking: Booking; freeCancelled: boolean; creditDeducted: number }> {
    const result = await AppDataSource.transaction(
      async (manager: EntityManager) => {
        const booking = await manager.findOne(Booking, {
          where: { id: bookingId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!booking) {
          throw new NotFoundError('预约不存在');
        }

        if (
          booking.status === BookingStatus.CANCELLED ||
          booking.status === BookingStatus.COMPLETED ||
          booking.status === BookingStatus.NO_SHOW
        ) {
          throw new BusinessError('该预约状态不允许取消');
        }

        if (!isAdmin && booking.userId !== userId) {
          throw new AuthorizationError('无权取消该预约');
        }

        const cancelWindowMinutes = await bookingRuleService.getCancelWindowMinutes(
          booking.resourceId
        );
        const now = dayjs();
        const cancelDeadline = dayjs(booking.startTime).subtract(
          cancelWindowMinutes,
          'minute'
        );
        const freeCancelled = isAdmin || now.isBefore(cancelDeadline);

        let creditDeducted = 0;

        if (!freeCancelled) {
          const creditService = this.getCreditService();
          const rules = await manager.query(
            `SELECT "ruleConfig" FROM booking_rules WHERE "resourceId" = $1 AND "ruleType" = $2 AND "isActive" = true ORDER BY priority DESC LIMIT 1`,
            [booking.resourceId, 'cancel_window']
          );
          const ruleCfg = rules[0]?.ruleConfig
            ? (rules[0].ruleConfig as Record<string, unknown>)
            : null;
          const penaltyCfg = this.getRuleConfig(ruleCfg);

          if (isAdmin) {
            creditDeducted = penaltyCfg.forceCancelPenaltyPoints;
          } else {
            creditDeducted = penaltyCfg.cancelPenaltyPoints;
          }

          const changeType = isAdmin
            ? CreditChangeType.FORCE_CANCEL
            : CreditChangeType.CANCEL_OVERTIME;
          const deductReason = isAdmin
            ? `管理员强制取消预约扣${creditDeducted}分`
            : `超时取消预约扣${creditDeducted}分`;

          await creditService.deductCredit(
            booking.userId,
            changeType,
            booking.id,
            deductReason,
            creditDeducted,
            isAdmin ? userId : undefined,
            manager
          );
        }

        booking.status = BookingStatus.CANCELLED;
        booking.cancelReason = reason ?? null;
        booking.cancelledBy = userId;
        booking.cancelledAt = new Date();

        const savedBooking = await manager.save(booking);

        return {
          booking: savedBooking,
          freeCancelled,
          creditDeducted,
        };
      }
    );

    return result;
  }

  async forceCancel(
    bookingId: string,
    adminId: string,
    reason: string
  ): Promise<Booking> {
    const result = await this.cancelBooking(bookingId, adminId, true, reason);
    return result.booking;
  }

  async approveBooking(
    bookingId: string,
    adminId: string,
    approved: boolean,
    remark?: string
  ): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new NotFoundError('预约不存在');
    }

    if (booking.approvalStatus !== BookingApprovalStatus.PENDING) {
      throw new BusinessError('该预约当前不在待审核状态');
    }

    if (approved) {
      booking.approvalStatus = BookingApprovalStatus.APPROVED;
      booking.status = BookingStatus.CONFIRMED;
    } else {
      booking.approvalStatus = BookingApprovalStatus.REJECTED;
      booking.status = BookingStatus.CANCELLED;
      booking.cancelReason = remark ?? '预约审核未通过';
      booking.cancelledBy = adminId;
      booking.cancelledAt = new Date();
    }

    booking.approverId = adminId;
    booking.approvalRemark = remark ?? null;

    return await this.bookingRepository.save(booking);
  }

  async processNoShow(): Promise<number> {
    const bufferMinutes = 30;
    const cutoffTime = dayjs().subtract(bufferMinutes, 'minute').toDate();

    const noShowBookings = await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.endTime < :cutoffTime', { cutoffTime })
      .andWhere('b.status = :status', { status: BookingStatus.CONFIRMED })
      .andWhere(
        `b.id NOT IN (
          SELECT DISTINCT "bookingId" 
          FROM credit_records 
          WHERE "changeType" = :changeType
        )`
      )
      .setParameter('changeType', CreditChangeType.NO_SHOW)
      .getMany();

    if (noShowBookings.length === 0) {
      return 0;
    }

    const creditService = this.getCreditService();

    for (const booking of noShowBookings) {
      await AppDataSource.transaction(async (manager) => {
        booking.status = BookingStatus.NO_SHOW;
        await manager.save(booking);

        await creditService.deductCredit(
          booking.userId,
          CreditChangeType.NO_SHOW,
          booking.id,
          '预约未到场扣10分',
          10,
          undefined,
          manager
        );
      });
    }

    return noShowBookings.length;
  }

  async sendReminderCallbacks(): Promise<number> {
    const now = dayjs();
    const windowStart = now.add(15, 'minute');
    const windowEnd = now.add(16, 'minute');

    const bookings = await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.status = :status', { status: BookingStatus.CONFIRMED })
      .andWhere('b.reminderSent = :reminderSent', { reminderSent: false })
      .andWhere('b.startTime >= :windowStart', { windowStart: windowStart.toDate() })
      .andWhere('b.startTime < :windowEnd', { windowEnd: windowEnd.toDate() })
      .getMany();

    if (bookings.length === 0) {
      return 0;
    }

    let sentCount = 0;

    for (const booking of bookings) {
      try {
        const user = await this.userRepository.findOne({
          where: { id: booking.userId },
        });

        if (!user || !user.callbackUrl) {
          continue;
        }

        const resource = await this.resourceRepository.findOne({
          where: { id: booking.resourceId },
        });

        const payload = {
          bookingId: booking.id,
          title: booking.title,
          startTime: booking.startTime.toISOString(),
          endTime: booking.endTime.toISOString(),
          resourceName: resource?.name || '',
          username: user.username,
        };

        await axios.post(user.callbackUrl, payload, { timeout: 5000 });

        booking.reminderSent = true;
        await this.bookingRepository.save(booking);
        sentCount++;
      } catch (err) {
        console.error(
          `发送预约提醒失败 bookingId=${booking.id}:`,
          (err as Error).message
        );
      }
    }

    return sentCount;
  }

  async completeBookings(): Promise<number> {
    const now = new Date();

    const result = await this.bookingRepository
      .createQueryBuilder()
      .update(Booking)
      .set({ status: BookingStatus.COMPLETED })
      .where('endTime < :now', { now })
      .andWhere('status = :status', { status: BookingStatus.CONFIRMED })
      .execute();

    return result.affected ?? 0;
  }
}

export const bookingService = new BookingService();
export default BookingService;
