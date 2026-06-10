import { Request, Response } from 'express';
import { creditService } from '../service/CreditService';
import { success, paginated } from '../utils/response';
import { QueryCreditRecordDto } from '../types/dto';

export class CreditController {
  async getMyCredit(req: Request, res: Response): Promise<void> {
    const userId = req.user!.userId;
    const result = await creditService.getCredit(userId);
    res.json(success(result, '获取信用信息成功'));
  }

  async getMyRecords(req: Request, res: Response): Promise<void> {
    const userId = req.user!.userId;
    const query = req.query as unknown as QueryCreditRecordDto;
    const queryDto: QueryCreditRecordDto = {
      page: query.page ? Number(query.page) : undefined,
      pageSize: query.pageSize ? Number(query.pageSize) : undefined,
      changeType: query.changeType,
      startDate: query.startDate,
      endDate: query.endDate,
    };
    const result = await creditService.getRecords(userId, queryDto);
    res.json(
      paginated(result.items, result.total, result.page, result.pageSize)
    );
  }

  async getAllRecords(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as QueryCreditRecordDto;
    const queryDto: QueryCreditRecordDto = {
      page: query.page ? Number(query.page) : undefined,
      pageSize: query.pageSize ? Number(query.pageSize) : undefined,
      userId: query.userId,
      changeType: query.changeType,
      startDate: query.startDate,
      endDate: query.endDate,
    };
    const result = await creditService.getAllRecords(queryDto);
    res.json(
      paginated(result.items, result.total, result.page, result.pageSize)
    );
  }

  async adjustCredit(req: Request, res: Response): Promise<void> {
    const { userId, amount, reason } = req.body as {
      userId: string;
      amount: number;
      reason: string;
    };
    const operatorId = req.user!.userId;
    const balanceAfter = await creditService.adminAdjust(
      userId,
      amount,
      reason,
      operatorId
    );
    res.json(success({ balanceAfter }, '信用分调整成功'));
  }

  async restoreCredit(req: Request, res: Response): Promise<void> {
    const { userId, amount, reason } = req.body as {
      userId: string;
      amount: number;
      reason: string;
    };
    const operatorId = req.user!.userId;
    const balanceAfter = await creditService.restoreCredit(
      userId,
      amount,
      reason,
      operatorId
    );
    res.json(success({ balanceAfter }, '信用分恢复成功'));
  }
}

export const creditController = new CreditController();
