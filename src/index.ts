import express, { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import { config } from './config';
import { checkHealth, closePool } from './db';
import exportsRouter from './routes/exports';
import benchmarkRouter from './routes/benchmark';
import healthRouter from './routes/health';

// Create Express app
const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    console.log(`${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Routes - note: benchmark must be mounted before the parameterized export route
app.use('/health', healthRouter);
app.use('/exports/benchmark', benchmarkRouter);
app.use('/exports', exportsRouter);

// Root endpoint
app.get('/', (req: Request, res: Response) => {
  res.json({
    name: 'Data Export Engine',
    version: '1.0.0',
    description: 'High-performance streaming data export service',
    endpoints: {
      health: 'GET /health',
      createExport: 'POST /exports',
      getExport: 'GET /exports/:exportId',
      downloadExport: 'GET /exports/:exportId/download',
      benchmark: 'GET /exports/benchmark',
    },
    supportedFormats: ['csv', 'json', 'xml', 'parquet'],
    compression: ['gzip'],
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.path}`,
  });
});

// Error handler
const errorHandler: ErrorRequestHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err);

  // Don't send response if headers already sent
  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    error: 'Internal Server Error',
    message: config.server.env === 'development' ? err.message : 'An unexpected error occurred',
  });
};

app.use(errorHandler);

// Graceful shutdown
async function shutdown(signal: string) {
  console.log(`\n${signal} received. Starting graceful shutdown...`);
  
  try {
    await closePool();
    console.log('Database pool closed');
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
async function startServer() {
  try {
    // Wait for database to be ready
    console.log('Checking database connection...');
    let retries = 10;
    while (retries > 0) {
      const healthy = await checkHealth();
      if (healthy) {
        console.log('Database connection established');
        break;
      }
      console.log(`Database not ready, retrying... (${retries} attempts remaining)`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
      retries--;
    }

    if (retries === 0) {
      throw new Error('Could not connect to database');
    }

    // Start listening
    app.listen(config.server.port, () => {
      console.log(`\n========================================`);
      console.log(`Data Export Engine started`);
      console.log(`Environment: ${config.server.env}`);
      console.log(`Port: ${config.server.port}`);
      console.log(`Batch size: ${config.export.batchSize}`);
      console.log(`========================================\n`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
