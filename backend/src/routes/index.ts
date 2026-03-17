import { Router } from 'express';
import healthRouter from './health';
import businessesRouter from './businesses';

const router = Router();

router.use('/health', healthRouter);
router.use('/businesses', businessesRouter);

export default router;
