import { Repository, In } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { Booking, BookingStatus } from '../entity/Booking';
import { Resource, ResourceStatus } from '../entity/Resource';
import { ResourceGroup } from '../entity/ResourceGroup';
import { User } from '../entity/User';
import { StatisticsQueryDto } from '../types/dto';
import {
  ResourceUtilization,
  SlotHeatmap,
  UserRanking,
} from '../types';
import {
  getDatesInRange,
  generateTimeSlots,
  isTimeOverlap,
  getWeekDay,
  diffMinutes,
  formatTime,
  formatDate,
} from '../utils/date';
import dayjs from 'dayjs';

export class StatisticsService {
  private bookingRepository: Repository<Booking>;
  private resourceRepository: Repository<Resource>;
  private userRepository: Repository<User>;
  private resourceGroupRepository: Repository<ResourceGroup>;

  constructor() {
    this.bookingRepository = AppDataSource.getRepository(Booking);
    this.resourceRepository = AppDataSource.getRepository(Resource);
    this.userRepository = AppDataSource.getRepository(User);
    this.resourceGroupRepository = AppDataSource.getRepository(ResourceGroup);
  }

  private calculateDailyMinutes(startTime: string, endTime: string): number {
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    return (endH * 60 + endM) - (startH * 60 + startM);
  }

  private calculateResourceAvailableMinutes(
    resource: Resource,
    startDate: Date,
    endDate: Date
  ): number {
    const dates = getDatesInRange(startDate, endDate);
    const weeklyDays = resource.weeklyAvailableDays.split(',').map(Number);
    const dailyMinutes = this.calculateDailyMinutes(
      resource.dailyStartTime,
      resource.dailyEndTime
    );

    let totalMinutes = 0;
    for (const date of dates) {
      const weekDay = getWeekDay(date);
      if (weeklyDays.includes(weekDay)) {
        totalMinutes += dailyMinutes;
      }
    }
    return totalMinutes;
  }

  private async filterResourcesByQuery(
    query: StatisticsQueryDto
  ): Promise<Resource[]> {
    const where: any = {};

    if (query.resourceId) {
      where.id = query.resourceId;
    }

    if (query.groupId) {
      where.groupId = query.groupId;
    }

    return await this.resourceRepository.find({ where });
  }

  async getResourceUtilization(
    query: StatisticsQueryDto
  ): Promise<ResourceUtilization[]> {
    const startDate = dayjs(query.startDate).startOf('day').toDate();
    const endDate = dayjs(query.endDate).endOf('day').toDate();

    const resources = await this.filterResourcesByQuery(query);

    if (resources.length === 0) {
      return [];
    }

    const resourceIds = resources.map((r) => r.id);

    const bookingStats = await this.bookingRepository
      .createQueryBuilder('b')
      .select('b.resourceId', 'resourceId')
      .addSelect('COALESCE(SUM(b.durationMinutes), 0)', 'usedMinutes')
      .addSelect('COUNT(b.id)', 'bookingCount')
      .where('b.resourceId IN (:...resourceIds)', { resourceIds })
      .andWhere('b.status != :cancelledStatus', {
        cancelledStatus: BookingStatus.CANCELLED,
      })
      .andWhere('b.startTime >= :startDate', { startDate })
      .andWhere('b.startTime <= :endDate', { endDate })
      .groupBy('b.resourceId')
      .getRawMany();

    const statsMap = new Map<string, { usedMinutes: number; bookingCount: number }>();
    for (const stat of bookingStats) {
      statsMap.set(stat.resourceid, {
        usedMinutes: Number(stat.usedminutes),
        bookingCount: Number(stat.bookingcount),
      });
    }

    const result: ResourceUtilization[] = resources.map((resource) => {
      const stats = statsMap.get(resource.id) ?? {
        usedMinutes: 0,
        bookingCount: 0,
      };
      const totalMinutes = this.calculateResourceAvailableMinutes(
        resource,
        startDate,
        endDate
      );
      const utilizationRate =
        totalMinutes === 0
          ? 0
          : Math.round((stats.usedMinutes / totalMinutes) * 10000) / 100;

      return {
        resourceId: resource.id,
        resourceName: resource.name,
        totalMinutes,
        usedMinutes: stats.usedMinutes,
        utilizationRate,
        bookingCount: stats.bookingCount,
      };
    });

    result.sort((a, b) => b.utilizationRate - a.utilizationRate);

    return result;
  }

  async getSlotHeatmap(
    query: StatisticsQueryDto
  ): Promise<SlotHeatmap[]> {
    const startDate = dayjs(query.startDate).startOf('day').toDate();
    const endDate = dayjs(query.endDate).endOf('day').toDate();

    const resources = await this.filterResourcesByQuery(query);

    if (resources.length === 0) {
      return [];
    }

    const resourceIds = resources.map((r) => r.id);
    const dates = getDatesInRange(startDate, endDate);

    const bookings = await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.resourceId IN (:...resourceIds)', { resourceIds })
      .andWhere('b.status != :cancelledStatus', {
        cancelledStatus: BookingStatus.CANCELLED,
      })
      .andWhere('b.startTime >= :rangeStart', {
        rangeStart: dayjs(startDate).startOf('day').toDate(),
      })
      .andWhere('b.startTime <= :rangeEnd', {
        rangeEnd: dayjs(endDate).endOf('day').toDate(),
      })
      .getMany();

    const heatmapMap = new Map<string, SlotHeatmap>();

    for (const date of dates) {
      for (const resource of resources) {
        const weeklyDays = resource.weeklyAvailableDays.split(',').map(Number);
        const weekDay = getWeekDay(date);
        if (!weeklyDays.includes(weekDay)) continue;

        const granularity = resource.bookingGranularityMinutes;
        const slots = generateTimeSlots(
          date,
          resource.dailyStartTime,
          resource.dailyEndTime,
          granularity
        );

        const dailyBookings = bookings.filter((b) => {
          if (b.resourceId !== resource.id) return false;
          return dayjs(b.startTime).isSame(dayjs(date), 'day');
        });

        for (const slot of slots) {
          const slotLabel = `${formatTime(slot.start)}-${formatTime(slot.end)}`;
          const dateStr = formatDate(date);
          const key = `${dateStr}|${slotLabel}`;

          let bookingCount = 0;
          for (const booking of dailyBookings) {
            if (isTimeOverlap(slot.start, slot.end, booking.startTime, booking.endTime)) {
              bookingCount++;
            }
          }

          const existing = heatmapMap.get(key);
          if (existing) {
            existing.bookingCount += bookingCount;
          } else {
            const totalSlotsMinutes = granularity;
            const usedMinutes = Math.min(bookingCount * granularity, totalSlotsMinutes);
            const utilizationRate =
              totalSlotsMinutes === 0
                ? 0
                : Math.round((usedMinutes / totalSlotsMinutes) * 10000) / 100;

            heatmapMap.set(key, {
              date: dateStr,
              timeSlot: slotLabel,
              bookingCount,
              utilizationRate,
            });
          }
        }
      }
    }

    const result = Array.from(heatmapMap.values());

    for (const item of result) {
      let maxCount = 0;
      for (const res of resources) {
        if (res.capacity > maxCount) maxCount = res.capacity;
      }
      if (maxCount > 0) {
        const rate = Math.round((item.bookingCount / maxCount) * 10000) / 100;
        item.utilizationRate = Math.min(rate, 100);
      }
    }

    result.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.timeSlot.localeCompare(b.timeSlot);
    });

    return result;
  }

  async getUserRanking(
    query: StatisticsQueryDto,
    limit: number = 20
  ): Promise<UserRanking[]> {
    const startDate = dayjs(query.startDate).startOf('day').toDate();
    const endDate = dayjs(query.endDate).endOf('day').toDate();

    const bookingStats = await this.bookingRepository
      .createQueryBuilder('b')
      .select('b.userId', 'userId')
      .addSelect(
        "COUNT(CASE WHEN b.status != 'cancelled' THEN 1 END)",
        'bookingCount'
      )
      .addSelect(
        "COUNT(CASE WHEN b.status = 'cancelled' THEN 1 END)",
        'cancelCount'
      )
      .where('b.startTime >= :startDate', { startDate })
      .andWhere('b.startTime <= :endDate', { endDate })
      .groupBy('b.userId')
      .orderBy('bookingCount', 'DESC')
      .limit(limit)
      .getRawMany();

    if (bookingStats.length === 0) {
      return [];
    }

    const userIds = bookingStats.map((s) => s.userid);
    const users = await this.userRepository.find({
      where: { id: In(userIds) },
      select: ['id', 'username', 'realName'],
    });

    const userMap = new Map<string, { username: string; realName: string }>();
    for (const user of users) {
      userMap.set(user.id, {
        username: user.username,
        realName: user.realName ?? '',
      });
    }

    return bookingStats.map((stat) => {
      const bookingCount = Number(stat.bookingcount);
      const cancelCount = Number(stat.cancelcount);
      const total = bookingCount + cancelCount;
      const cancelRate = total === 0 ? 0 : Math.round((cancelCount / total) * 10000) / 100;
      const userInfo = userMap.get(stat.userid) ?? {
        username: '未知用户',
        realName: '',
      };

      return {
        userId: stat.userid,
        username: userInfo.username,
        realName: userInfo.realName,
        bookingCount,
        cancelCount,
        cancelRate,
      };
    });
  }

  async getOverview(query: StatisticsQueryDto): Promise<any> {
    const startDate = dayjs(query.startDate).startOf('day').toDate();
    const endDate = dayjs(query.endDate).endOf('day').toDate();

    const [resourceStats, allResources, totalUsers] = await Promise.all([
      this.getResourceUtilization(query),
      this.resourceRepository.find({
        where: query.groupId ? { groupId: query.groupId } : {},
      }),
      this.userRepository.count(),
    ]);

    const totalResources = allResources.length;
    const activeResources = allResources.filter(
      (r) => r.status === ResourceStatus.ACTIVE
    ).length;

    const bookingQb = this.bookingRepository
      .createQueryBuilder('b')
      .select('COUNT(b.id)', 'totalBookings')
      .addSelect(
        "COUNT(CASE WHEN b.status = 'confirmed' THEN 1 END)",
        'confirmedBookings'
      )
      .addSelect(
        "COUNT(CASE WHEN b.status = 'cancelled' THEN 1 END)",
        'cancelledBookings'
      )
      .addSelect(
        "COUNT(CASE WHEN b.status = 'no_show' THEN 1 END)",
        'noShowBookings'
      )
      .addSelect('COALESCE(SUM(b.durationMinutes), 0)', 'totalBookingMinutes')
      .where('b.startTime >= :startDate', { startDate })
      .andWhere('b.startTime <= :endDate', { endDate });

    if (query.resourceId) {
      bookingQb.andWhere('b.resourceId = :resourceId', {
        resourceId: query.resourceId,
      });
    } else if (query.groupId) {
      const groupResources = allResources.map((r) => r.id);
      if (groupResources.length > 0) {
        bookingQb.andWhere('b.resourceId IN (:...resourceIds)', {
          resourceIds: groupResources,
        });
      }
    }

    const bookingResult = await bookingQb.getRawOne();

    const activeUserQb = this.userRepository
      .createQueryBuilder('u')
      .select('COUNT(DISTINCT b.userId)', 'activeUsers')
      .leftJoin('bookings', 'b', 'b.userId = u.id')
      .where('b.startTime >= :startDate', { startDate })
      .andWhere('b.startTime <= :endDate', { endDate });

    const activeUserResult = await activeUserQb.getRawOne();

    const totalBookings = Number(bookingResult?.totalbookings ?? 0);
    const confirmedBookings = Number(bookingResult?.confirmedbookings ?? 0);
    const cancelledBookings = Number(bookingResult?.cancelledbookings ?? 0);
    const noShowBookings = Number(bookingResult?.noshowbookings ?? 0);
    const totalBookingMinutes = Number(bookingResult?.totalbookingminutes ?? 0);
    const activeUsers = Number(activeUserResult?.activeusers ?? 0);

    const averageUtilizationRate =
      resourceStats.length === 0
        ? 0
        : Math.round(
            (resourceStats.reduce((sum, r) => sum + r.utilizationRate, 0) /
              resourceStats.length) *
              100
          ) / 100;

    const topResources = [...resourceStats]
      .sort((a, b) => b.utilizationRate - a.utilizationRate)
      .slice(0, 10);

    const topUsers = await this.getUserRanking(query, 10);

    return {
      dateRange: [query.startDate, query.endDate],
      totalResources,
      activeResources,
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      noShowBookings,
      totalBookingMinutes,
      averageUtilizationRate,
      totalUsers,
      activeUsers,
      topResources,
      topUsers,
    };
  }

  async getGroupComparison(
    query: StatisticsQueryDto
  ): Promise<
    Array<{
      groupId: string;
      groupName: string;
      totalBookings: number;
      averageUtilizationRate: number;
    }>
  > {
    const startDate = dayjs(query.startDate).startOf('day').toDate();
    const endDate = dayjs(query.endDate).endOf('day').toDate();

    const groups = query.groupId
      ? await this.resourceGroupRepository.find({
          where: { id: query.groupId },
        })
      : await this.resourceGroupRepository.find();

    if (groups.length === 0) {
      return [];
    }

    const result = [];

    for (const group of groups) {
      const groupResources = await this.resourceRepository.find({
        where: { groupId: group.id },
      });

      if (groupResources.length === 0) {
        result.push({
          groupId: group.id,
          groupName: group.name,
          totalBookings: 0,
          averageUtilizationRate: 0,
        });
        continue;
      }

      const resourceIds = groupResources.map((r) => r.id);

      const bookingCountResult = await this.bookingRepository
        .createQueryBuilder('b')
        .select('COUNT(b.id)', 'totalBookings')
        .where('b.resourceId IN (:...resourceIds)', { resourceIds })
        .andWhere('b.status != :cancelledStatus', {
          cancelledStatus: BookingStatus.CANCELLED,
        })
        .andWhere('b.startTime >= :startDate', { startDate })
        .andWhere('b.startTime <= :endDate', { endDate })
        .getRawOne();

      const totalBookings = Number(bookingCountResult?.totalbookings ?? 0);

      const utilizationStats = await Promise.all(
        groupResources.map(async (resource) => {
          const totalMinutes = this.calculateResourceAvailableMinutes(
            resource,
            startDate,
            endDate
          );
          const usedResult = await this.bookingRepository
            .createQueryBuilder('b')
            .select('COALESCE(SUM(b.durationMinutes), 0)', 'usedMinutes')
            .where('b.resourceId = :resourceId', { resourceId: resource.id })
            .andWhere('b.status != :cancelledStatus', {
              cancelledStatus: BookingStatus.CANCELLED,
            })
            .andWhere('b.startTime >= :startDate', { startDate })
            .andWhere('b.startTime <= :endDate', { endDate })
            .getRawOne();
          const usedMinutes = Number(usedResult?.usedminutes ?? 0);
          return totalMinutes === 0
            ? 0
            : (usedMinutes / totalMinutes) * 100;
        })
      );

      const averageUtilizationRate =
        utilizationStats.length === 0
          ? 0
          : Math.round(
              (utilizationStats.reduce((sum, r) => sum + r, 0) /
                utilizationStats.length) *
                100
            ) / 100;

      result.push({
        groupId: group.id,
        groupName: group.name,
        totalBookings,
        averageUtilizationRate,
      });
    }

    result.sort((a, b) => b.averageUtilizationRate - a.averageUtilizationRate);

    return result;
  }
}

export const statisticsService = new StatisticsService();
