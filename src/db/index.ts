import { Pool, PoolClient } from 'pg';
import { config } from '../config';

// Create a connection pool
const pool = new Pool({
  connectionString: config.database.url,
  max: config.database.poolSize,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

// Log connection events
pool.on('connect', () => {
  console.log('Database pool: New client connected');
});

pool.on('error', (err: Error) => {
  console.error('Database pool error:', err);
});

/**
 * Get a client from the pool
 */
export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

/**
 * Execute a query with automatic client release
 */
export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const client = await pool.connect();
  try {
    const result = await client.query(text, params);
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get the total count of records
 */
export async function getRecordCount(): Promise<number> {
  const result = await query<{ count: string }>('SELECT COUNT(*) as count FROM records');
  return parseInt(result[0].count, 10);
}

/**
 * Column mapping interface
 */
export interface ColumnMapping {
  source: string;
  target: string;
}

/**
 * Validate column names to prevent SQL injection
 */
const ALLOWED_COLUMNS = ['id', 'created_at', 'name', 'value', 'metadata'];

export function validateColumns(columns: ColumnMapping[]): void {
  for (const col of columns) {
    if (!ALLOWED_COLUMNS.includes(col.source)) {
      throw new Error(`Invalid column name: ${col.source}. Allowed columns: ${ALLOWED_COLUMNS.join(', ')}`);
    }
  }
}

/**
 * Create a cursor-based streaming query for memory-efficient data retrieval
 * Uses LIMIT/OFFSET pagination for compatibility
 */
export async function* streamRecords(
  columns: ColumnMapping[],
  batchSize: number = config.export.batchSize
): AsyncGenerator<Record<string, any>[], void, unknown> {
  const client = await pool.connect();
  
  try {
    // Build SELECT clause with column aliases
    const selectClauses = columns.map((col) => {
      if (col.source === col.target) {
        return `"${col.source}"`;
      }
      return `"${col.source}" as "${col.target}"`;
    }).join(', ');

    // Use PostgreSQL server-side cursor for memory-efficient O(n) streaming
    await client.query('BEGIN');
    await client.query(
      `DECLARE export_cursor NO SCROLL CURSOR FOR SELECT ${selectClauses} FROM records ORDER BY id`
    );

    while (true) {
      const result = await client.query(`FETCH ${batchSize} FROM export_cursor`);

      if (result.rows.length === 0) {
        break;
      }

      yield result.rows;

      // Allow garbage collection between batches
      if (global.gc) {
        global.gc();
      }
    }

    await client.query('CLOSE export_cursor');
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      // Ignore rollback errors
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get database connection status
 */
export async function checkHealth(): Promise<boolean> {
  try {
    await query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

/**
 * Close the pool (for graceful shutdown)
 */
export async function closePool(): Promise<void> {
  await pool.end();
}

export { pool };
