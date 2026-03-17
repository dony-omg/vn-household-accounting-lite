import { Router } from 'express';
import {
  listNotifications,
  updateNotification,
  markAllRead,
  getTaxCalendar,
  getPreferences,
  updatePreferences,
  registerPushSubscription,
  triggerAlerts,
} from '../controllers/notifications.controller';

const router = Router();

router.get('/', listNotifications);
router.post('/mark-all-read', markAllRead);
router.get('/tax-calendar', getTaxCalendar);
router.get('/preferences', getPreferences);
router.patch('/preferences', updatePreferences);
router.post('/subscriptions', registerPushSubscription);
router.post('/trigger', triggerAlerts);
router.patch('/:id', updateNotification);

export default router;
