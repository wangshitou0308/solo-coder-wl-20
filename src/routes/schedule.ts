import { Router, Request, Response, NextFunction } from 'express';
import { scheduleController } from '../controller/ScheduleController';
import { authenticate } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.get('/availability', authenticate, wrapAsync(scheduleController.getAvailability.bind(scheduleController)));
router.get('/free-slots', authenticate, wrapAsync(scheduleController.getFreeSlots.bind(scheduleController)));

export default router;
