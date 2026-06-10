import { Request, Response } from 'express';
import { authService } from '../service/AuthService';
import { userService } from '../service/UserService';
import { success } from '../utils/response';
import { RegisterDto, LoginDto } from '../types/dto';

export class AuthController {
  async register(req: Request, res: Response): Promise<void> {
    const dto = req.body as RegisterDto;
    const { user, token } = await authService.register(dto);
    delete (user as any).passwordHash;
    res.json(
      success(
        { user, token },
        '注册成功'
      )
    );
  }

  async login(req: Request, res: Response): Promise<void> {
    const dto = req.body as LoginDto;
    const { user, token } = await authService.login(dto);
    delete (user as any).passwordHash;
    res.json(
      success(
        { user, token },
        '登录成功'
      )
    );
  }

  async getProfile(req: Request, res: Response): Promise<void> {
    const userId = req.user!.userId;
    const user = await userService.getProfile(userId);
    delete (user as any).passwordHash;
    res.json(success(user, '获取成功'));
  }
}

export const authController = new AuthController();
