import { Transform, TransformCallback, Readable } from 'stream';
import { FormatWriter } from './base';
import { ColumnMapping } from '../types';
import * as parquet from 'parquetjs';
import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

/**
 * Parquet Format Writer
 * Writes data in columnar Parquet format with compression
 * 
 * Note: Parquet is a columnar format that requires building the entire file
 * before streaming. We use a temporary file approach to maintain memory efficiency.
 */
export class ParquetWriter implements FormatWriter {
  private tempFilePath: string | null = null;
  private writer: parquet.ParquetWriter | null = null;
  private schema: parquet.ParquetSchema | null = null;
  private rowsWritten = 0;

  getContentType(): string {
    return 'application/octet-stream';
  }

  getFileExtension(): string {
    return 'parquet';
  }

  /**
   * Build a Parquet schema from column mappings
   */
  private buildSchema(columns: ColumnMapping[]): parquet.ParquetSchema {
    const schemaDefinition: Record<string, any> = {};

    for (const col of columns) {
      switch (col.source) {
        case 'id':
          schemaDefinition[col.target] = { type: 'INT64' };
          break;
        case 'created_at':
          schemaDefinition[col.target] = { type: 'TIMESTAMP_MILLIS' };
          break;
        case 'name':
          schemaDefinition[col.target] = { type: 'UTF8' };
          break;
        case 'value':
          schemaDefinition[col.target] = { type: 'DOUBLE' };
          break;
        case 'metadata':
          // Store JSONB as UTF8 string representation
          // Parquet has nested structures, but for simplicity we use JSON string
          schemaDefinition[col.target] = { type: 'UTF8' };
          break;
        default:
          schemaDefinition[col.target] = { type: 'UTF8' };
      }
    }

    return new parquet.ParquetSchema(schemaDefinition);
  }

  /**
   * Convert a row to Parquet-compatible format
   */
  private convertRow(row: Record<string, any>, columns: ColumnMapping[]): Record<string, any> {
    const converted: Record<string, any> = {};

    for (const col of columns) {
      let value = row[col.target];

      switch (col.source) {
        case 'id':
          converted[col.target] = BigInt(value);
          break;
        case 'created_at':
          converted[col.target] = value instanceof Date ? value : new Date(value);
          break;
        case 'value':
          converted[col.target] = parseFloat(value);
          break;
        case 'metadata':
          // Convert JSONB to string
          converted[col.target] = typeof value === 'object' ? JSON.stringify(value) : String(value);
          break;
        default:
          converted[col.target] = value === null || value === undefined ? '' : String(value);
      }
    }

    return converted;
  }

  /**
   * Create a transform stream for Parquet
   * Note: Due to Parquet's nature, we write to a temp file and stream it back
   */
  createTransformStream(columns: ColumnMapping[]): Transform {
    const self = this;
    let initPromise: Promise<void> | null = null;

    return new Transform({
      objectMode: true,
      async transform(batch: Record<string, any>[], encoding: BufferEncoding, callback: TransformCallback) {
        try {
          // Initialize writer on first batch
          if (!self.writer) {
            // Ensure temp directory exists
            if (!fs.existsSync(config.export.tempDir)) {
              fs.mkdirSync(config.export.tempDir, { recursive: true });
            }

            self.tempFilePath = path.join(config.export.tempDir, `export_${uuidv4()}.parquet`);
            self.schema = self.buildSchema(columns);
            self.writer = await parquet.ParquetWriter.openFile(
              self.schema,
              self.tempFilePath,
              { compression: 'SNAPPY' }
            );
          }

          // Write rows to parquet file
          for (const row of batch) {
            const converted = self.convertRow(row, columns);
            await self.writer.appendRow(converted);
            self.rowsWritten++;
          }

          // Don't emit anything during writing
          callback();
        } catch (error) {
          callback(error as Error);
        }
      },
      async flush(callback: TransformCallback) {
        try {
          if (self.writer) {
            await self.writer.close();
            self.writer = null;
          }

          // Stream the temp file content in chunks to avoid loading entire file into memory
          if (self.tempFilePath && fs.existsSync(self.tempFilePath)) {
            const tempPath = self.tempFilePath;
            const readStream = fs.createReadStream(tempPath, { highWaterMark: 64 * 1024 });
            const transformThis = this;

            readStream.on('data', (chunk: Buffer | string) => {
              transformThis.push(chunk);
            });

            readStream.on('end', () => {
              try {
                fs.unlinkSync(tempPath);
              } catch {}
              self.tempFilePath = null;
              callback();
            });

            readStream.on('error', (err: Error) => {
              try {
                if (fs.existsSync(tempPath)) {
                  fs.unlinkSync(tempPath);
                }
              } catch {}
              self.tempFilePath = null;
              callback(err);
            });
          } else {
            callback(new Error('Parquet file not found'));
          }
        } catch (error) {
          // Clean up on error
          if (self.tempFilePath && fs.existsSync(self.tempFilePath)) {
            try {
              fs.unlinkSync(self.tempFilePath);
            } catch {}
          }
          callback(error as Error);
        }
      },
    });
  }

  /**
   * Get the number of rows written
   */
  getRowsWritten(): number {
    return this.rowsWritten;
  }
}
