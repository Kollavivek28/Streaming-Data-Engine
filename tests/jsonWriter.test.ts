import { JsonWriter } from '../src/writers/jsonWriter';
import { ColumnMapping } from '../src/types';

describe('JsonWriter', () => {
  let writer: JsonWriter;
  const columns: ColumnMapping[] = [
    { source: 'id', target: 'id' },
    { source: 'name', target: 'name' },
    { source: 'metadata', target: 'data' },
  ];

  beforeEach(() => {
    writer = new JsonWriter();
  });

  test('should return correct content type', () => {
    expect(writer.getContentType()).toBe('application/json');
  });

  test('should return correct file extension', () => {
    expect(writer.getFileExtension()).toBe('json');
  });

  test('should create valid JSON array', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: 'test1', data: { key: 'value1' } },
      { id: 2, name: 'test2', data: { key: 'value2' } },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      const parsed = JSON.parse(output);
      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed).toHaveLength(2);
      expect(parsed[0].id).toBe(1);
      expect(parsed[1].id).toBe(2);
      done();
    });

    transform.write(batch);
    transform.end();
  });

  test('should preserve nested objects', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { 
        id: 1, 
        name: 'test', 
        data: { 
          nested: { 
            deep: { 
              value: 'found' 
            } 
          } 
        } 
      },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      const parsed = JSON.parse(output);
      expect(parsed[0].data.nested.deep.value).toBe('found');
      done();
    });

    transform.write(batch);
    transform.end();
  });
});
