import { Repository } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { BookingRule, BookingRuleType } from '../entity/BookingRule';
import { Booking, BookingStatus } from '../entity/Booking';
import { Resource } from '../entity/Resource';
import {
  CreateBookingRuleDto,
  UpdateBookingRuleDto,
  QueryRuleDto,
} from '../types/dto';
import { PaginationResult, BookingRuleCheckResult } from '../types';
import { NotFoundError, ValidationError } from '../utils/errors';
import {
  diffMinutes,
  startOfDay,
  endOfDay,
} from '../utils/date';
import dayjs from 'dayjs';

const RULE_TYPE_NAMES: Record<BookingRuleType, string> = {
  [BookingRuleType.DAILY_LIMIT]: '每日预约次数限制',
  [BookingRuleType.WEEKLY_LIMIT]: '每周预约次数限制',
  [BookingRuleType.DURATION_LIMIT]: '预约时长限制',
  [BookingRuleType.ADVANCE_BOOKING]: '提前预约时间限制',
  [BookingRuleType.CANCEL_WINDOW]: '免费取消窗口',
  [BookingRuleType.APPROVAL_REQUIRED]: '预约审批要求',
  [BookingRuleType.RECURRING_ENABLED]: '周期预约允许',
};

export interface CheckRulesOptions {
  isRecurring?: boolean;
}

class BookingRuleService {
  private bookingRuleRepository: Repository<BookingRule>;
  private bookingRepository: Repository<Booking>;
  private resourceRepository: Repository<Resource>;

  constructor() {
    this.bookingRuleRepository = AppDataSource.getRepository(BookingRule);
    this.bookingRepository = AppDataSource.getRepository(Booking);
    this.resourceRepository = AppDataSource.getRepository(Resource);
  }

  async create(dto: CreateBookingRuleDto): Promise<BookingRule> {
    const resource = await this.resourceRepository.findOne({
      where: { id: dto.resourceId },
    });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    const rule = this.bookingRuleRepository.create({
      resourceId: dto.resourceId,
      ruleType: dto.ruleType,
      ruleValue: dto.ruleValue,
      ruleConfig: dto.ruleConfig ?? null,
      description: dto.description ?? null,
      priority: dto.priority ?? 0,
      isActive: dto.isActive ?? true,
    });

    return await this.bookingRuleRepository.save(rule);
  }

  async update(id: string, dto: UpdateBookingRuleDto): Promise<BookingRule> {
    const rule = await this.bookingRuleRepository.findOne({ where: { id } });
    if (!rule) {
      throw new NotFoundError('预约规则不存在');
    }

    if (dto.ruleType !== undefined) rule.ruleType = dto.ruleType;
    if (dto.ruleValue !== undefined) rule.ruleValue = dto.ruleValue;
    if (dto.ruleConfig !== undefined) rule.ruleConfig = dto.ruleConfig ?? null;
    if (dto.description !== undefined) rule.description = dto.description ?? null;
    if (dto.priority !== undefined) rule.priority = dto.priority;
    if (dto.isActive !== undefined) rule.isActive = dto.isActive;

    return await this.bookingRuleRepository.save(rule);
  }

  async delete(id: string): Promise<void> {
    const rule = await this.bookingRuleRepository.findOne({ where: { id } });
    if (!rule) {
      throw new NotFoundError('预约规则不存在');
    }
    await this.bookingRuleRepository.remove(rule);
  }

  async getById(id: string): Promise<BookingRule> {
    const rule = await this.bookingRuleRepository.findOne({ where: { id } });
    if (!rule) {
      throw new NotFoundError('预约规则不存在');
    }
    return rule;
  }

  async list(query: QueryRuleDto): Promise<PaginationResult<BookingRule>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const qb = this.bookingRuleRepository.createQueryBuilder('r');

    if (query.resourceId !== undefined) {
      qb.andWhere('r.resourceId = :resourceId', { resourceId: query.resourceId });
    }

    if (query.ruleType !== undefined) {
      qb.andWhere('r.ruleType = :ruleType', { ruleType: query.ruleType });
    }

    qb.orderBy('r.priority', 'DESC')
      .addOrderBy('r.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 0,
    };
  }

  async getByResourceId(resourceId: string): Promise<BookingRule[]> {
    return await this.bookingRuleRepository.find({
      where: { resourceId, isActive: true },
      order: { priority: 'DESC', createdAt: 'DESC' },
    });
  }

  async getCancelWindowMinutes(resourceId: string): Promise<number> {
    const rule = await this.bookingRuleRepository.findOne({
      where: {
        resourceId,
        ruleType: BookingRuleType.CANCEL_WINDOW,
        isActive: true,
      },
      order: { priority: 'DESC' },
    });

    if (!rule) {
      return 30;
    }

    if (rule.ruleConfig && typeof (rule.ruleConfig as any).minutes === 'number') {
      return (rule.ruleConfig as any).minutes;
    }

    const parsed = parseInt(rule.ruleValue, 10);
    return isNaN(parsed) ? 30 : parsed;
  }

  async isApprovalRequired(resourceId: string): Promise<boolean> {
    const rule = await this.bookingRuleRepository.findOne({
      where: {
        resourceId,
        ruleType: BookingRuleType.APPROVAL_REQUIRED,
        isActive: true,
      },
      order: { priority: 'DESC' },
    });

    if (!rule) {
      return false;
    }

    return rule.ruleValue === 'true';
  }

  async isRecurringAllowed(resourceId: string): Promise<boolean> {
    const rule = await this.bookingRuleRepository.findOne({
      where: {
        resourceId,
        ruleType: BookingRuleType.RECURRING_ENABLED,
        isActive: true,
      },
      order: { priority: 'DESC' },
    });

    if (!rule) {
      return true;
    }

    return rule.ruleValue === 'true';
  }

  async checkRules(
    resourceId: string,
    userId: string,
    startTime: Date,
    endTime: Date,
    options?: CheckRulesOptions
  ): Promise<BookingRuleCheckResult[]> {
    const results: BookingRuleCheckResult[] = [];

    if (startTime >= endTime) {
      throw new ValidationError('开始时间必须早于结束时间');
    }

    const resource = await this.resourceRepository.findOne({
      where: { id: resourceId },
    });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    const rules = await this.bookingRuleRepository.find({
      where: { resourceId, isActive: true },
      order: { priority: 'DESC', createdAt: 'DESC' },
    });

    for (const rule of rules) {
      const result = await this.checkSingleRule(
        rule,
        userId,
        startTime,
        endTime,
        resource,
        options
      );
      if (!result.passed) {
        results.push(result);
      }
    }

    return results;
  }

  private async checkSingleRule(
    rule: BookingRule,
    userId: string,
    startTime: Date,
    endTime: Date,
    resource: Resource,
    options?: CheckRulesOptions
  ): Promise<BookingRuleCheckResult> {
    const baseResult: BookingRuleCheckResult = {
      passed: true,
      ruleId: rule.id,
      ruleType: rule.ruleType,
      ruleName: RULE_TYPE_NAMES[rule.ruleType] || rule.ruleType,
    };

    switch (rule.ruleType) {
      case BookingRuleType.DAILY_LIMIT:
        return this.checkDailyLimit(rule, userId, resource.id, startTime, baseResult);

      case BookingRuleType.WEEKLY_LIMIT:
        return this.checkWeeklyLimit(rule, userId, resource.id, startTime, baseResult);

      case BookingRuleType.DURATION_LIMIT:
        return this.checkDurationLimit(rule, startTime, endTime, resource, baseResult);

      case BookingRuleType.ADVANCE_BOOKING:
        return this.checkAdvanceBooking(rule, startTime, resource, baseResult);

      case BookingRuleType.CANCEL_WINDOW:
        return baseResult;

      case BookingRuleType.APPROVAL_REQUIRED:
        return baseResult;

      case BookingRuleType.RECURRING_ENABLED:
        return this.checkRecurringEnabled(rule, options, baseResult);

      default:
        return baseResult;
    }
  }

  private async checkDailyLimit(
    rule: BookingRule,
    userId: string,
    resourceId: string,
    startTime: Date,
    baseResult: BookingRuleCheckResult
  ): Promise<BookingRuleCheckResult> {
    const limit = parseInt(rule.ruleValue, 10);
    if (isNaN(limit) || limit <= 0) {
      return baseResult;
    }

    const dayStart = startOfDay(startTime);
    const dayEnd = endOfDay(startTime);

    const activeStatuses = [
      BookingStatus.PENDING_APPROVAL,
      BookingStatus.CONFIRMED,
      BookingStatus.COMPLETED,
      BookingStatus.NO_SHOW,
    ];

    const activeCount = await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.userId = :userId', { userId })
      .andWhere('b.resourceId = :resourceId', { resourceId })
      .andWhere('b.startTime >= :dayStart', { dayStart })
      .andWhere('b.startTime <= :dayEnd', { dayEnd })
      .andWhere('b.status IN (:...statuses)', { statuses: activeStatuses })
      .getCount();

    if (activeCount >= limit) {
      return {
        ...baseResult,
        passed: false,
        message: `每日预约次数已达上限，最多${limit}次/天，当前已预约${activeCount}次`,
        actualValue: activeCount,
        thresholdValue: limit,
      };
    }

    return baseResult;
  }

  private async checkWeeklyLimit(
    rule: BookingRule,
    userId: string,
    resourceId: string,
    startTime: Date,
    baseResult: BookingRuleCheckResult
  ): Promise<BookingRuleCheckResult> {
    const limit = parseInt(rule.ruleValue, 10);
    if (isNaN(limit) || limit <= 0) {
      return baseResult;
    }

    const start = dayjs(startTime).startOf('week').add(1, 'day').toDate();
    const end = dayjs(start).add(6, 'day').endOf('day').toDate();

    const activeStatuses = [
      BookingStatus.PENDING_APPROVAL,
      BookingStatus.CONFIRMED,
      BookingStatus.COMPLETED,
      BookingStatus.NO_SHOW,
    ];

    const activeCount = await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.userId = :userId', { userId })
      .andWhere('b.resourceId = :resourceId', { resourceId })
      .andWhere('b.startTime >= :weekStart', { weekStart: start })
      .andWhere('b.startTime <= :weekEnd', { weekEnd: end })
      .andWhere('b.status IN (:...statuses)', { statuses: activeStatuses })
      .getCount();

    if (activeCount >= limit) {
      return {
        ...baseResult,
        passed: false,
        message: `每周预约次数已达上限，最多${limit}次/周，当前已预约${activeCount}次`,
        actualValue: activeCount,
        thresholdValue: limit,
      };
    }

    return baseResult;
  }

  private checkDurationLimit(
    rule: BookingRule,
    startTime: Date,
    endTime: Date,
    resource: Resource,
    baseResult: BookingRuleCheckResult
  ): BookingRuleCheckResult {
    const duration = diffMinutes(startTime, endTime);

    const config = (rule.ruleConfig || {}) as Record<string, any>;
    let maxContinuousMinutes: number;
    if (typeof config.maxContinuousMinutes === 'number') {
      maxContinuousMinutes = config.maxContinuousMinutes;
    } else {
      const parsed = parseInt(rule.ruleValue, 10);
      maxContinuousMinutes = isNaN(parsed) ? resource.maxDurationMinutes : parsed;
    }

    const effectiveMax = Math.min(maxContinuousMinutes, resource.maxDurationMinutes);
    const effectiveMin = resource.minDurationMinutes;

    if (duration < effectiveMin) {
      return {
        ...baseResult,
        passed: false,
        message: `预约时长过短，最少需要${effectiveMin}分钟，当前${duration}分钟`,
        actualValue: duration,
        thresholdValue: effectiveMin,
      };
    }

    if (duration > effectiveMax) {
      return {
        ...baseResult,
        passed: false,
        message: `预约时长过长，最多${effectiveMax}分钟，当前${duration}分钟`,
        actualValue: duration,
        thresholdValue: effectiveMax,
      };
    }

    return baseResult;
  }

  private checkAdvanceBooking(
    rule: BookingRule,
    startTime: Date,
    resource: Resource,
    baseResult: BookingRuleCheckResult
  ): BookingRuleCheckResult {
    const now = new Date();
    const advanceMinutes = diffMinutes(now, startTime);

    const config = (rule.ruleConfig || {}) as Record<string, any>;
    const minFromRule = typeof config.minMinutes === 'number'
      ? config.minMinutes
      : parseInt(rule.ruleValue, 10);
    const maxFromRule = typeof config.maxMinutes === 'number'
      ? config.maxMinutes
      : null;

    const ruleMin = isNaN(minFromRule) ? 0 : minFromRule;
    const resourceMin = resource.minAdvanceMinutes;
    const effectiveMin = Math.max(ruleMin, resourceMin);

    const resourceMax = resource.maxAdvanceDays * 24 * 60;
    const effectiveMax = maxFromRule !== null
      ? Math.min(maxFromRule, resourceMax)
      : resourceMax;

    if (advanceMinutes < effectiveMin) {
      return {
        ...baseResult,
        passed: false,
        message: `提前预约时间不足，最少需提前${effectiveMin}分钟，当前仅提前${advanceMinutes}分钟`,
        actualValue: advanceMinutes,
        thresholdValue: effectiveMin,
      };
    }

    if (advanceMinutes > effectiveMax) {
      const maxDays = Math.floor(effectiveMax / (24 * 60));
      const maxHours = Math.floor((effectiveMax % (24 * 60)) / 60);
      const maxStr = maxDays > 0
        ? `${maxDays}天${maxHours > 0 ? maxHours + '小时' : ''}`
        : `${effectiveMax}分钟`;
      return {
        ...baseResult,
        passed: false,
        message: `提前预约时间过长，最多可提前${maxStr}预约`,
        actualValue: advanceMinutes,
        thresholdValue: effectiveMax,
      };
    }

    return baseResult;
  }

  private checkRecurringEnabled(
    rule: BookingRule,
    options: CheckRulesOptions | undefined,
    baseResult: BookingRuleCheckResult
  ): BookingRuleCheckResult {
    const isEnabled = rule.ruleValue === 'true';

    if (options?.isRecurring && !isEnabled) {
      return {
        ...baseResult,
        passed: false,
        message: '该资源不允许创建周期预约',
        actualValue: 'false',
        thresholdValue: 'true',
      };
    }

    return baseResult;
  }
}

export const bookingRuleService = new BookingRuleService();
export default BookingRuleService;
