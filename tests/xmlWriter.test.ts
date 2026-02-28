import { XmlWriter } from '../src/writers/xmlWriter';
import { ColumnMapping } from '../src/types';

describe('XmlWriter', () => {
  let writer: XmlWriter;
  const columns: ColumnMapping[] = [
    { source: 'id', target: 'id' },
    { source: 'name', target: 'name' },
    { source: 'metadata', target: 'data' },
  ];

  beforeEach(() => {
    writer = new XmlWriter();
  });

  test('should return correct content type', () => {
    expect(writer.getContentType()).toBe('application/xml');
  });

  test('should return correct file extension', () => {
    expect(writer.getFileExtension()).toBe('xml');
  });

  test('should create valid XML with declaration', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: 'test', data: {} },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      expect(output).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(output).toContain('<records>');
      expect(output).toContain('</records>');
      done();
    });

    transform.write(batch);
    transform.end();
  });

  test('should create record elements', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: 'test1', data: {} },
      { id: 2, name: 'test2', data: {} },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      expect(output.match(/<record>/g)?.length).toBe(2);
      expect(output.match(/<\/record>/g)?.length).toBe(2);
      done();
    });

    transform.write(batch);
    transform.end();
  });

  test('should escape special XML characters', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { id: 1, name: '<test & "value">', data: {} },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      expect(output).toContain('&lt;test &amp; &quot;value&quot;&gt;');
      done();
    });

    transform.write(batch);
    transform.end();
  });

  test('should convert nested objects to XML elements', (done) => {
    const transform = writer.createTransformStream(columns);
    const batch = [
      { 
        id: 1, 
        name: 'test', 
        data: { 
          category: 'electronics',
          price: 100 
        } 
      },
    ];

    let output = '';
    transform.on('data', (chunk: string) => {
      output += chunk;
    });

    transform.on('end', () => {
      expect(output).toContain('<category>electronics</category>');
      expect(output).toContain('<price>100</price>');
      done();
    });

    transform.write(batch);
    transform.end();
  });
});
