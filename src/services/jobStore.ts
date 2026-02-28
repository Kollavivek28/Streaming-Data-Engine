import { v4 as uuidv4 } from 'uuid';
import { ExportJob, ExportFormat, CompressionType, ColumnMapping, ExportStatus } from '../types';

/**
 * In-memory store for export jobs
 * In a production environment, this would be backed by Redis or a database
 */
class ExportJobStore {
  private jobs: Map<string, ExportJob> = new Map();

  /**
   * Create a new export job
   */
  createJob(
    format: ExportFormat,
    columns: ColumnMapping[],
    compression: CompressionType = 'none'
  ): ExportJob {
    const exportId = uuidv4();
    const job: ExportJob = {
      exportId,
      format,
      columns,
      compression,
      status: 'pending',
      createdAt: new Date(),
    };
    this.jobs.set(exportId, job);
    return job;
  }

  /**
   * Get a job by ID
   */
  getJob(exportId: string): ExportJob | undefined {
    return this.jobs.get(exportId);
  }

  /**
   * Update job status
   */
  updateStatus(exportId: string, status: ExportStatus, error?: string): void {
    const job = this.jobs.get(exportId);
    if (job) {
      job.status = status;
      if (error) {
        job.error = error;
      }
    }
  }

  /**
   * List all jobs
   */
  listJobs(): ExportJob[] {
    return Array.from(this.jobs.values());
  }

  /**
   * Delete a job
   */
  deleteJob(exportId: string): boolean {
    return this.jobs.delete(exportId);
  }

  /**
   * Clear all jobs (for testing)
   */
  clearAll(): void {
    this.jobs.clear();
  }
}

// Singleton instance
export const exportJobStore = new ExportJobStore();
