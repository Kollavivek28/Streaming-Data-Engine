import dotenv from 'dotenv';
dotenv.config();

export const config = {
  // Database configuration
  database: {
    url: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/exports_db',
    poolSize: parseInt(process.env.DB_POOL_SIZE || '10', 10),
  },

  // Server configuration
  server: {
    port: parseInt(process.env.PORT || '8080', 10),
    env: process.env.NODE_ENV || 'development',
  },

  // Export configuration
  export: {
    batchSize: parseInt(process.env.BATCH_SIZE || '10000', 10),
    tempDir: process.env.TEMP_DIR || '/tmp/exports',
  },
};
