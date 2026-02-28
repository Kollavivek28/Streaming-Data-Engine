/**
 * Export format types
 */
export type ExportFormat = 'csv' | 'json' | 'xml' | 'parquet';

/**
 * Compression types
 */
export type CompressionType = 'gzip' | 'none';

/**
 * Column mapping for exports
 */
export interface ColumnMapping {
  source: string;
  target: string;
}

/**
 * Export job status
 */
export type ExportStatus = 'pending' | 'processing' | 'completed' | 'failed';

/**
 * Export job definition
 */
export interface ExportJob {
  exportId: string;
  format: ExportFormat;
  columns: ColumnMapping[];
  compression: CompressionType;
  status: ExportStatus;
  createdAt: Date;
  error?: string;
}

/**
 * Create export request body
 */
export interface CreateExportRequest {
  format: ExportFormat;
  columns: ColumnMapping[];
  compression?: 'gzip';
}

/**
 * Create export response
 */
export interface CreateExportResponse {
  exportId: string;
  status: ExportStatus;
}

/**
 * Benchmark result for a single format
 */
export interface FormatBenchmarkResult {
  format: ExportFormat;
  durationSeconds: number;
  fileSizeBytes: number;
  peakMemoryMB: number;
}

/**
 * Full benchmark response
 */
export interface BenchmarkResponse {
  datasetRowCount: number;
  results: FormatBenchmarkResult[];
}

/**
 * Content type mapping for each format
 */
export const CONTENT_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  parquet: 'application/octet-stream',
};

/**
 * File extensions for each format
 */
export const FILE_EXTENSIONS: Record<ExportFormat, string> = {
  csv: 'csv',
  json: 'json',
  xml: 'xml',
  parquet: 'parquet',
};
