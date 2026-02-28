import { Transform, TransformCallback } from 'stream';
import { FormatWriter } from './base';
import { ColumnMapping } from '../types';

/**
 * CSV Format Writer
 * Streams data in CSV format with proper escaping
 */
export class CsvWriter implements FormatWriter {
  private headerWritten = false;

  getContentType(): string {
    return 'text/csv';
  }

  getFileExtension(): string {
    return 'csv';
  }

  createTransformStream(columns: ColumnMapping[]): Transform {
    const self = this;

    return new Transform({
      objectMode: true,
      transform(batch: Record<string, any>[], encoding: BufferEncoding, callback: TransformCallback) {
        try {
          let output = '';

          // Write header on first batch
          if (!self.headerWritten) {
            const headers = columns.map((col) => self.escapeValue(col.target));
            output += headers.join(',') + '\n';
            self.headerWritten = true;
          }

          // Write each row
          for (const row of batch) {
            const values = columns.map((col) => {
              const value = row[col.target];
              return self.formatValue(value);
            });
            output += values.join(',') + '\n';
          }

          callback(null, output);
        } catch (error) {
          callback(error as Error);
        }
      },
    });
  }

  /**
   * Format a value for CSV output
   */
  private formatValue(value: any): string {
    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'object') {
      // Serialize nested objects (JSONB) as JSON string
      return this.escapeValue(JSON.stringify(value));
    }

    if (value instanceof Date) {
      return this.escapeValue(value.toISOString());
    }

    return this.escapeValue(String(value));
  }

  /**
   * Escape a value for CSV (handle quotes, commas, newlines)
   */
  private escapeValue(value: string): string {
    // Check if escaping is needed
    if (value.includes('"') || value.includes(',') || value.includes('\n') || value.includes('\r')) {
      // Escape double quotes by doubling them
      return '"' + value.replace(/"/g, '""') + '"';
    }
    return value;
  }
}
