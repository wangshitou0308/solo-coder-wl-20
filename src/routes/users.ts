import { Router, Request, Response, NextFunction } from 'express';
import { userController } from '../controller/UserController';
import { authenticate, requireAdmin } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.get('/profile', authenticate, wrapAsync(userController.getProfile.bind(userController)));
router.put('/profile', authenticate, wrapAsync(userController.updateProfile.bind(userController)));
router.put('/password', authenticate, wrapAsync(userController.changePassword.bind(userController)));
router.get('/', authenticate, requireAdmin, wrapAsync(userController.listUsers.bind(userController)));
router.put('/:userId/role', authenticate, requireAdmin, wrapAsync(userController.setRole.bind(userController)));
router.put('/:userId/active', authenticate, requireAdmin, wrapAsync(userController.toggleActive.bind(userController)));
router.put('/:userId/credit', authenticate, requireAdmin, wrapAsync(userController.adjustCredit.bind(userController)));

export default router;
