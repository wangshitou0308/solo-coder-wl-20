import { Repository, In } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { Resource, ResourceStatus, ResourceMode } from '../entity/Resource';
import { ResourceGroup } from '../entity/ResourceGroup';
import {
  CreateResourceDto,
  UpdateResourceDto,
  QueryResourceDto,
} from '../types/dto';
import { PaginationResult } from '../types';
import { NotFoundError, BusinessError, ValidationError } from '../utils/errors';

const TIME_FORMAT_REGEX = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;

class ResourceService {
  private resourceRepository: Repository<Resource>;
  private resourceGroupRepository: Repository<ResourceGroup>;

  constructor() {
    this.resourceRepository = AppDataSource.getRepository(Resource);
    this.resourceGroupRepository = AppDataSource.getRepository(ResourceGroup);
  }

  async create(dto: CreateResourceDto): Promise<Resource> {
    const group = await this.resourceGroupRepository.findOne({
      where: { id: dto.groupId },
    });
    if (!group) {
      throw new NotFoundError('资源分组不存在');
    }

    const existingCode = await this.resourceRepository.findOne({
      where: { code: dto.code },
    });
    if (existingCode) {
      throw new BusinessError('资源编码已存在');
    }

    if (
      dto.minDurationMinutes !== undefined &&
      dto.maxDurationMinutes !== undefined &&
      dto.minDurationMinutes > dto.maxDurationMinutes
    ) {
      throw new ValidationError('最小预约时长不能大于最大预约时长');
    }

    if (dto.dailyStartTime && !TIME_FORMAT_REGEX.test(dto.dailyStartTime)) {
      throw new ValidationError('dailyStartTime 格式应为 HH:mm');
    }
    if (dto.dailyEndTime && !TIME_FORMAT_REGEX.test(dto.dailyEndTime)) {
      throw new ValidationError('dailyEndTime 格式应为 HH:mm');
    }

    const resource = this.resourceRepository.create({
      name: dto.name,
      code: dto.code,
      description: dto.description ?? null,
      groupId: dto.groupId,
      location: dto.location ?? null,
      capacity: dto.capacity ?? 1,
      bookingGranularityMinutes: dto.bookingGranularityMinutes ?? 30,
      maxDurationMinutes: dto.maxDurationMinutes ?? 240,
      minDurationMinutes: dto.minDurationMinutes ?? 30,
      mode: (dto.mode as ResourceMode) ?? ResourceMode.EXCLUSIVE,
      dailyStartTime: dto.dailyStartTime ?? '09:00',
      dailyEndTime: dto.dailyEndTime ?? '18:00',
      maxAdvanceDays: dto.maxAdvanceDays ?? 30,
      minAdvanceMinutes: dto.minAdvanceMinutes ?? 0,
      weeklyAvailableDays: dto.weeklyAvailableDays ?? '1,2,3,4,5,6,7',
      status: (dto.status as ResourceStatus) ?? ResourceStatus.ACTIVE,
      sortOrder: dto.sortOrder ?? 0,
      customFields: dto.customFields ?? null,
    });

    this.validateResourceConfig(resource);

    return await this.resourceRepository.save(resource);
  }

  async update(id: string, dto: UpdateResourceDto): Promise<Resource> {
    const resource = await this.resourceRepository.findOne({ where: { id } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    if (dto.groupId !== undefined) {
      const group = await this.resourceGroupRepository.findOne({
        where: { id: dto.groupId },
      });
      if (!group) {
        throw new NotFoundError('资源分组不存在');
      }
    }

    if (dto.code !== undefined && dto.code !== resource.code) {
      const existingCode = await this.resourceRepository.findOne({
        where: { code: dto.code },
      });
      if (existingCode) {
        throw new BusinessError('资源编码已存在');
      }
    }

    const minDuration = dto.minDurationMinutes ?? resource.minDurationMinutes;
    const maxDuration = dto.maxDurationMinutes ?? resource.maxDurationMinutes;
    if (minDuration > maxDuration) {
      throw new ValidationError('最小预约时长不能大于最大预约时长');
    }

    const dailyStartTime = dto.dailyStartTime ?? resource.dailyStartTime;
    const dailyEndTime = dto.dailyEndTime ?? resource.dailyEndTime;
    if (dailyStartTime && !TIME_FORMAT_REGEX.test(dailyStartTime)) {
      throw new ValidationError('dailyStartTime 格式应为 HH:mm');
    }
    if (dailyEndTime && !TIME_FORMAT_REGEX.test(dailyEndTime)) {
      throw new ValidationError('dailyEndTime 格式应为 HH:mm');
    }

    if (dto.name !== undefined) resource.name = dto.name;
    if (dto.code !== undefined) resource.code = dto.code;
    if (dto.description !== undefined) resource.description = dto.description ?? null;
    if (dto.groupId !== undefined) resource.groupId = dto.groupId;
    if (dto.location !== undefined) resource.location = dto.location ?? null;
    if (dto.capacity !== undefined) resource.capacity = dto.capacity;
    if (dto.bookingGranularityMinutes !== undefined)
      resource.bookingGranularityMinutes = dto.bookingGranularityMinutes;
    if (dto.maxDurationMinutes !== undefined)
      resource.maxDurationMinutes = dto.maxDurationMinutes;
    if (dto.minDurationMinutes !== undefined)
      resource.minDurationMinutes = dto.minDurationMinutes;
    if (dto.mode !== undefined) resource.mode = dto.mode as ResourceMode;
    if (dto.dailyStartTime !== undefined) resource.dailyStartTime = dto.dailyStartTime;
    if (dto.dailyEndTime !== undefined) resource.dailyEndTime = dto.dailyEndTime;
    if (dto.maxAdvanceDays !== undefined) resource.maxAdvanceDays = dto.maxAdvanceDays;
    if (dto.minAdvanceMinutes !== undefined)
      resource.minAdvanceMinutes = dto.minAdvanceMinutes;
    if (dto.weeklyAvailableDays !== undefined)
      resource.weeklyAvailableDays = dto.weeklyAvailableDays;
    if (dto.status !== undefined) resource.status = dto.status as ResourceStatus;
    if (dto.sortOrder !== undefined) resource.sortOrder = dto.sortOrder;
    if (dto.customFields !== undefined) resource.customFields = dto.customFields ?? null;

    this.validateResourceConfig(resource);

    return await this.resourceRepository.save(resource);
  }

  async delete(id: string): Promise<void> {
    const resource = await this.resourceRepository.findOne({ where: { id } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }
    await this.resourceRepository.remove(resource);
  }

  async getById(id: string): Promise<Resource> {
    const resource = await this.resourceRepository.findOne({ where: { id } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }
    return resource;
  }

  async list(query: QueryResourceDto): Promise<PaginationResult<Resource>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const qb = this.resourceRepository.createQueryBuilder('r');

    if (query.groupId !== undefined) {
      qb.andWhere('r.groupId = :groupId', { groupId: query.groupId });
    }

    if (query.keyword) {
      qb.andWhere('(r.name LIKE :keyword OR r.code LIKE :keyword)', {
        keyword: `%${query.keyword}%`,
      });
    }

    if (query.mode !== undefined) {
      qb.andWhere('r.mode = :mode', { mode: query.mode });
    }

    if (query.status !== undefined) {
      qb.andWhere('r.status = :status', { status: query.status });
    }

    qb.orderBy('r.sortOrder', 'ASC')
      .addOrderBy('r.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 0,
    };
  }

  async getDetail(id: string): Promise<Resource & { group?: ResourceGroup }> {
    const resource = await this.resourceRepository.findOne({ where: { id } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }

    const group = await this.resourceGroupRepository.findOne({
      where: { id: resource.groupId },
    });

    return {
      ...resource,
      group: group ?? undefined,
    };
  }

  async setStatus(
    id: string,
    status: 'active' | 'inactive' | 'maintenance'
  ): Promise<Resource> {
    const resource = await this.resourceRepository.findOne({ where: { id } });
    if (!resource) {
      throw new NotFoundError('资源不存在');
    }
    resource.status = status as ResourceStatus;
    return await this.resourceRepository.save(resource);
  }

  async listByGroup(groupId: string, includeChildren?: boolean): Promise<Resource[]> {
    let groupIds: string[] = [groupId];

    if (includeChildren) {
      groupIds = await this.collectAllGroupIds(groupId);
    }

    return await this.resourceRepository.find({
      where: { groupId: In(groupIds) },
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  private async collectAllGroupIds(parentId: string): Promise<string[]> {
    const result: string[] = [parentId];
    const childGroups = await this.resourceGroupRepository.find({
      where: { parentId },
    });
    for (const child of childGroups) {
      const childIds = await this.collectAllGroupIds(child.id);
      result.push(...childIds);
    }
    return result;
  }

  validateResourceConfig(resource: Resource): void {
    const startParts = resource.dailyStartTime.split(':').map(Number);
    const endParts = resource.dailyEndTime.split(':').map(Number);
    const startMinutes = startParts[0] * 60 + startParts[1];
    const endMinutes = endParts[0] * 60 + endParts[1];

    if (startMinutes >= endMinutes) {
      throw new ValidationError('每日开始时间必须早于结束时间');
    }

    const dailyDurationMinutes = endMinutes - startMinutes;
    if (resource.minDurationMinutes > dailyDurationMinutes) {
      throw new ValidationError('最小预约时长不能超过每日可用时长');
    }

    if (resource.minDurationMinutes > resource.maxDurationMinutes) {
      throw new ValidationError('最小预约时长不能大于最大预约时长');
    }

    const validGranularities = [30, 60, 120, 1440];
    if (!validGranularities.includes(resource.bookingGranularityMinutes)) {
      throw new ValidationError('预约粒度必须为 30、60、120 或 1440 分钟');
    }

    if (resource.maxDurationMinutes % resource.bookingGranularityMinutes !== 0) {
      throw new ValidationError('最大预约时长必须是预约粒度的整数倍');
    }

    if (resource.minDurationMinutes % resource.bookingGranularityMinutes !== 0) {
      throw new ValidationError('最小预约时长必须是预约粒度的整数倍');
    }

    const days = resource.weeklyAvailableDays.split(',').map(Number);
    const validDays = [1, 2, 3, 4, 5, 6, 7];
    for (const day of days) {
      if (!validDays.includes(day)) {
        throw new ValidationError('weeklyAvailableDays 包含无效的星期值');
      }
    }

    if (resource.minAdvanceMinutes > resource.maxAdvanceDays * 24 * 60) {
      throw new ValidationError('最小提前预约时间不能超过最大提前预约天数');
    }
  }
}

export const resourceService = new ResourceService();
export default ResourceService;
