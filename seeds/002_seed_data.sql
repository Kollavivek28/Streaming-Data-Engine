-- Data seeding script
-- This populates the records table with 10,000,000 rows of mock data
-- Run this only once on a fresh database

-- Check if already seeded
DO $$
BEGIN
    IF (SELECT COUNT(*) FROM records) >= 10000000 THEN
        RAISE NOTICE 'Database already seeded with 10M+ rows. Skipping.';
        RETURN;
    END IF;
    
    -- Truncate if partial data exists
    TRUNCATE TABLE records RESTART IDENTITY;
    
    RAISE NOTICE 'Starting data seed of 10,000,000 rows...';
END $$;

-- Insert 10 million rows using generate_series for high performance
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
FROM generate_series(1, 10000000) as gs
WHERE (SELECT COUNT(*) FROM records) < 10000000;

-- Analyze the table for query optimization
ANALYZE records;
