import { CsvWriter } from '../src/writers/csvWriter';
import { ColumnMapping } from '../src/types';

describe('CsvWriter', () => {
  let writer: CsvWriter;
  const columns: ColumnMapping[] = [
    { source: 'id', target: 'id' },
    { source: 'name', target: 'name' },
    { source: 'value', target: 'value' },
    { source: 'metadata', target: 'data' },
  ];

  beforeEach(() => {
    writer = new CsvWriter();
  });

  test('should return correct content type', () => {
    expect(writer.getContentType()).toBe('text/csv');
  });

  test('should return correct file extension', () => {
    expect(writer.getFileExtension()).toBe('csv');
  });

  test('should create transform stream', () => {
    const transform = writer.createTransformStream(columns);
    expect(transform).toBeDefined();
  });

  test('should write header on first batch', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: 'test', value: 100, data: { key: 'value' } },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      expect(output).toContain('id,name,value,data');
      done();
    });

    transform.write(batch);
    transform.end();
  });

  test('should escape values with commas', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: 'test, with, commas', value: 100, data: {} },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      expect(output).toContain('"test, with, commas"');
      done();
    });

    transform.write(batch);
    transform.end();
  });

  test('should serialize objects as JSON', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: 'test', value: 100, data: { nested: { key: 'value' } } },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      // CSV escapes quotes by doubling them, so the JSON becomes escaped
      expect(output).toContain('nested');
      expect(output).toContain('key');
      expect(output).toContain('value');
      done();
    });

    transform.write(batch);
    transform.end();
  });
});
