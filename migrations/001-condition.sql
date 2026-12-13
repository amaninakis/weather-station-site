-- Run once on a database created before the weather-condition update:
--   npx wrangler d1 execute weather-station --remote --file=./migrate-1.sql
ALTER TABLE readings ADD COLUMN cond TEXT;
CREATE TABLE IF NOT EXISTS forecast (id INTEGER PRIMARY KEY, ts INTEGER, data TEXT);
