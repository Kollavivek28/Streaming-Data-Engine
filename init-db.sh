#!/bin/bash
set -e

echo "================================================"
echo "Starting database initialization..."
echo "================================================"

# Create the records table if it doesn't exist
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    -- Create the records table with required schema
    CREATE TABLE IF NOT EXISTS records (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        name VARCHAR(255) NOT NULL,
        value DECIMAL(18, 4) NOT NULL,
        metadata JSONB NOT NULL
    );

    -- Create index for better query performance
    CREATE INDEX IF NOT EXISTS idx_records_created_at ON records(created_at);
    CREATE INDEX IF NOT EXISTS idx_records_metadata ON records USING GIN(metadata);
EOSQL

echo "Table schema created successfully."

# Check if data already exists (idempotent seeding)
EXISTING_COUNT=$(psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -c "SELECT COUNT(*) FROM records;")
EXISTING_COUNT=$(echo $EXISTING_COUNT | tr -d ' ')

if [ "$EXISTING_COUNT" -ge "10000000" ]; then
    echo "Database already contains $EXISTING_COUNT rows. Skipping seeding."
    exit 0
fi

echo "================================================"
echo "Seeding database with 10,000,000 rows..."
echo "This may take several minutes..."
echo "================================================"

# Seed the database with 10 million rows using efficient batch inserts
# Using generate_series for high-performance bulk insert
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    -- Truncate if partial data exists
    TRUNCATE TABLE records RESTART IDENTITY;
    
    -- Disable indexes temporarily for faster inserts
    SET maintenance_work_mem = '256MB';
    
    -- Insert 10 million rows in batches using generate_series
    -- This is much faster than individual inserts
    INSERT INTO records (created_at, name, value, metadata)
    SELECT 
        NOW() - (random() * INTERVAL '365 days') as created_at,
        'record_' || gs || '_' || substr(md5(random()::text), 1, 8) as name,
        (random() * 10000)::decimal(18,4) as value,
        jsonb_build_object(
            'category', (ARRAY['electronics', 'clothing', 'food', 'books', 'sports', 'home', 'automotive', 'health', 'toys', 'garden'])[floor(random() * 10 + 1)],
            'tags', jsonb_build_array(
                (ARRAY['sale', 'new', 'popular', 'limited', 'exclusive'])[floor(random() * 5 + 1)],
                (ARRAY['featured', 'trending', 'discount', 'premium', 'budget'])[floor(random() * 5 + 1)]
            ),
            'attributes', jsonb_build_object(
                'color', (ARRAY['red', 'blue', 'green', 'yellow', 'black', 'white', 'orange', 'purple'])[floor(random() * 8 + 1)],
                'size', (ARRAY['XS', 'S', 'M', 'L', 'XL', 'XXL'])[floor(random() * 6 + 1)],
                'weight', (random() * 100)::decimal(10,2),
                'dimensions', jsonb_build_object(
                    'length', (random() * 50 + 1)::decimal(10,2),
                    'width', (random() * 50 + 1)::decimal(10,2),
                    'height', (random() * 50 + 1)::decimal(10,2)
                )
            ),
            'pricing', jsonb_build_object(
                'cost', (random() * 500)::decimal(10,2),
                'margin', (random() * 0.5)::decimal(5,4),
                'currency', (ARRAY['USD', 'EUR', 'GBP', 'JPY', 'CAD'])[floor(random() * 5 + 1)]
            ),
            'inventory', jsonb_build_object(
                'quantity', floor(random() * 1000),
                'warehouse', (ARRAY['WH-EAST', 'WH-WEST', 'WH-NORTH', 'WH-SOUTH', 'WH-CENTRAL'])[floor(random() * 5 + 1)],
                'reorder_point', floor(random() * 100)
            )
        ) as metadata
    FROM generate_series(1, 10000000) as gs;

    -- Re-analyze the table for query optimization
    ANALYZE records;
EOSQL

echo "================================================"
echo "Database seeding completed successfully!"
echo "================================================"

# Verify the count
FINAL_COUNT=$(psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -t -c "SELECT COUNT(*) FROM records;")
echo "Total records inserted: $FINAL_COUNT"
