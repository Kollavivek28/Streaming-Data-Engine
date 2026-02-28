import { WriterFactory } from '../src/writers';

describe('WriterFactory', () => {
  test('should create CSV writer', () => {
    const writer = WriterFactory.createWriter('csv');
    expect(writer.getContentType()).toBe('text/csv');
  });

  test('should create JSON writer', () => {
    const writer = WriterFactory.createWriter('json');
    expect(writer.getContentType()).toBe('application/json');
  });

  test('should create XML writer', () => {
    const writer = WriterFactory.createWriter('xml');
    expect(writer.getContentType()).toBe('application/xml');
  });

  test('should create Parquet writer', () => {
    const writer = WriterFactory.createWriter('parquet');
    expect(writer.getContentType()).toBe('application/octet-stream');
  });

  test('should throw error for unsupported format', () => {
    expect(() => {
      WriterFactory.createWriter('invalid' as any);
    }).toThrow('Unsupported export format');
  });

  test('should return all supported formats', () => {
    const formats = WriterFactory.getSupportedFormats();
    expect(formats).toContain('csv');
    expect(formats).toContain('json');
    expect(formats).toContain('xml');
    expect(formats).toContain('parquet');
  });

  test('should validate format correctly', () => {
    expect(WriterFactory.isSupported('csv')).toBe(true);
    expect(WriterFactory.isSupported('json')).toBe(true);
    expect(WriterFactory.isSupported('xml')).toBe(true);
    expect(WriterFactory.isSupported('parquet')).toBe(true);
    expect(WriterFactory.isSupported('invalid')).toBe(false);
  });
});
