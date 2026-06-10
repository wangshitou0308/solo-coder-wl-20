import { Router, Request, Response, NextFunction } from 'express';
import { resourceController } from '../controller/ResourceController';
import { authenticate, requireAdmin } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.post('/', authenticate, requireAdmin, wrapAsync(resourceController.create.bind(resourceController)));
router.put('/:id', authenticate, requireAdmin, wrapAsync(resourceController.update.bind(resourceController)));
router.delete('/:id', authenticate, requireAdmin, wrapAsync(resourceController.delete.bind(resourceController)));
router.get('/:id', wrapAsync(resourceController.getDetail.bind(resourceController)));
router.get('/', wrapAsync(resourceController.list.bind(resourceController)));
router.put('/:id/status', authenticate, requireAdmin, wrapAsync(resourceController.setStatus.bind(resourceController)));

export default router;
