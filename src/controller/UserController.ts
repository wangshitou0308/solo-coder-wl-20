import { Request, Response } from 'express';
import { userService } from '../service/UserService';
import { success, paginated } from '../utils/response';
import { UpdateUserDto, ChangePasswordDto, QueryUserDto } from '../types/dto';

export class UserController {
  async getProfile(req: Request, res: Response): Promise<void> {
    const userId = req.user!.userId;
    const user = await userService.getProfile(userId);
    delete (user as any).passwordHash;
    res.json(success(user, '获取成功'));
  }

  async updateProfile(req: Request, res: Response): Promise<void> {
    const userId = req.user!.userId;
    const dto = req.body as UpdateUserDto;
    const user = await userService.updateProfile(userId, dto);
    delete (user as any).passwordHash;
    res.json(success(user, '更新成功'));
  }

  async changePassword(req: Request, res: Response): Promise<void> {
    const userId = req.user!.userId;
    const dto = req.body as ChangePasswordDto;
    await userService.changePassword(userId, dto);
    res.json(success(null, '密码修改成功'));
  }

  async listUsers(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as QueryUserDto;
    const queryDto: QueryUserDto = {
      page: query.page ? Number(query.page) : undefined,
      pageSize: query.pageSize ? Number(query.pageSize) : undefined,
      keyword: query.keyword,
      role: query.role,
    };
    const result = await userService.list(queryDto);
    result.items.forEach((user) => delete (user as any).passwordHash);
    res.json(
      paginated(result.items, result.total, result.page, result.pageSize)
    );
  }

  async setRole(req: Request, res: Response): Promise<void> {
    const { userId } = req.params;
    const { role } = req.body as { role: 'user' | 'admin' };
    const user = await userService.setUserRole(userId, role);
    delete (user as any).passwordHash;
    res.json(success(user, '角色设置成功'));
  }

  async toggleActive(req: Request, res: Response): Promise<void> {
    const { userId } = req.params;
    const user = await userService.toggleUserActive(userId);
    delete (user as any).passwordHash;
    res.json(success(user, user.isActive ? '用户已启用' : '用户已禁用'));
  }

  async adjustCredit(req: Request, res: Response): Promise<void> {
    const { userId } = req.params;
    const { amount, reason } = req.body as { amount: number; reason: string };
    const operatorId = req.user!.userId;
    const user = await userService.adjustCredit(userId, amount, reason, operatorId);
    delete (user as any).passwordHash;
    res.json(success(user, '信用分调整成功'));
  }
}

export const userController = new UserController();
