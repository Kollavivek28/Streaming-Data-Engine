import { Router, Request, Response, NextFunction } from 'express';
import { Writable } from 'stream';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { streamRecords, getRecordCount, validateColumns } from '../db';
import { WriterFactory } from '../writers';
import { ExportFormat, BenchmarkResponse, FormatBenchmarkResult, ColumnMapping } from '../types';
import { config } from '../config';

const router = Router();

/**
 * Memory tracking helper
 */
function getMemoryUsageMB(): number {
  const usage = process.memoryUsage();
  return Math.round((usage.heapUsed / 1024 / 1024) * 100) / 100;
}

/**
 * Default columns for benchmark
 */
const BENCHMARK_COLUMNS: ColumnMapping[] = [
  { source: 'id', target: 'id' },
  { source: 'created_at', target: 'created_at' },
  { source: 'name', target: 'name' },
  { source: 'value', target: 'value' },
  { source: 'metadata', target: 'metadata' },
];

/**
 * Run a single format benchmark
 */
async function runFormatBenchmark(format: ExportFormat): Promise<FormatBenchmarkResult> {
  const startTime = Date.now();
  let peakMemoryMB = getMemoryUsageMB();
  let fileSizeBytes = 0;

  // Create temp file for output
  const tempDir = config.export.tempDir;
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }
  const tempFile = path.join(tempDir, `benchmark_${format}_${uuidv4()}`);

  try {
    // Create write stream to temp file
    const fileStream = fs.createWriteStream(tempFile);
    
    // Create format writer and transform stream
    const writer = WriterFactory.createWriter(format);
    const transformStream = writer.createTransformStream(BENCHMARK_COLUMNS);

    // Pipe transform stream to file
    transformStream.pipe(fileStream);

    // Stream records through the transform with backpressure support
    let rowCount = 0;
    for await (const batch of streamRecords(BENCHMARK_COLUMNS, config.export.batchSize)) {
      const canContinue = transformStream.write(batch);
      if (!canContinue) {
        await new Promise<void>((resolve) => transformStream.once('drain', resolve));
      }
      rowCount += batch.length;
      
      // Track peak memory
      const currentMemory = getMemoryUsageMB();
      if (currentMemory > peakMemoryMB) {
        peakMemoryMB = currentMemory;
      }

      // Log progress every million rows
      if (rowCount % 1000000 === 0) {
        console.log(`[${format}] Processed ${rowCount} rows, Memory: ${currentMemory}MB`);
      }
    }

    // End the transform stream and wait for file to finish writing
    await new Promise<void>((resolve, reject) => {
      fileStream.on('finish', resolve);
      fileStream.on('error', reject);
      transformStream.end();
    });

    // Get file size
    const stats = fs.statSync(tempFile);
    fileSizeBytes = stats.size;

    const durationSeconds = (Date.now() - startTime) / 1000;

    return {
      format,
      durationSeconds: Math.round(durationSeconds * 100) / 100,
      fileSizeBytes,
      peakMemoryMB,
    };
  } finally {
    // Clean up temp file
    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }

    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }
  }
}

/**
 * GET /exports/benchmark
 * Run benchmarks for all formats
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  console.log('Starting benchmark run for all formats...');
  
  try {
    // Get total record count
    const datasetRowCount = await getRecordCount();
    console.log(`Dataset contains ${datasetRowCount} rows`);

    const results: FormatBenchmarkResult[] = [];
    const formats: ExportFormat[] = ['csv', 'json', 'xml', 'parquet'];

    // Run benchmarks sequentially to get accurate memory measurements
    for (const format of formats) {
      console.log(`\n--- Starting ${format.toUpperCase()} benchmark ---`);
      try {
        const result = await runFormatBenchmark(format);
        results.push(result);
        console.log(`${format.toUpperCase()} completed: ${result.durationSeconds}s, ${result.fileSizeBytes} bytes, ${result.peakMemoryMB}MB peak memory`);
      } catch (error) {
        console.error(`${format.toUpperCase()} benchmark failed:`, error);
        results.push({
          format,
          durationSeconds: 0,
          fileSizeBytes: 0,
          peakMemoryMB: 0,
        });
      }
      
      // Give some time between formats for GC
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    const response: BenchmarkResponse = {
      datasetRowCount,
      results,
    };

    console.log('\nBenchmark run completed');
    res.json(response);
  } catch (error) {
    next(error);
  }
});

export default router;
