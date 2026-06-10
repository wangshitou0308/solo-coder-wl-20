import { Router, Request, Response, NextFunction } from 'express';
import { creditController } from '../controller/CreditController';
import { authenticate, requireAdmin } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.get('/my', authenticate, wrapAsync(creditController.getMyCredit.bind(creditController)));
router.get('/my/records', authenticate, wrapAsync(creditController.getMyRecords.bind(creditController)));
router.get('/records', authenticate, requireAdmin, wrapAsync(creditController.getAllRecords.bind(creditController)));
router.post('/adjust', authenticate, requireAdmin, wrapAsync(creditController.adjustCredit.bind(creditController)));
router.post('/restore', authenticate, requireAdmin, wrapAsync(creditController.restoreCredit.bind(creditController)));

export default router;
