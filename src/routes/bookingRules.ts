import { Router, Request, Response, NextFunction } from 'express';
import { bookingRuleController } from '../controller/BookingRuleController';
import { authenticate, requireAdmin } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.post('/', authenticate, requireAdmin, wrapAsync(bookingRuleController.create.bind(bookingRuleController)));
router.put('/:id', authenticate, requireAdmin, wrapAsync(bookingRuleController.update.bind(bookingRuleController)));
router.delete('/:id', authenticate, requireAdmin, wrapAsync(bookingRuleController.delete.bind(bookingRuleController)));
router.get('/:id', wrapAsync(bookingRuleController.getDetail.bind(bookingRuleController)));
router.get('/', wrapAsync(bookingRuleController.list.bind(bookingRuleController)));
router.get('/resource/:resourceId', wrapAsync(bookingRuleController.getByResource.bind(bookingRuleController)));
router.post('/check', authenticate, wrapAsync(bookingRuleController.checkRules.bind(bookingRuleController)));

export default router;
