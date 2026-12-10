-- PostgreSQL Extensions for Caba Business
-- Run automatically on first database initialization

-- UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Cryptographic functions (for password hashing if needed)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Full text search (for future search features)
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Additional index types
CREATE EXTENSION IF NOT EXISTS "btree_gin";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- JSONB functions (already built-in in PostgreSQL 12+)
-- No extension needed

-- Statistics
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";

-- Comments
COMMENT ON EXTENSION "uuid-ossp" IS 'Generate UUIDs for primary keys';
COMMENT ON EXTENSION "pgcrypto" IS 'Cryptographic functions';
COMMENT ON EXTENSION "pg_trgm" IS 'Trigram matching for fuzzy search';
COMMENT ON EXTENSION "btree_gin" IS 'GIN indexes for btree types';
COMMENT ON EXTENSION "btree_gist" IS 'GiST indexes for btree types';
COMMENT ON EXTENSION "pg_stat_statements" IS 'Query performance statistics';

-- Set timezone for the database
ALTER DATABASE caba SET timezone = 'Africa/Algiers';

-- Set default transaction isolation level
ALTER DATABASE caba SET default_transaction_isolation = 'read committed';

-- Configure statement timeout (prevent runaway queries)
ALTER DATABASE caba SET statement_timeout = '30s';

-- Configure idle transaction timeout
ALTER DATABASE caba SET idle_in_transaction_session_timeout = '60s';

-- Log slow queries (> 1 second)
ALTER DATABASE caba SET log_min_duration_statement = 1000;

-- Enable query plan logging for slow queries
ALTER DATABASE caba SET log_statement = 'ddl';