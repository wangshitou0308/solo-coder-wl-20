import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';

dayjs.locale('zh-cn');

export function formatDate(date: Date | string, format: string = 'YYYY-MM-DD'): string {
  return dayjs(date).format(format);
}

export function formatDateTime(date: Date | string): string {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
}

export function formatTime(date: Date | string): string {
  return dayjs(date).format('HH:mm');
}

export function parseDateTime(str: string): Date {
  return dayjs(str).toDate();
}

export function addMinutes(date: Date, minutes: number): Date {
  return dayjs(date).add(minutes, 'minute').toDate();
}

export function addDays(date: Date, days: number): Date {
  return dayjs(date).add(days, 'day').toDate();
}

export function diffMinutes(start: Date, end: Date): number {
  return dayjs(end).diff(dayjs(start), 'minute');
}

export function diffDays(start: Date, end: Date): number {
  return dayjs(end).diff(dayjs(start), 'day');
}

export function startOfDay(date: Date): Date {
  return dayjs(date).startOf('day').toDate();
}

export function endOfDay(date: Date): Date {
  return dayjs(date).endOf('day').toDate();
}

export function isSameDay(date1: Date, date2: Date): boolean {
  return dayjs(date1).isSame(dayjs(date2), 'day');
}

export function getWeekDay(date: Date): number {
  const day = dayjs(date).day();
  return day === 0 ? 7 : day;
}

export function generateTimeSlots(
  date: Date,
  startTime: string,
  endTime: string,
  granularityMinutes: number
): Array<{ start: Date; end: Date }> {
  const slots: Array<{ start: Date; end: Date }> = [];
  const [startHour, startMin] = startTime.split(':').map(Number);
  const [endHour, endMin] = endTime.split(':').map(Number);

  let current = dayjs(date).hour(startHour).minute(startMin).second(0).millisecond(0);
  const end = dayjs(date).hour(endHour).minute(endMin).second(0).millisecond(0);

  while (current.add(granularityMinutes, 'minute').isBefore(end) || current.add(granularityMinutes, 'minute').isSame(end)) {
    const slotEnd = current.add(granularityMinutes, 'minute');
    slots.push({
      start: current.toDate(),
      end: slotEnd.toDate(),
    });
    current = slotEnd;
  }

  return slots;
}

export function isTimeOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  const aS = dayjs(aStart);
  const aE = dayjs(aEnd);
  const bS = dayjs(bStart);
  const bE = dayjs(bEnd);

  return aS.isBefore(bE) && bS.isBefore(aE);
}

export function getDatesInRange(startDate: Date, endDate: Date): Date[] {
  const dates: Date[] = [];
  let current = dayjs(startDate).startOf('day');
  const end = dayjs(endDate).startOf('day');

  while (current.isBefore(end) || current.isSame(end)) {
    dates.push(current.toDate());
    current = current.add(1, 'day');
  }

  return dates;
}
