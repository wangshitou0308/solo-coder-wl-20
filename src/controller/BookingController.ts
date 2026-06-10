import { Request, Response } from 'express';
import { bookingService } from '../service/BookingService';
import { success, paginated } from '../utils/response';
import {
  CreateBookingDto,
  ValidateBookingDto,
  CancelBookingDto,
  ApproveBookingDto,
  QueryMyBookingDto,
  QueryAllBookingDto,
} from '../types/dto';
import { plainToInstance } from 'class-transformer';
import { JwtPayload } from '../types';
import { UserRole } from '../entity/User';
import dayjs from 'dayjs';
import { formatDateTime } from '../utils/date';
import { AuthorizationError } from '../utils/errors';

class BookingController {
  private isAdmin(req: Request): boolean {
    return (req.user as JwtPayload).role === UserRole.ADMIN;
  }

  private ensureAdmin(req: Request): void {
    if (!this.isAdmin(req)) {
      throw new AuthorizationError('需要管理员权限');
    }
  }

  async validate(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(ValidateBookingDto, req.body);
    const userId = (req.user as JwtPayload).userId;

    const startTime = dayjs(dto.startTime).toDate();
    const endTime = dayjs(dto.endTime).toDate();

    const result = await bookingService.validate(dto.resourceId, userId, startTime, endTime, {
      isRecurring: dto.isRecurring,
    });

    const conflictsInfo = result.conflicts.map((c) => ({
      time: `${formatDateTime(c.startTime)} - ${formatDateTime(c.endTime)}`,
      reason: c.bookingNo ? `预约单号 ${c.bookingNo}` : '已有预约占用',
    }));

    res.json(
      success(
        {
          valid: result.valid,
          errors: result.errors,
          conflicts: conflictsInfo,
        },
        result.valid ? '预约校验通过' : '预约校验未通过'
      )
    );
  }

  async create(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(CreateBookingDto, req.body);
    const userId = (req.user as JwtPayload).userId;

    const result = await bookingService.create(userId, dto);
    res.json(success(result, '创建预约成功'));
  }

  async getMyBookings(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(QueryMyBookingDto, req.query as Record<string, any>, {
      enableImplicitConversion: true,
    });
    const userId = (req.user as JwtPayload).userId;

    const result = await bookingService.getMyBookings(userId, dto);
    res.json(paginated(result.items, result.total, result.page, result.pageSize));
  }

  async getAllBookings(req: Request, res: Response): Promise<void> {
    this.ensureAdmin(req);
    const dto = plainToInstance(QueryAllBookingDto, req.query as Record<string, any>, {
      enableImplicitConversion: true,
    });

    const result = await bookingService.getAllBookings(dto);
    res.json(paginated(result.items, result.total, result.page, result.pageSize));
  }

  async getDetail(req: Request, res: Response): Promise<void> {
    const { bookingId } = req.params;
    const userId = (req.user as JwtPayload).userId;
    const isAdmin = this.isAdmin(req);

    const result = await bookingService.getDetail(bookingId, userId, isAdmin);
    res.json(success(result, '获取预约详情成功'));
  }

  async cancelBooking(req: Request, res: Response): Promise<void> {
    const { bookingId } = req.params;
    const dto = plainToInstance(CancelBookingDto, req.body as Record<string, any>);
    const userId = (req.user as JwtPayload).userId;
    const isAdmin = false;

    const result = await bookingService.cancelBooking(bookingId, userId, isAdmin, dto.reason);
    res.json(success(result, '取消预约成功'));
  }

  async forceCancel(req: Request, res: Response): Promise<void> {
    this.ensureAdmin(req);
    const { bookingId } = req.params;
    const dto = plainToInstance(CancelBookingDto, req.body as Record<string, any>);
    const adminId = (req.user as JwtPayload).userId;

    if (!dto.reason) {
      throw new Error('管理员强制取消需要填写原因');
    }

    const result = await bookingService.forceCancel(bookingId, adminId, dto.reason);
    res.json(success(result, '强制取消预约成功'));
  }

  async approveBooking(req: Request, res: Response): Promise<void> {
    this.ensureAdmin(req);
    const { bookingId } = req.params;
    const dto = plainToInstance(ApproveBookingDto, req.body as Record<string, any>);
    const adminId = (req.user as JwtPayload).userId;

    const result = await bookingService.approveBooking(
      bookingId,
      adminId,
      dto.approved,
      dto.remark
    );
    res.json(success(result, dto.approved ? '预约审核通过' : '预约审核拒绝'));
  }

  async processNoShow(req: Request, res: Response): Promise<void> {
    this.ensureAdmin(req);

    const count = await bookingService.processNoShow();
    res.json(success({ processed: count }, `处理未到场预约，共${count}条`));
  }

  async sendReminders(req: Request, res: Response): Promise<void> {
    this.ensureAdmin(req);

    const count = await bookingService.sendReminderCallbacks();
    res.json(success({ sent: count }, `发送预约提醒，共${count}条`));
  }
}

export const bookingController = new BookingController();
export default BookingController;
