import { FormatWriter } from './base';
import { CsvWriter } from './csvWriter';
import { JsonWriter } from './jsonWriter';
import { XmlWriter } from './xmlWriter';
import { ParquetWriter } from './parquetWriter';
import { ExportFormat } from '../types';

/**
 * Writer Factory
 * Creates the appropriate writer based on the export format
 */
export class WriterFactory {
  /**
   * Create a format writer for the given format
   */
  static createWriter(format: ExportFormat): FormatWriter {
    switch (format) {
      case 'csv':
        return new CsvWriter();
      case 'json':
        return new JsonWriter();
      case 'xml':
        return new XmlWriter();
      case 'parquet':
        return new ParquetWriter();
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
  }

  /**
   * Get all supported formats
   */
  static getSupportedFormats(): ExportFormat[] {
    return ['csv', 'json', 'xml', 'parquet'];
  }

  /**
   * Check if a format is supported
   */
  static isSupported(format: string): format is ExportFormat {
    return WriterFactory.getSupportedFormats().includes(format as ExportFormat);
  }
}

// Export individual writers for direct access if needed
export { CsvWriter } from './csvWriter';
export { JsonWriter } from './jsonWriter';
export { XmlWriter } from './xmlWriter';
export { ParquetWriter } from './parquetWriter';
export type { FormatWriter } from './base';
