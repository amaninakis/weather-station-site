-- Weather station site: D1 database schema.
-- Run once:  npx wrangler d1 execute weather-station --remote --file=./schema.sql

-- Raw record, one row per minute (unix seconds, rounded to the minute).
CREATE TABLE IF NOT EXISTS readings (
  ts INTEGER PRIMARY KEY,
  temp REAL, feels REAL, dew REAL, rh REAL, press REAL,
  wind REAL, gust REAL, wdir REAL,
  rain_rate REAL, rain_day REAL,
  uv REAL, lux REAL,
  forecast TEXT,
  cond TEXT                        -- current condition from the weather entity (sunny, rainy, ...)
);

-- Hourly rollup used for charts: for each measurement a count, sum, min and max.
CREATE TABLE IF NOT EXISTS hourly (
  hour INTEGER PRIMARY KEY,         -- unix seconds at the start of the hour
  rain_day_max REAL,
  temp_n INTEGER DEFAULT 0, temp_sum REAL, temp_min REAL, temp_max REAL,
  feels_n INTEGER DEFAULT 0, feels_sum REAL, feels_min REAL, feels_max REAL,
  dew_n INTEGER DEFAULT 0, dew_sum REAL, dew_min REAL, dew_max REAL,
  rh_n INTEGER DEFAULT 0, rh_sum REAL, rh_min REAL, rh_max REAL,
  press_n INTEGER DEFAULT 0, press_sum REAL, press_min REAL, press_max REAL,
  wind_n INTEGER DEFAULT 0, wind_sum REAL, wind_min REAL, wind_max REAL,
  gust_n INTEGER DEFAULT 0, gust_sum REAL, gust_min REAL, gust_max REAL,
  uv_n INTEGER DEFAULT 0, uv_sum REAL, uv_min REAL, uv_max REAL,
  lux_n INTEGER DEFAULT 0, lux_sum REAL, lux_min REAL, lux_max REAL
);

-- Daily rollup (days in the station's time zone): extremes with the time they happened, rain, mean temperature.
CREATE TABLE IF NOT EXISTS daily (
  day TEXT PRIMARY KEY,             -- YYYY-MM-DD
  temp_n INTEGER DEFAULT 0, temp_sum REAL,
  rain_day REAL,
  temp_max REAL, temp_max_ts INTEGER, temp_min REAL, temp_min_ts INTEGER,
  dew_max REAL, dew_max_ts INTEGER, dew_min REAL, dew_min_ts INTEGER,
  rh_max REAL, rh_max_ts INTEGER, rh_min REAL, rh_min_ts INTEGER,
  press_max REAL, press_max_ts INTEGER, press_min REAL, press_min_ts INTEGER,
  wind_max REAL, wind_max_ts INTEGER,
  gust_max REAL, gust_max_ts INTEGER,
  rr_max REAL, rr_max_ts INTEGER,
  uv_max REAL, uv_max_ts INTEGER,
  lux_max REAL, lux_max_ts INTEGER
);

-- Latest hourly and daily forecast, replaced on every push (single row, id = 1).
CREATE TABLE IF NOT EXISTS forecast (
  id INTEGER PRIMARY KEY,
  ts INTEGER,
  data TEXT
);

-- Small key/value store used by scheduled pulls (last Weather Underground observation, current condition).
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT
);
