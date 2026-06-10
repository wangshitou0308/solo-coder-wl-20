import { Request, Response } from 'express';
import { scheduleService } from '../service/ScheduleService';
import { success } from '../utils/response';
import { QueryScheduleDto } from '../types/dto';
import { plainToInstance } from 'class-transformer';

class ScheduleController {
  async getAvailability(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(QueryScheduleDto, req.query);
    const result = await scheduleService.getAvailabilityMatrix(
      dto.resourceId,
      dto.startDate,
      dto.endDate
    );
    res.json(success(result, '获取排期可用性矩阵成功'));
  }

  async getFreeSlots(req: Request, res: Response): Promise<void> {
    const { resourceId, date } = req.query as { resourceId: string; date: string };
    const result = await scheduleService.getFreeSlots(resourceId, date);
    res.json(success(result, '获取空闲时段列表成功'));
  }
}

export const scheduleController = new ScheduleController();
export default ScheduleController;
