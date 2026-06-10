import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { User, UserRole } from '../entity/User';
import { config } from '../config/env';
import { RegisterDto, LoginDto } from '../types/dto';
import {
  ConflictError,
  AuthenticationError,
  AuthorizationError,
} from '../utils/errors';
import { JwtPayload } from '../types';

export class AuthService {
  private userRepository: Repository<User>;

  constructor() {
    this.userRepository = AppDataSource.getRepository(User);
  }

  private generateToken(user: User): string {
    const payload: JwtPayload = {
      userId: user.id,
      username: user.username,
      role: user.role,
    };
    return jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn as any,
    });
  }

  async register(dto: RegisterDto): Promise<{ user: User; token: string }> {
    const existingUsername = await this.userRepository.findOne({
      where: { username: dto.username },
    });
    if (existingUsername) {
      throw new ConflictError('用户名已存在');
    }

    const existingEmail = await this.userRepository.findOne({
      where: { email: dto.email },
    });
    if (existingEmail) {
      throw new ConflictError('邮箱已被注册');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = this.userRepository.create({
      username: dto.username,
      email: dto.email,
      passwordHash,
      realName: dto.realName || null,
      phone: dto.phone || null,
      role: UserRole.USER,
      creditScore: config.credit.defaultScore,
    });

    const savedUser = await this.userRepository.save(user);
    const token = this.generateToken(savedUser);

    return { user: savedUser, token };
  }

  async login(dto: LoginDto): Promise<{ user: User; token: string }> {
    const user = await this.userRepository.findOne({
      where: { username: dto.username },
    });

    if (!user) {
      throw new AuthenticationError('用户名或密码错误');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash
    );
    if (!isPasswordValid) {
      throw new AuthenticationError('用户名或密码错误');
    }

    if (!user.isActive) {
      throw new AuthorizationError('账号已被禁用');
    }

    const token = this.generateToken(user);
    return { user, token };
  }

  async initAdmin(): Promise<User> {
    const existingAdmin = await this.userRepository.findOne({
      where: { username: 'admin' },
    });

    if (existingAdmin) {
      return existingAdmin;
    }

    const passwordHash = await bcrypt.hash('admin123', 10);

    const admin = this.userRepository.create({
      username: 'admin',
      email: 'admin@localhost.com',
      passwordHash,
      realName: '管理员',
      role: UserRole.ADMIN,
      creditScore: config.credit.defaultScore,
    });

    return await this.userRepository.save(admin);
  }
}

export const authService = new AuthService();
