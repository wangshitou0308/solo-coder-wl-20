import { Request, Response } from 'express';
import { bookingRuleService } from '../service/BookingRuleService';
import { success, paginated } from '../utils/response';
import {
  CreateBookingRuleDto,
  UpdateBookingRuleDto,
  QueryRuleDto,
} from '../types/dto';
import { BookingRuleCheckResult } from '../types';
import { plainToInstance } from 'class-transformer';
import { parseDateTime } from '../utils/date';
import { JwtPayload } from '../types';

class BookingRuleController {
  async create(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(CreateBookingRuleDto, req.body);
    const result = await bookingRuleService.create(dto);
    res.json(success(result, '创建预约规则成功'));
  }

  async update(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const dto = plainToInstance(UpdateBookingRuleDto, req.body);
    const result = await bookingRuleService.update(id, dto);
    res.json(success(result, '更新预约规则成功'));
  }

  async delete(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    await bookingRuleService.delete(id);
    res.json(success(null, '删除预约规则成功'));
  }

  async getDetail(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const result = await bookingRuleService.getById(id);
    res.json(success(result, '获取预约规则详情成功'));
  }

  async list(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(QueryRuleDto, req.query);
    const result = await bookingRuleService.list(dto);
    res.json(
      paginated(result.items, result.total, result.page, result.pageSize)
    );
  }

  async getByResource(req: Request, res: Response): Promise<void> {
    const { resourceId } = req.params;
    const result = await bookingRuleService.getByResourceId(resourceId);
    res.json(success(result, '获取资源预约规则成功'));
  }

  async checkRules(req: Request, res: Response): Promise<void> {
    const { resourceId, startTime, endTime, isRecurring } = req.body;

    const user = (req as any).user as JwtPayload | undefined;
    const userId = user?.userId || (req.body.userId as string) || 'anonymous-preview';

    const startDate = parseDateTime(startTime);
    const endDate = parseDateTime(endTime);

    const failedResults: BookingRuleCheckResult[] = await bookingRuleService.checkRules(
      resourceId,
      userId,
      startDate,
      endDate,
      { isRecurring: !!isRecurring }
    );

    const allPassed = failedResults.length === 0;

    res.json(
      success(
        {
          passed: allPassed,
          failedRules: failedResults,
          totalFailed: failedResults.length,
        },
        allPassed ? '所有规则校验通过' : '存在未通过的预约规则'
      )
    );
  }
}

export const bookingRuleController = new BookingRuleController();
export default BookingRuleController;
