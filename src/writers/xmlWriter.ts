import { Transform, TransformCallback } from 'stream';
import { FormatWriter } from './base';
import { ColumnMapping } from '../types';

/**
 * XML Format Writer
 * Streams data as XML with proper element handling for nested structures
 */
export class XmlWriter implements FormatWriter {
  private isFirstBatch = true;

  getContentType(): string {
    return 'application/xml';
  }

  getFileExtension(): string {
    return 'xml';
  }

  createTransformStream(columns: ColumnMapping[]): Transform {
    const self = this;

    return new Transform({
      objectMode: true,
      transform(batch: Record<string, any>[], encoding: BufferEncoding, callback: TransformCallback) {
        try {
          let output = '';

          // Write XML declaration and root element
          if (self.isFirstBatch) {
            output += '<?xml version="1.0" encoding="UTF-8"?>\n';
            output += '<records>\n';
            self.isFirstBatch = false;
          }

          // Write each row as a <record> element
          for (const row of batch) {
            output += '  <record>\n';
            
            for (const col of columns) {
              const value = row[col.target];
              output += self.formatElement(col.target, value, 4);
            }
            
            output += '  </record>\n';
          }

          callback(null, output);
        } catch (error) {
          callback(error as Error);
        }
      },
      flush(callback: TransformCallback) {
        // Close the root element
        callback(null, '</records>');
      },
    });
  }

  /**
   * Format a value as an XML element
   */
  private formatElement(name: string, value: any, indent: number): string {
    const indentStr = ' '.repeat(indent);
    const safeName = this.sanitizeElementName(name);

    if (value === null || value === undefined) {
      return `${indentStr}<${safeName}/>\n`;
    }

    if (value instanceof Date) {
      return `${indentStr}<${safeName}>${this.escapeXml(value.toISOString())}</${safeName}>\n`;
    }

    // Handle nested objects (JSONB) - convert to nested XML elements
    if (typeof value === 'object' && !Array.isArray(value)) {
      let output = `${indentStr}<${safeName}>\n`;
      for (const [key, val] of Object.entries(value)) {
        output += this.formatElement(key, val, indent + 2);
      }
      output += `${indentStr}</${safeName}>\n`;
      return output;
    }

    // Handle arrays
    if (Array.isArray(value)) {
      let output = `${indentStr}<${safeName}>\n`;
      for (const item of value) {
        output += this.formatElement('item', item, indent + 2);
      }
      output += `${indentStr}</${safeName}>\n`;
      return output;
    }

    // Simple values
    return `${indentStr}<${safeName}>${this.escapeXml(String(value))}</${safeName}>\n`;
  }

  /**
   * Sanitize a string to be a valid XML element name
   */
  private sanitizeElementName(name: string): string {
    // Replace invalid characters with underscores
    let sanitized = name.replace(/[^a-zA-Z0-9_-]/g, '_');
    
    // Ensure it starts with a letter or underscore
    if (!/^[a-zA-Z_]/.test(sanitized)) {
      sanitized = '_' + sanitized;
    }
    
    return sanitized;
  }

  /**
   * Escape special XML characters
   */
  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
