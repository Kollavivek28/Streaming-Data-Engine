import { Transform, TransformCallback } from 'stream';
import { FormatWriter } from './base';
import { ColumnMapping } from '../types';

/**
 * JSON Format Writer
 * Streams data as a JSON array using incremental writing
 */
export class JsonWriter implements FormatWriter {
  private isFirstItem = true;

  getContentType(): string {
    return 'application/json';
  }

  getFileExtension(): string {
    return 'json';
  }

  createTransformStream(columns: ColumnMapping[]): Transform {
    const self = this;

    return new Transform({
      objectMode: true,
      transform(batch: Record<string, any>[], encoding: BufferEncoding, callback: TransformCallback) {
        try {
          let output = '';

          // Start the JSON array on first batch
          if (self.isFirstItem) {
            output += '[';
          }

          // Write each row
          for (let i = 0; i < batch.length; i++) {
            const row = batch[i];
            const obj: Record<string, any> = {};
            
            for (const col of columns) {
              obj[col.target] = self.formatValue(row[col.target]);
            }

            // Add comma separator except for very first item
            if (!self.isFirstItem) {
              output += ',';
            } else {
              self.isFirstItem = false;
            }
            
            output += JSON.stringify(obj);
          }

          callback(null, output);
        } catch (error) {
          callback(error as Error);
        }
      },
      flush(callback: TransformCallback) {
        // Close the JSON array
        callback(null, ']');
      },
    });
  }

  /**
   * Format a value for JSON output
   * JSONB values are kept as native objects
   */
  private formatValue(value: any): any {
    if (value === null || value === undefined) {
      return null;
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    // For JSONB columns, the value is already a parsed object
    if (typeof value === 'object') {
      return value;
    }

    // Handle numeric values
    if (typeof value === 'string' && !isNaN(Number(value))) {
      // Keep as string to preserve precision for decimals
      return value;
    }

    return value;
  }
}
