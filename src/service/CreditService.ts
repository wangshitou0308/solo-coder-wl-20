import { Repository, FindOptionsWhere, EntityManager, Between } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { User } from '../entity/User';
import { CreditRecord, CreditChangeType } from '../entity/CreditRecord';
import { QueryCreditRecordDto } from '../types/dto';
import { PaginationResult } from '../types';
import { config } from '../config/env';
import { NotFoundError, ValidationError } from '../utils/errors';
import dayjs from 'dayjs';

export class CreditService {
  private userRepository: Repository<User>;
  private creditRecordRepository: Repository<CreditRecord>;

  constructor() {
    this.userRepository = AppDataSource.getRepository(User);
    this.creditRecordRepository = AppDataSource.getRepository(CreditRecord);
  }

  async getCredit(userId: string): Promise<{
    score: number;
    threshold: number;
    recordCount: number;
    canBook: boolean;
  }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('用户不存在');
    }

    const recordCount = await this.creditRecordRepository.count({
      where: { userId },
    });

    return {
      score: user.creditScore,
      threshold: config.credit.threshold,
      recordCount,
      canBook: user.creditScore >= config.credit.threshold,
    };
  }

  async getRecords(
    userId: string,
    query: QueryCreditRecordDto
  ): Promise<PaginationResult<CreditRecord>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const where: FindOptionsWhere<CreditRecord> = { userId };

    if (query.changeType) {
      where.changeType = query.changeType as CreditChangeType;
    }

    if (query.startDate && query.endDate) {
      where.createdAt = Between(
        dayjs(query.startDate).startOf('day').toDate(),
        dayjs(query.endDate).endOf('day').toDate()
      );
    } else if (query.startDate) {
      where.createdAt = Between(
        dayjs(query.startDate).startOf('day').toDate(),
        dayjs().endOf('day').toDate()
      );
    } else if (query.endDate) {
      where.createdAt = Between(
        dayjs('2000-01-01').toDate(),
        dayjs(query.endDate).endOf('day').toDate()
      );
    }

    const [items, total] = await this.creditRecordRepository.findAndCount({
      where,
      skip,
      take: pageSize,
      order: { createdAt: 'DESC' },
    });

    const totalPages = Math.ceil(total / pageSize) || 0;

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async getAllRecords(
    query: QueryCreditRecordDto
  ): Promise<
    PaginationResult<CreditRecord & { username?: string; realName?: string }>
  > {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const qb = this.creditRecordRepository
      .createQueryBuilder('cr')
      .leftJoin('users', 'u', 'cr.userId = u.id')
      .select([
        'cr.id as id',
        'cr.userId as userId',
        'cr.bookingId as bookingId',
        'cr.changeType as changeType',
        'cr.changeAmount as changeAmount',
        'cr.balanceAfter as balanceAfter',
        'cr.reason as reason',
        'cr.operatorId as operatorId',
        'cr.createdAt as createdAt',
        'u.username as username',
        'u.realName as realName',
      ]);

    if (query.userId) {
      qb.andWhere('cr.userId = :userId', { userId: query.userId });
    }

    if (query.changeType) {
      qb.andWhere('cr.changeType = :changeType', {
        changeType: query.changeType,
      });
    }

    if (query.startDate) {
      qb.andWhere('cr.createdAt >= :startDate', {
        startDate: dayjs(query.startDate).startOf('day').toDate(),
      });
    }

    if (query.endDate) {
      qb.andWhere('cr.createdAt <= :endDate', {
        endDate: dayjs(query.endDate).endOf('day').toDate(),
      });
    }

    qb.orderBy('cr.createdAt', 'DESC').skip(skip).take(pageSize);

    const rawItems = await qb.getRawMany();
    const countQb = this.creditRecordRepository
      .createQueryBuilder('cr')
      .select('COUNT(DISTINCT cr.id)', 'count');

    if (query.userId) {
      countQb.andWhere('cr.userId = :userId', { userId: query.userId });
    }

    if (query.changeType) {
      countQb.andWhere('cr.changeType = :changeType', {
        changeType: query.changeType,
      });
    }

    if (query.startDate) {
      countQb.andWhere('cr.createdAt >= :startDate', {
        startDate: dayjs(query.startDate).startOf('day').toDate(),
      });
    }

    if (query.endDate) {
      countQb.andWhere('cr.createdAt <= :endDate', {
        endDate: dayjs(query.endDate).endOf('day').toDate(),
      });
    }

    const countResult = await countQb.getRawOne();
    const total = parseInt(countResult?.count ?? '0', 10);
    const totalPages = Math.ceil(total / pageSize) || 0;

    const items = rawItems.map((item) => ({
      id: item.id,
      userId: item.userid,
      bookingId: item.bookingid,
      changeType: item.changetype,
      changeAmount: Number(item.changeamount),
      balanceAfter: Number(item.balanceafter),
      reason: item.reason,
      operatorId: item.operatorid,
      createdAt: item.createdat,
      username: item.username,
      realName: item.realname,
    })) as Array<CreditRecord & { username?: string; realName?: string }>;

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async deductCredit(
    userId: string,
    changeType: 'cancel_overtime' | 'no_show' | 'force_cancel',
    bookingId: string | null,
    reason: string,
    amount?: number
  ): Promise<number> {
    const defaultAmounts: Record<string, number> = {
      cancel_overtime: 5,
      no_show: 10,
      force_cancel: 10,
    };

    const deductAmount = amount ?? defaultAmounts[changeType];

    if (deductAmount <= 0) {
      throw new ValidationError('扣减分数必须大于0');
    }

    return await AppDataSource.transaction(async (manager: EntityManager) => {
      const userRepo = manager.getRepository(User);
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        throw new NotFoundError('用户不存在');
      }

      const balanceAfter = Math.max(user.creditScore - deductAmount, 0);
      user.creditScore = balanceAfter;
      await userRepo.save(user);

      await this.createRecord(
        manager,
        userId,
        changeType as CreditChangeType,
        -deductAmount,
        balanceAfter,
        reason,
        bookingId
      );

      return balanceAfter;
    });
  }

  async restoreCredit(
    userId: string,
    amount: number,
    reason: string,
    operatorId?: string
  ): Promise<number> {
    if (amount <= 0) {
      throw new ValidationError('恢复分数必须大于0');
    }

    return await AppDataSource.transaction(async (manager: EntityManager) => {
      const userRepo = manager.getRepository(User);
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        throw new NotFoundError('用户不存在');
      }

      const balanceAfter = Math.min(
        user.creditScore + amount,
        config.credit.defaultScore
      );
      const actualChange = balanceAfter - user.creditScore;
      user.creditScore = balanceAfter;
      await userRepo.save(user);

      if (actualChange > 0) {
        await this.createRecord(
          manager,
          userId,
          CreditChangeType.RESTORE,
          actualChange,
          balanceAfter,
          reason,
          null,
          operatorId
        );
      }

      return balanceAfter;
    });
  }

  async adminAdjust(
    userId: string,
    amount: number,
    reason: string,
    operatorId: string
  ): Promise<number> {
    return await AppDataSource.transaction(async (manager: EntityManager) => {
      const userRepo = manager.getRepository(User);
      const user = await userRepo.findOne({ where: { id: userId } });

      if (!user) {
        throw new NotFoundError('用户不存在');
      }

      const rawScore = user.creditScore + amount;
      const balanceAfter = Math.max(
        0,
        Math.min(rawScore, config.credit.defaultScore)
      );
      const actualChange = balanceAfter - user.creditScore;
      user.creditScore = balanceAfter;
      await userRepo.save(user);

      if (actualChange !== 0) {
        await this.createRecord(
          manager,
          userId,
          CreditChangeType.ADMIN_ADJUST,
          actualChange,
          balanceAfter,
          reason,
          null,
          operatorId
        );
      }

      return balanceAfter;
    });
  }

  async createRecord(
    txManager: EntityManager,
    userId: string,
    changeType: CreditChangeType,
    changeAmount: number,
    balanceAfter: number,
    reason: string,
    bookingId?: string | null,
    operatorId?: string
  ): Promise<CreditRecord> {
    const recordRepo = txManager.getRepository(CreditRecord);
    const record = recordRepo.create({
      userId,
      bookingId: bookingId ?? null,
      changeType,
      changeAmount,
      balanceAfter,
      reason,
      operatorId: operatorId ?? null,
    });
    return await recordRepo.save(record);
  }
}

export const creditService = new CreditService();
