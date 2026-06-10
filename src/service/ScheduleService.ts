import { Repository, Between } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { Booking, BookingStatus } from '../entity/Booking';
import { Resource, ResourceMode } from '../entity/Resource';
import { TimeSlot, FreeSlot } from '../types';
import { NotFoundError } from '../utils/errors';
import dayjs from 'dayjs';
import {
  formatDate,
  formatTime,
  generateTimeSlots,
  isTimeOverlap,
  getDatesInRange,
  getWeekDay,
  diffMinutes,
} from '../utils/date';

class ScheduleService {
  private bookingRepository: Repository<Booking>;
  private resourceRepository: Repository<Resource>;

  constructor() {
    this.bookingRepository = AppDataSource.getRepository(Booking);
    this.resourceRepository = AppDataSource.getRepository(Resource);
  }

  async getOccupiedBookings(
    resourceId: string,
    startDate: string,
    endDate: string
  ): Promise<Booking[]> {
    const start = dayjs(startDate).startOf('day').toDate();
    const end = dayjs(endDate).endOf('day').toDate();

    return await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.resourceId = :resourceId', { resourceId })
      .andWhere('b.status != :cancelledStatus', { cancelledStatus: BookingStatus.CANCELLED })
      .andWhere('b.startTime < :end AND b.endTime > :start', { start, end })
      .orderBy('b.startTime', 'ASC')
      .getMany();
  }

  async getAvailabilityMatrix(
    resourceId: string,
    startDateStr: string,
    endDateStr: string
  ): Promise<any> {
    const resource = await this.resourceRepository.findOne({ where: { id: resourceId } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    const startDate = dayjs(startDateStr).startOf('day').toDate();
    const endDate = dayjs(endDateStr).endOf('day').toDate();
    const dates = getDatesInRange(startDate, endDate);

    const weeklyAvailableDays = resource.weeklyAvailableDays
      .split(',')
      .map(Number);

    const allBookings = await this.getOccupiedBookings(resourceId, startDateStr, endDateStr);

    const dailyAvailability: Array<{
      date: string;
      weekDay: number;
      isAvailableDay: boolean;
      totalSlots: number;
      occupiedSlots: number;
      timeSlots: TimeSlot[];
    }> = [];

    const freeBlocks: Array<{
      date: string;
      startTime: string;
      endTime: string;
      durationMinutes: number;
    }> = [];

    for (const date of dates) {
      const dateStr = formatDate(date);
      const weekDay = getWeekDay(date);
      const isAvailableDay = weeklyAvailableDays.includes(weekDay);

      if (!isAvailableDay) {
        dailyAvailability.push({
          date: dateStr,
          weekDay,
          isAvailableDay: false,
          totalSlots: 0,
          occupiedSlots: 0,
          timeSlots: [],
        });
        continue;
      }

      const daySlots = generateTimeSlots(
        date,
        resource.dailyStartTime,
        resource.dailyEndTime,
        resource.bookingGranularityMinutes
      );

      const dayBookings = allBookings.filter((b) =>
        isTimeOverlap(b.startTime, b.endTime, dayjs(date).startOf('day').toDate(), dayjs(date).endOf('day').toDate())
      );

      const timeSlots: TimeSlot[] = [];
      let occupiedSlotsCount = 0;

      for (const slot of daySlots) {
        const overlappingBookings = dayBookings.filter((b) =>
          isTimeOverlap(b.startTime, b.endTime, slot.start, slot.end)
        );

        let status: TimeSlot['status'] = 'available';
        let bookingCount = overlappingBookings.length;

        if (resource.mode === ResourceMode.EXCLUSIVE) {
          if (overlappingBookings.length > 0) {
            status = 'occupied';
            occupiedSlotsCount++;
          }
        } else {
          if (bookingCount >= resource.capacity) {
            status = 'occupied';
            occupiedSlotsCount++;
          } else if (bookingCount > 0) {
            status = 'partially_available';
          }
        }

        timeSlots.push({
          startTime: formatTime(slot.start),
          endTime: formatTime(slot.end),
          status,
          bookingCount: resource.mode === ResourceMode.SHARED ? bookingCount : undefined,
        });
      }

      dailyAvailability.push({
        date: dateStr,
        weekDay,
        isAvailableDay: true,
        totalSlots: daySlots.length,
        occupiedSlots: occupiedSlotsCount,
        timeSlots,
      });

      const dayFreeSlots = this.mergeContiguousSlots(timeSlots);
      for (const fs of dayFreeSlots) {
        freeBlocks.push({
          date: dateStr,
          startTime: fs.startTime,
          endTime: fs.endTime,
          durationMinutes: fs.durationMinutes,
        });
      }
    }

    return {
      resourceId: resource.id,
      resourceName: resource.name,
      dateRange: [formatDate(startDate), formatDate(endDate)],
      granularityMinutes: resource.bookingGranularityMinutes,
      mode: resource.mode,
      capacity: resource.capacity,
      dailyAvailability,
      freeBlocks,
    };
  }

  async getFreeSlots(resourceId: string, dateStr: string): Promise<FreeSlot[]> {
    const resource = await this.resourceRepository.findOne({ where: { id: resourceId } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    const date = dayjs(dateStr).startOf('day').toDate();
    const weekDay = getWeekDay(date);
    const weeklyAvailableDays = resource.weeklyAvailableDays.split(',').map(Number);

    if (!weeklyAvailableDays.includes(weekDay)) {
      return [];
    }

    const daySlots = generateTimeSlots(
      date,
      resource.dailyStartTime,
      resource.dailyEndTime,
      resource.bookingGranularityMinutes
    );

    const dayStart = dayjs(date).startOf('day').toDate();
    const dayEnd = dayjs(date).endOf('day').toDate();

    const dayBookings = await this.bookingRepository
      .createQueryBuilder('b')
      .where('b.resourceId = :resourceId', { resourceId })
      .andWhere('b.status != :cancelledStatus', { cancelledStatus: BookingStatus.CANCELLED })
      .andWhere('b.startTime < :dayEnd AND b.endTime > :dayStart', { dayStart, dayEnd })
      .getMany();

    const timeSlots: TimeSlot[] = [];

    for (const slot of daySlots) {
      const overlappingBookings = dayBookings.filter((b) =>
        isTimeOverlap(b.startTime, b.endTime, slot.start, slot.end)
      );

      let status: TimeSlot['status'] = 'available';
      let bookingCount = overlappingBookings.length;

      if (resource.mode === ResourceMode.EXCLUSIVE) {
        if (overlappingBookings.length > 0) {
          status = 'occupied';
        }
      } else {
        if (bookingCount >= resource.capacity) {
          status = 'occupied';
        } else if (bookingCount > 0) {
          status = 'partially_available';
        }
      }

      timeSlots.push({
        startTime: formatTime(slot.start),
        endTime: formatTime(slot.end),
        status,
        bookingCount: resource.mode === ResourceMode.SHARED ? bookingCount : undefined,
      });
    }

    return this.mergeContiguousSlots(timeSlots);
  }

  mergeContiguousSlots(slots: TimeSlot[]): FreeSlot[] {
    const result: FreeSlot[] = [];
    const availableSlots = slots.filter((s) => s.status === 'available' || s.status === 'partially_available');

    if (availableSlots.length === 0) {
      return result;
    }

    let currentStart = availableSlots[0].startTime;
    let currentEnd = availableSlots[0].endTime;

    for (let i = 1; i < availableSlots.length; i++) {
      const currentSlotEnd = dayjs()
        .hour(parseInt(currentEnd.split(':')[0]))
        .minute(parseInt(currentEnd.split(':')[1]))
        .second(0);
      const nextSlotStart = dayjs()
        .hour(parseInt(availableSlots[i].startTime.split(':')[0]))
        .minute(parseInt(availableSlots[i].startTime.split(':')[1]))
        .second(0);

      if (currentSlotEnd.isSame(nextSlotStart)) {
        currentEnd = availableSlots[i].endTime;
      } else {
        const startMin = parseInt(currentStart.split(':')[0]) * 60 + parseInt(currentStart.split(':')[1]);
        const endMin = parseInt(currentEnd.split(':')[0]) * 60 + parseInt(currentEnd.split(':')[1]);
        result.push({
          startTime: currentStart,
          endTime: currentEnd,
          durationMinutes: endMin - startMin,
        });
        currentStart = availableSlots[i].startTime;
        currentEnd = availableSlots[i].endTime;
      }
    }

    const startMin = parseInt(currentStart.split(':')[0]) * 60 + parseInt(currentStart.split(':')[1]);
    const endMin = parseInt(currentEnd.split(':')[0]) * 60 + parseInt(currentEnd.split(':')[1]);
    result.push({
      startTime: currentStart,
      endTime: currentEnd,
      durationMinutes: endMin - startMin,
    });

    return result;
  }
}

export const scheduleService = new ScheduleService();
export default ScheduleService;
