import { Request, Response } from 'express';
import { resourceGroupService } from '../service/ResourceGroupService';
import { success, paginated } from '../utils/response';
import {
  CreateResourceGroupDto,
  UpdateResourceGroupDto,
  QueryGroupDto,
} from '../types/dto';
import { plainToInstance } from 'class-transformer';

class ResourceGroupController {
  async create(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(CreateResourceGroupDto, req.body);
    const result = await resourceGroupService.create(dto);
    res.json(success(result, '创建分组成功'));
  }

  async update(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const dto = plainToInstance(UpdateResourceGroupDto, req.body);
    const result = await resourceGroupService.update(id, dto);
    res.json(success(result, '更新分组成功'));
  }

  async delete(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    await resourceGroupService.delete(id);
    res.json(success(null, '删除分组成功'));
  }

  async getDetail(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const result = await resourceGroupService.getById(id);
    res.json(success(result, '获取分组详情成功'));
  }

  async list(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(QueryGroupDto, req.query);
    const result = await resourceGroupService.list(dto);
    res.json(
      paginated(result.items, result.total, result.page, result.pageSize)
    );
  }

  async getTree(req: Request, res: Response): Promise<void> {
    const result = await resourceGroupService.getTree();
    res.json(success(result, '获取分组树成功'));
  }

  async toggleActive(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const result = await resourceGroupService.toggleActive(id);
    res.json(success(result, '切换分组状态成功'));
  }
}

export const resourceGroupController = new ResourceGroupController();
export default ResourceGroupController;
