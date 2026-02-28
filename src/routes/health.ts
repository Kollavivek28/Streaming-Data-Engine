import { Router, Request, Response } from 'express';
import { checkHealth, getRecordCount } from '../db';

const router = Router();

/**
 * GET /health
 * Health check endpoint
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const dbHealthy = await checkHealth();
    const recordCount = dbHealthy ? await getRecordCount() : 0;
    const memoryUsage = process.memoryUsage();

    if (dbHealthy) {
      res.json({
        status: 'healthy',
        database: 'connected',
        recordCount,
        memory: {
          heapUsedMB: Math.round(memoryUsage.heapUsed / 1024 / 1024),
          heapTotalMB: Math.round(memoryUsage.heapTotal / 1024 / 1024),
          rssMB: Math.round(memoryUsage.rss / 1024 / 1024),
        },
        timestamp: new Date().toISOString(),
      });
    } else {
      res.status(503).json({
        status: 'unhealthy',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: (error as Error).message,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
