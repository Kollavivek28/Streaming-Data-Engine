import { Router, Request, Response, NextFunction } from 'express';
import { createGzip } from 'zlib';
import { pipeline, Readable, Transform } from 'stream';
import { promisify } from 'util';
import { exportJobStore } from '../services/jobStore';
import { streamRecords, validateColumns, getRecordCount } from '../db';
import { WriterFactory } from '../writers';
import {
  CreateExportRequest,
  CreateExportResponse,
  ExportFormat,
  CONTENT_TYPES,
  FILE_EXTENSIONS,
} from '../types';
import { config } from '../config';

const router = Router();
const pipelineAsync = promisify(pipeline);

/**
 * Validate export format
 */
function isValidFormat(format: string): format is ExportFormat {
  return ['csv', 'json', 'xml', 'parquet'].includes(format);
}

/**
 * POST /exports
 * Create a new export job
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as CreateExportRequest;

    // Validate format
    if (!body.format || !isValidFormat(body.format)) {
      return res.status(400).json({
        error: 'Invalid format. Must be one of: csv, json, xml, parquet',
      });
    }

    // Validate columns
    if (!body.columns || !Array.isArray(body.columns) || body.columns.length === 0) {
      return res.status(400).json({
        error: 'Columns array is required and must not be empty',
      });
    }

    // Validate each column mapping
    for (const col of body.columns) {
      if (!col.source || !col.target) {
        return res.status(400).json({
          error: 'Each column must have source and target properties',
        });
      }
    }

    // Validate column names against allowed columns
    try {
      validateColumns(body.columns);
    } catch (error) {
      return res.status(400).json({
        error: (error as Error).message,
      });
    }

    // Validate compression
    const compression = body.compression || 'none';
    if (body.compression && body.compression !== 'gzip') {
      return res.status(400).json({
        error: 'Invalid compression. Only gzip is supported',
      });
    }

    // Compression is not applicable for parquet (already compressed)
    const effectiveCompression = body.format === 'parquet' ? 'none' : compression;

    // Create the export job
    const job = exportJobStore.createJob(body.format, body.columns, effectiveCompression);

    const response: CreateExportResponse = {
      exportId: job.exportId,
      status: job.status,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /exports/:exportId
 * Get export job details
 */
router.get('/:exportId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { exportId } = req.params;
    const job = exportJobStore.getJob(exportId);

    if (!job) {
      return res.status(404).json({
        error: 'Export job not found',
      });
    }

    res.json(job);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /exports/:exportId/download
 * Stream the export data
 */
router.get('/:exportId/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { exportId } = req.params;
    const job = exportJobStore.getJob(exportId);

    if (!job) {
      return res.status(404).json({
        error: 'Export job not found',
      });
    }

    // Update job status
    exportJobStore.updateStatus(exportId, 'processing');

    // Set response headers
    const contentType = job.compression === 'gzip' 
      ? CONTENT_TYPES[job.format] 
      : CONTENT_TYPES[job.format];
    
    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="export.${FILE_EXTENSIONS[job.format]}${job.compression === 'gzip' ? '.gz' : ''}"`
    );

    if (job.compression === 'gzip') {
      res.setHeader('Content-Encoding', 'gzip');
    }

    // Create the format writer
    const writer = WriterFactory.createWriter(job.format);
    const transformStream = writer.createTransformStream(job.columns);

    // Create a Readable stream from the async generator with proper backpressure handling
    const recordStream = Readable.from(streamRecords(job.columns, config.export.batchSize));

    // Handle client disconnect
    req.on('close', () => {
      if (!res.writableEnded) {
        recordStream.destroy();
        console.log(`Export ${exportId} cancelled by client`);
      }
    });

    // Build the pipeline
    if (job.compression === 'gzip') {
      const gzipStream = createGzip();
      
      pipeline(recordStream, transformStream, gzipStream, res, (err: NodeJS.ErrnoException | null) => {
        if (err) {
          console.error(`Export ${exportId} failed:`, err);
          exportJobStore.updateStatus(exportId, 'failed', err.message);
          if (!res.headersSent) {
            res.status(500).json({ error: 'Export failed' });
          }
        } else {
          exportJobStore.updateStatus(exportId, 'completed');
          console.log(`Export ${exportId} completed successfully`);
        }
      });
    } else {
      pipeline(recordStream, transformStream, res, (err: NodeJS.ErrnoException | null) => {
        if (err) {
          console.error(`Export ${exportId} failed:`, err);
          exportJobStore.updateStatus(exportId, 'failed', err.message);
          if (!res.headersSent) {
            res.status(500).json({ error: 'Export failed' });
          }
        } else {
          exportJobStore.updateStatus(exportId, 'completed');
          console.log(`Export ${exportId} completed successfully`);
        }
      });
    }
  } catch (error) {
    next(error);
  }
});

export default router;
