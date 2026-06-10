import { Router, Request, Response, NextFunction } from 'express';
import { authController } from '../controller/AuthController';
import { authenticate } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

router.post('/register', wrapAsync(authController.register.bind(authController)));
router.post('/login', wrapAsync(authController.login.bind(authController)));
router.get('/profile', authenticate, wrapAsync(authController.getProfile.bind(authController)));

export default router;
