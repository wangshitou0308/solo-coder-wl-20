import { ApiResponse, PaginationResult } from '../types';

export function success<T>(data: T, message: string = 'success'): ApiResponse<T> {
  return {
    code: 0,
    message,
    data,
    timestamp: Date.now(),
  };
}

export function error(message: string, code: number = 1): ApiResponse<null> {
  return {
    code,
    message,
    data: null,
    timestamp: Date.now(),
  };
}

export function paginated<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): ApiResponse<PaginationResult<T>> {
  const totalPages = Math.ceil(total / pageSize) || 0;
  return {
    code: 0,
    message: 'success',
    data: {
      items,
      total,
      page,
      pageSize,
      totalPages,
    },
    timestamp: Date.now(),
  };
}
