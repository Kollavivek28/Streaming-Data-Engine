import { Writable, Transform } from 'stream';
import { ColumnMapping } from '../types';

/**
 * Base interface for all format writers
 */
export interface FormatWriter {
  /**
   * Get the content type for HTTP response
   */
  getContentType(): string;

  /**
   * Get the file extension
   */
  getFileExtension(): string;

  /**
   * Create a transform stream that converts record batches to the output format
   */
  createTransformStream(columns: ColumnMapping[]): Transform;

  /**
   * Write header/opening content
   */
  writeHeader?(stream: Writable, columns: ColumnMapping[]): void;

  /**
   * Write footer/closing content
   */
  writeFooter?(stream: Writable): void;
}

/**
 * Factory for creating format writers
 */
export interface FormatWriterFactory {
  createWriter(): FormatWriter;
}
