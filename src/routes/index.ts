import { Router } from 'express';
import exportsRouter from './exports';
import benchmarkRouter from './benchmark';
import healthRouter from './health';

const router = Router();

// Mount routes
router.use('/exports', exportsRouter);
router.use('/exports/benchmark', benchmarkRouter);
router.use('/health', healthRouter);

export default router;
