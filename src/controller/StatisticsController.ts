import { Request, Response } from 'express';
import { statisticsService } from '../service/StatisticsService';
import { success } from '../utils/response';
import { StatisticsQueryDto } from '../types/dto';

export class StatisticsController {
  async getOverview(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as StatisticsQueryDto;
    const queryDto: StatisticsQueryDto = {
      startDate: query.startDate,
      endDate: query.endDate,
      resourceId: query.resourceId,
      groupId: query.groupId,
    };
    const result = await statisticsService.getOverview(queryDto);
    res.json(success(result, '获取统计总览成功'));
  }

  async getResourceUtilization(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as StatisticsQueryDto;
    const queryDto: StatisticsQueryDto = {
      startDate: query.startDate,
      endDate: query.endDate,
      resourceId: query.resourceId,
      groupId: query.groupId,
    };
    const result = await statisticsService.getResourceUtilization(queryDto);
    res.json(success(result, '获取资源利用率成功'));
  }

  async getSlotHeatmap(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as StatisticsQueryDto;
    const queryDto: StatisticsQueryDto = {
      startDate: query.startDate,
      endDate: query.endDate,
      resourceId: query.resourceId,
      groupId: query.groupId,
    };
    const result = await statisticsService.getSlotHeatmap(queryDto);
    res.json(success(result, '获取时段热力数据成功'));
  }

  async getUserRanking(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as StatisticsQueryDto & { limit?: string };
    const limit = query.limit ? Number(query.limit) : 20;
    const queryDto: StatisticsQueryDto = {
      startDate: query.startDate,
      endDate: query.endDate,
      resourceId: query.resourceId,
      groupId: query.groupId,
    };
    const result = await statisticsService.getUserRanking(queryDto, limit);
    res.json(success(result, '获取用户预约排行成功'));
  }

  async getGroupComparison(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as StatisticsQueryDto;
    const queryDto: StatisticsQueryDto = {
      startDate: query.startDate,
      endDate: query.endDate,
      resourceId: query.resourceId,
      groupId: query.groupId,
    };
    const result = await statisticsService.getGroupComparison(queryDto);
    res.json(success(result, '获取分组对比统计成功'));
  }
}

export const statisticsController = new StatisticsController();
