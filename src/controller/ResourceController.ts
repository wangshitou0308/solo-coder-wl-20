import { Request, Response } from 'express';
import { resourceService } from '../service/ResourceService';
import { success, paginated } from '../utils/response';
import {
  CreateResourceDto,
  UpdateResourceDto,
  QueryResourceDto,
} from '../types/dto';
import { plainToInstance } from 'class-transformer';

class ResourceController {
  async create(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(CreateResourceDto, req.body);
    const result = await resourceService.create(dto);
    res.json(success(result, '创建资源成功'));
  }

  async update(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const dto = plainToInstance(UpdateResourceDto, req.body);
    const result = await resourceService.update(id, dto);
    res.json(success(result, '更新资源成功'));
  }

  async delete(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    await resourceService.delete(id);
    res.json(success(null, '删除资源成功'));
  }

  async getDetail(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const result = await resourceService.getDetail(id);
    res.json(success(result, '获取资源详情成功'));
  }

  async list(req: Request, res: Response): Promise<void> {
    const dto = plainToInstance(QueryResourceDto, req.query);
    const result = await resourceService.list(dto);
    res.json(
      paginated(result.items, result.total, result.page, result.pageSize)
    );
  }

  async setStatus(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const { status } = req.body;
    const result = await resourceService.setStatus(id, status);
    res.json(success(result, '设置资源状态成功'));
  }
}

export const resourceController = new ResourceController();
export default ResourceController;
