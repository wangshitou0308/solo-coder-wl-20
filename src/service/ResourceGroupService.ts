import { Repository, Like, Brackets } from 'typeorm';
import { AppDataSource } from '../config/data-source';
import { ResourceGroup } from '../entity/ResourceGroup';
import { Resource } from '../entity/Resource';
import {
  CreateResourceGroupDto,
  UpdateResourceGroupDto,
  QueryGroupDto,
} from '../types/dto';
import { PaginationResult } from '../types';
import { NotFoundError, BusinessError } from '../utils/errors';

class ResourceGroupService {
  private resourceGroupRepository: Repository<ResourceGroup>;
  private resourceRepository: Repository<Resource>;

  constructor() {
    this.resourceGroupRepository = AppDataSource.getRepository(ResourceGroup);
    this.resourceRepository = AppDataSource.getRepository(Resource);
  }

  async create(dto: CreateResourceGroupDto): Promise<ResourceGroup> {
    const group = this.resourceGroupRepository.create({
      name: dto.name,
      description: dto.description ?? null,
      parentId: dto.parentId ?? null,
      sortOrder: dto.sortOrder ?? 0,
    });
    return await this.resourceGroupRepository.save(group);
  }

  async update(id: string, dto: UpdateResourceGroupDto): Promise<ResourceGroup> {
    const group = await this.resourceGroupRepository.findOne({ where: { id } });
    if (!group) {
      throw new NotFoundError('资源分组不存在');
    }

    if (dto.name !== undefined) group.name = dto.name;
    if (dto.description !== undefined) group.description = dto.description ?? null;
    if (dto.parentId !== undefined) group.parentId = dto.parentId ?? null;
    if (dto.sortOrder !== undefined) group.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) group.isActive = dto.isActive;

    return await this.resourceGroupRepository.save(group);
  }

  async delete(id: string): Promise<void> {
    const group = await this.resourceGroupRepository.findOne({ where: { id } });
    if (!group) {
      throw new NotFoundError('资源分组不存在');
    }

    const resourceCount = await this.resourceRepository.count({ where: { groupId: id } });
    if (resourceCount > 0) {
      throw new BusinessError('该分组下存在资源，无法删除');
    }

    const childGroupCount = await this.resourceGroupRepository.count({ where: { parentId: id } });
    if (childGroupCount > 0) {
      throw new BusinessError('该分组下存在子分组，无法删除');
    }

    await this.resourceGroupRepository.remove(group);
  }

  async getById(id: string): Promise<ResourceGroup> {
    const group = await this.resourceGroupRepository.findOne({ where: { id } });
    if (!group) {
      throw new NotFoundError('资源分组不存在');
    }
    return group;
  }

  async getTree(): Promise<any[]> {
    const allGroups = await this.resourceGroupRepository.find({
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
    return this.buildTree(allGroups, null);
  }

  private buildTree(groups: ResourceGroup[], parentId: string | null): any[] {
    const result: any[] = [];
    for (const group of groups) {
      if (group.parentId === parentId) {
        const node: any = { ...group };
        const children = this.buildTree(groups, group.id);
        if (children.length > 0) {
          node.children = children;
        }
        result.push(node);
      }
    }
    return result;
  }

  async list(query: QueryGroupDto): Promise<PaginationResult<ResourceGroup>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;

    const qb = this.resourceGroupRepository.createQueryBuilder('rg');

    if (query.parentId !== undefined) {
      qb.andWhere('rg.parentId = :parentId', { parentId: query.parentId });
    }

    if (query.keyword) {
      qb.andWhere('rg.name LIKE :keyword', { keyword: `%${query.keyword}%` });
    }

    qb.orderBy('rg.sortOrder', 'ASC')
      .addOrderBy('rg.createdAt', 'DESC')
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

  async toggleActive(id: string): Promise<ResourceGroup> {
    const group = await this.resourceGroupRepository.findOne({ where: { id } });
    if (!group) {
      throw new NotFoundError('资源分组不存在');
    }
    group.isActive = !group.isActive;
    return await this.resourceGroupRepository.save(group);
  }
}

export const resourceGroupService = new ResourceGroupService();
export default ResourceGroupService;
