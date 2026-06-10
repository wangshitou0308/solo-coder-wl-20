import { Router, Request, Response, NextFunction } from 'express';
import { resourceGroupController } from '../controller/ResourceGroupController';
import { authenticate, requireAdmin } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.post('/', authenticate, requireAdmin, wrapAsync(resourceGroupController.create.bind(resourceGroupController)));
router.put('/:id', authenticate, requireAdmin, wrapAsync(resourceGroupController.update.bind(resourceGroupController)));
router.delete('/:id', authenticate, requireAdmin, wrapAsync(resourceGroupController.delete.bind(resourceGroupController)));
router.get('/tree', wrapAsync(resourceGroupController.getTree.bind(resourceGroupController)));
router.get('/:id', wrapAsync(resourceGroupController.getDetail.bind(resourceGroupController)));
router.get('/', wrapAsync(resourceGroupController.list.bind(resourceGroupController)));
router.put('/:id/active', authenticate, requireAdmin, wrapAsync(resourceGroupController.toggleActive.bind(resourceGroupController)));

export default router;
