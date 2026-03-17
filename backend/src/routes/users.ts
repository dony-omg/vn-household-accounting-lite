import { Router } from 'express';
import {
  login,
  listUsers,
  createUser,
  getUser,
  deactivateUser,
  changePassword,
} from '../controllers/user.controller';
import { listActivityLogs } from '../controllers/activityLog.controller';
import { authenticate, requireOwner, requireSameBusiness } from '../middleware/authenticate';

const router = Router({ mergeParams: true });

// Public: login (no auth required)
router.post('/login', login);

// All routes below require authentication + same-business scope
router.use(authenticate, requireSameBusiness);

// Activity log — OWNER only (US-6.4)
router.get('/activity-log', requireOwner, listActivityLogs);

// Change own password — any authenticated user (US-6.5)
router.post('/me/change-password', changePassword);

// User management — OWNER only (US-6.1, US-6.3)
router.get('/', requireOwner, listUsers);
router.post('/', requireOwner, createUser);
router.get('/:userId', requireOwner, getUser);
router.patch('/:userId', requireOwner, deactivateUser);

export default router;
