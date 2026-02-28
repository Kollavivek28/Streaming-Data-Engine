# Data Export Engine

A high-performance, memory-efficient data export engine that streams large datasets (10M+ rows) into multiple formats: CSV, JSON, XML, and Parquet.

## Submission Artifact Checklist

- ✅ **README.md** - This file with setup, architecture, and API documentation
- ✅ **docker-compose.yml** - Defines app and db services with 256MB memory limit
- ✅ **Dockerfile** - Multi-stage production build
- ✅ **.env.example** - Documents all required environment variables
- ✅ **src/** - All application source code (TypeScript)
- ✅ **seeds/** - SQL scripts for schema and data seeding
- ✅ **init-db.sh** - Automated database seeding script
- ✅ **tests/** - Unit tests for format writers

## Features

- **Streaming Architecture**: Constant memory usage regardless of dataset size (runs within 256MB limit)
- **Multiple Export Formats**: CSV, JSON, XML, and Apache Parquet
- **Gzip Compression**: Optional compression for text-based formats
- **Nested Data Support**: Properly handles JSONB data in all formats
- **Performance Benchmarking**: Built-in endpoint to measure export performance
- **Production Ready**: Dockerized with health checks and graceful shutdown

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Data Export Engine                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐  │
│  │   REST API   │───▶│  Job Store   │───▶│   Streaming Pipeline     │  │
│  │   Endpoints  │    │  (In-Memory) │    │   ┌──────────────────┐   │  │
│  └──────────────┘    └──────────────┘    │   │ Database Cursor  │   │  │
│         │                                 │   └────────┬─────────┘   │  │
│         │                                 │            ▼             │  │
│         │                                 │   ┌──────────────────┐   │  │
│         │                                 │   │ Format Writer    │   │  │
│         │                                 │   │ (CSV/JSON/XML/   │   │  │
│         │                                 │   │  Parquet)        │   │  │
│         │                                 │   └────────┬─────────┘   │  │
│         │                                 │            ▼             │  │
│         │                                 │   ┌──────────────────┐   │  │
│         │                                 │   │ Compression      │   │  │
│         │                                 │   │ (Optional Gzip)  │   │  │
│         │                                 │   └────────┬─────────┘   │  │
│         │                                 │            ▼             │  │
│         │                                 │   ┌──────────────────┐   │  │
│         └─────────────────────────────────┼──▶│ HTTP Response    │   │  │
│                                           │   │ Stream           │   │  │
│                                           │   └──────────────────┘   │  │
│                                           └──────────────────────────┘  │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                        PostgreSQL Database                        │   │
│  │  ┌────────────────────────────────────────────────────────────┐  │   │
│  │  │ records (10,000,000 rows)                                   │  │   │
│  │  │ - id: BIGSERIAL                                            │  │   │
│  │  │ - created_at: TIMESTAMP WITH TIME ZONE                     │  │   │
│  │  │ - name: VARCHAR(255)                                       │  │   │
│  │  │ - value: DECIMAL(18,4)                                     │  │   │
│  │  │ - metadata: JSONB (nested data)                            │  │   │
│  │  └────────────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

1. **Cursor-Based Streaming**: Uses PostgreSQL cursors with `pg-cursor` to fetch data in configurable batches (default 10,000 rows), preventing memory overflow.

2. **Transform Streams**: Each format writer implements a Node.js Transform stream that processes batches and outputs the formatted data incrementally.

3. **Factory Pattern**: Format writers are created using a factory pattern, making it easy to add new formats (e.g., Avro, ORC) without modifying existing code.

4. **Backpressure Handling**: The streaming pipeline respects backpressure signals, pausing data fetching when the output stream is full.

## Quick Start

### Prerequisites

- Docker and Docker Compose
- 8GB+ available RAM (for database seeding)
- 10GB+ free disk space

### One-Command Setup

```bash
# Clone the repository
git clone <repository-url>
cd data-export-engine

# Copy environment file
cp .env.example .env

# Start the application (this will seed the database on first run)
docker-compose up --build
```

The first startup will take **10-15 minutes** to seed 10 million rows into the database.

### Verify Installation

```bash
# Check health
curl http://localhost:8080/health

# Expected response:
{
  "status": "healthy",
  "database": "connected",
  "recordCount": 10000000,
  ...
}
```

## API Documentation

### Base URL
```
http://localhost:8080
```

### Endpoints

#### 1. Create Export Job

**POST /exports**

Creates a new export job and returns a unique ID.

**Request Body:**
```json
{
  "format": "csv",
  "columns": [
    { "source": "id", "target": "record_id" },
    { "source": "name", "target": "record_name" },
    { "source": "value", "target": "amount" },
    { "source": "metadata", "target": "data" },
    { "source": "created_at", "target": "timestamp" }
  ],
  "compression": "gzip"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| format | string | Yes | One of: `csv`, `json`, `xml`, `parquet` |
| columns | array | Yes | Column mappings with `source` (DB column) and `target` (output name) |
| compression | string | No | Optional: `gzip` (not applicable for parquet) |

**Response (201 Created):**
```json
{
  "exportId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

#### 2. Download Export

**GET /exports/{exportId}/download**

Streams the export data in the requested format.

**Response Headers:**
| Format | Content-Type | Content-Disposition |
|--------|--------------|---------------------|
| CSV | text/csv | attachment; filename="export.csv" |
| JSON | application/json | attachment; filename="export.json" |
| XML | application/xml | attachment; filename="export.xml" |
| Parquet | application/octet-stream | attachment; filename="export.parquet" |

With gzip compression: `Content-Encoding: gzip`

#### 3. Get Export Status

**GET /exports/{exportId}**

Returns the current status of an export job.

**Response:**
```json
{
  "exportId": "550e8400-e29b-41d4-a716-446655440000",
  "format": "csv",
  "columns": [...],
  "compression": "none",
  "status": "completed",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

#### 4. Performance Benchmark

**GET /exports/benchmark**

Runs a full export benchmark for all formats and returns performance metrics.

⚠️ **Warning**: This endpoint exports the full 10M row dataset 4 times. It may take 10-30 minutes to complete.

**Response:**
```json
{
  "datasetRowCount": 10000000,
  "results": [
    {
      "format": "csv",
      "durationSeconds": 45.23,
      "fileSizeBytes": 1234567890,
      "peakMemoryMB": 85.5
    },
    {
      "format": "json",
      "durationSeconds": 67.89,
      "fileSizeBytes": 2345678901,
      "peakMemoryMB": 92.3
    },
    {
      "format": "xml",
      "durationSeconds": 89.12,
      "fileSizeBytes": 3456789012,
      "peakMemoryMB": 88.7
    },
    {
      "format": "parquet",
      "durationSeconds": 123.45,
      "fileSizeBytes": 456789012,
      "peakMemoryMB": 95.2
    }
  ]
}
```

#### 5. Health Check

**GET /health**

Returns service health status.

**Response:**
```json
{
  "status": "healthy",
  "database": "connected",
  "recordCount": 10000000,
  "memory": {
    "heapUsedMB": 45,
    "heapTotalMB": 128,
    "rssMB": 156
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

## Nested Data Handling

The `metadata` JSONB column contains nested data like:
```json
{
  "category": "electronics",
  "tags": ["sale", "featured"],
  "attributes": {
    "color": "red",
    "size": "M",
    "weight": 45.5,
    "dimensions": {
      "length": 10.5,
      "width": 5.2,
      "height": 3.1
    }
  },
  "pricing": {
    "cost": 150.00,
    "margin": 0.25,
    "currency": "USD"
  },
  "inventory": {
    "quantity": 500,
    "warehouse": "WH-EAST",
    "reorder_point": 50
  }
}
```

### Format-Specific Handling

| Format | Strategy |
|--------|----------|
| **CSV** | Serialized as JSON string in the cell |
| **JSON** | Native nested JSON object |
| **XML** | Converted to nested XML elements |
| **Parquet** | Stored as UTF8 JSON string |

## Usage Examples

### Export all columns as CSV
```bash
curl -X POST http://localhost:8080/exports \
  -H "Content-Type: application/json" \
  -d '{
    "format": "csv",
    "columns": [
      { "source": "id", "target": "id" },
      { "source": "created_at", "target": "created_at" },
      { "source": "name", "target": "name" },
      { "source": "value", "target": "value" },
      { "source": "metadata", "target": "metadata" }
    ]
  }'

# Response: { "exportId": "...", "status": "pending" }

# Download the export
curl http://localhost:8080/exports/{exportId}/download -o export.csv
```

### Export as compressed JSON
```bash
curl -X POST http://localhost:8080/exports \
  -H "Content-Type: application/json" \
  -d '{
    "format": "json",
    "columns": [
      { "source": "id", "target": "record_id" },
      { "source": "name", "target": "product_name" },
      { "source": "value", "target": "price" }
    ],
    "compression": "gzip"
  }'

# Download compressed file
curl http://localhost:8080/exports/{exportId}/download -o export.json.gz
gunzip export.json.gz
```

### Export as Parquet
```bash
curl -X POST http://localhost:8080/exports \
  -H "Content-Type: application/json" \
  -d '{
    "format": "parquet",
    "columns": [
      { "source": "id", "target": "id" },
      { "source": "name", "target": "name" },
      { "source": "value", "target": "value" },
      { "source": "metadata", "target": "metadata" }
    ]
  }'

# Download Parquet file
curl http://localhost:8080/exports/{exportId}/download -o export.parquet

# Verify with Python
python -c "import pyarrow.parquet as pq; print(pq.read_table('export.parquet').num_rows)"
```

## Performance Characteristics

Expected performance characteristics (actual results may vary based on hardware):

| Format | Relative Size | Relative Speed | Notes |
|--------|---------------|----------------|-------|
| CSV | Medium | Fast | Row-oriented, simple parsing |
| JSON | Large | Medium | Verbose but human-readable |
| XML | Largest | Slowest | Most verbose, nested structure |
| Parquet | Smallest | Variable | Columnar with Snappy compression |

## Development

### Local Development (without Docker)

```bash
# Install dependencies
npm install

# Start PostgreSQL
docker-compose up db -d

# Run the application
npm run dev
```

### Running Tests

```bash
npm test
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| DATABASE_URL | - | PostgreSQL connection string |
| PORT | 8080 | HTTP server port |
| NODE_ENV | development | Environment mode |
| BATCH_SIZE | 10000 | Rows per batch for streaming |
| TEMP_DIR | /tmp/exports | Temporary directory for Parquet files |

## Troubleshooting

### Application runs out of memory
- Ensure streaming is properly implemented
- Check that batch size is not too large
- Verify cursor-based fetching is working

### Database seeding fails
- Ensure PostgreSQL has enough memory allocated
- Check disk space availability
- Review PostgreSQL logs: `docker-compose logs db`

### Export hangs or is slow
- Check database connection pool settings
- Monitor network I/O
- Review application logs: `docker-compose logs app`

## License

MIT
