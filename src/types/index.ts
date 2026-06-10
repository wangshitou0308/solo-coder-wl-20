export interface JwtPayload {
  userId: string;
  username: string;
  role: 'user' | 'admin';
  iat?: number;
  exp?: number;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
  timestamp: number;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface PaginationResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  status: 'available' | 'occupied' | 'partially_available';
  bookingCount?: number;
}

export interface FreeSlot {
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

export interface BookingCreateDto {
  resourceId: string;
  title: string;
  startTime: string;
  endTime: string;
  attendees?: number;
  isRecurring?: boolean;
  recurringPattern?: any;
}

export interface BookingRuleCheckResult {
  passed: boolean;
  ruleId?: string;
  ruleType?: string;
  ruleName?: string;
  message?: string;
  actualValue?: number | string;
  thresholdValue?: number | string;
}

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface StatisticsQuery {
  startDate: string;
  endDate: string;
  resourceId?: string;
  groupId?: string;
}

export interface ResourceUtilization {
  resourceId: string;
  resourceName: string;
  totalMinutes: number;
  usedMinutes: number;
  utilizationRate: number;
  bookingCount: number;
}

export interface SlotHeatmap {
  date: string;
  timeSlot: string;
  bookingCount: number;
  utilizationRate: number;
}

export interface UserRanking {
  userId: string;
  username: string;
  realName: string;
  bookingCount: number;
  cancelCount: number;
  cancelRate: number;
}
