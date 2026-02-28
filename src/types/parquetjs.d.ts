// Type declarations for parquetjs (lacks official TypeScript types)
declare module 'parquetjs' {
  export class ParquetSchema {
    constructor(schema: Record<string, any>);
  }

  export class ParquetWriter {
    static openFile(
      schema: ParquetSchema,
      path: string,
      options?: { compression?: string }
    ): Promise<ParquetWriter>;
    
    appendRow(row: Record<string, any>): Promise<void>;
    close(): Promise<void>;
  }

  export class ParquetReader {
    static openFile(path: string): Promise<ParquetReader>;
    getCursor(): ParquetCursor;
    close(): Promise<void>;
    getRowCount(): number;
    getSchema(): ParquetSchema;
  }

  export class ParquetCursor {
    next(): Promise<Record<string, any> | null>;
  }
}
