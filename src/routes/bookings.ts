import { Router, Request, Response, NextFunction } from 'express';
import { bookingController } from '../controller/BookingController';
import { authenticate, requireAdmin } from '../middleware/auth';

const wrapAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const mapBookingId = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.params.id) {
    req.params.bookingId = req.params.id;
  }
  next();
};

const router = Router();

router.post('/validate', authenticate, wrapAsync(bookingController.validate.bind(bookingController)));
router.post('/', authenticate, wrapAsync(bookingController.create.bind(bookingController)));
router.get('/mine', authenticate, wrapAsync(bookingController.getMyBookings.bind(bookingController)));
router.get('/all', authenticate, requireAdmin, wrapAsync(bookingController.getAllBookings.bind(bookingController)));
router.get('/:id', authenticate, mapBookingId, wrapAsync(bookingController.getDetail.bind(bookingController)));
router.post('/:id/cancel', authenticate, mapBookingId, wrapAsync(bookingController.cancelBooking.bind(bookingController)));
router.post('/:id/force-cancel', authenticate, requireAdmin, mapBookingId, wrapAsync(bookingController.forceCancel.bind(bookingController)));
router.post('/:id/approve', authenticate, requireAdmin, mapBookingId, wrapAsync(bookingController.approveBooking.bind(bookingController)));
router.post('/process-no-show', authenticate, requireAdmin, wrapAsync(bookingController.processNoShow.bind(bookingController)));
router.post('/send-reminders', authenticate, requireAdmin, wrapAsync(bookingController.sendReminders.bind(bookingController)));

export default router;
