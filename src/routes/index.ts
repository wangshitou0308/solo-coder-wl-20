import { Router, Request, Response } from 'express';
import authRoutes from './auth';
import userRoutes from './users';
import resourceGroupRoutes from './resourceGroups';
import resourceRoutes from './resources';
import bookingRuleRoutes from './bookingRules';
import scheduleRoutes from './schedule';
import bookingRoutes from './bookings';
import creditRoutes from './credits';
import statisticsRoutes from './statistics';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    uptime: process.uptime(),
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/resource-groups', resourceGroupRoutes);
router.use('/resources', resourceRoutes);
router.use('/booking-rules', bookingRuleRoutes);
router.use('/schedule', scheduleRoutes);
router.use('/bookings', bookingRoutes);
router.use('/credits', creditRoutes);
router.use('/statistics', statisticsRoutes);

export default router;
