import * as bcrypt from 'bcryptjs';
import { Repository, FindOptionsWhere, ILike } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { User, UserRole } from '../entity/User';
import { CreditRecord, CreditChangeType } from '../entity/CreditRecord';
import { UpdateUserDto, ChangePasswordDto, QueryUserDto } from '../types/dto';
import { PaginationResult } from '../types';
import {
  NotFoundError,
  ValidationError,
  AuthorizationError,
  ConflictError,
} from '../utils/errors';

export class UserService {
  private userRepository: Repository<User>;
  private creditRecordRepository: Repository<CreditRecord>;

  constructor() {
    this.userRepository = AppDataSource.getRepository(User);
    this.creditRecordRepository = AppDataSource.getRepository(CreditRecord);
  }

  async getById(userId: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundError('用户不存在');
    }
    return user;
  }

  async getProfile(userId: string): Promise<User> {
    return await this.getById(userId);
  }

  async updateProfile(userId: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.getById(userId);

    if (!user.isActive) {
      throw new AuthorizationError('账号已被禁用');
    }

    if (dto.email && dto.email !== user.email) {
      const existingEmail = await this.userRepository.findOne({
        where: { email: dto.email },
      });
      if (existingEmail) {
        throw new ConflictError('邮箱已被使用');
      }
    }

    if (dto.realName !== undefined) {
      user.realName = dto.realName ?? null;
    }
    if (dto.phone !== undefined) {
      user.phone = dto.phone ?? null;
    }
    if (dto.callbackUrl !== undefined) {
      user.callbackUrl = dto.callbackUrl ?? null;
    }
    if (dto.email !== undefined) {
      user.email = dto.email;
    }

    return await this.userRepository.save(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.getById(userId);

    if (!user.isActive) {
      throw new AuthorizationError('账号已被禁用');
    }

    const isOldPasswordValid = await bcrypt.compare(
      dto.oldPassword,
      user.passwordHash
    );
    if (!isOldPasswordValid) {
      throw new ValidationError('旧密码错误');
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.userRepository.save(user);
  }

  async list(query: QueryUserDto): Promise<PaginationResult<User>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const where: FindOptionsWhere<User> = {};

    if (query.keyword) {
      where.username = ILike(`%${query.keyword}%`);
    }
    if (query.role) {
      where.role = query.role as UserRole;
    }

    const [items, total] = await this.userRepository.findAndCount({
      where,
      skip,
      take: pageSize,
      order: { createdAt: 'DESC' },
    });

    const totalPages = Math.ceil(total / pageSize) || 0;

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async setUserRole(userId: string, role: 'user' | 'admin'): Promise<User> {
    const user = await this.getById(userId);

    if (!user.isActive) {
      throw new AuthorizationError('账号已被禁用');
    }

    user.role = role as UserRole;
    return await this.userRepository.save(user);
  }

  async toggleUserActive(userId: string): Promise<User> {
    const user = await this.getById(userId);
    user.isActive = !user.isActive;
    return await this.userRepository.save(user);
  }

  async adjustCredit(
    userId: string,
    amount: number,
    reason: string,
    operatorId: string
  ): Promise<User> {
    const user = await this.getById(userId);

    if (!user.isActive) {
      throw new AuthorizationError('账号已被禁用');
    }

    const oldScore = user.creditScore;
    const newScore = oldScore + amount;
    user.creditScore = newScore;

    const creditRecord = this.creditRecordRepository.create({
      userId: user.id,
      bookingId: null,
      changeType: CreditChangeType.ADMIN_ADJUST,
      changeAmount: amount,
      balanceAfter: newScore,
      reason,
      operatorId,
    });

    await this.creditRecordRepository.save(creditRecord);
    return await this.userRepository.save(user);
  }
}

export const userService = new UserService();
