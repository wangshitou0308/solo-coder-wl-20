import { Router, Request, Response, NextFunction } from 'express';
import { statisticsController } from '../controller/StatisticsController';
import { authenticate } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.get('/overview', authenticate, wrapAsync(statisticsController.getOverview.bind(statisticsController)));
router.get('/resource-utilization', authenticate, wrapAsync(statisticsController.getResourceUtilization.bind(statisticsController)));
router.get('/slot-heatmap', authenticate, wrapAsync(statisticsController.getSlotHeatmap.bind(statisticsController)));
router.get('/user-ranking', authenticate, wrapAsync(statisticsController.getUserRanking.bind(statisticsController)));
router.get('/group-comparison', authenticate, wrapAsync(statisticsController.getGroupComparison.bind(statisticsController)));

export default router;
