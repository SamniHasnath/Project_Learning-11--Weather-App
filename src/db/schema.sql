-- Run this once against your database:
--   docker compose up -d
--   docker exec -i weather-app-db psql -U weather_app -d weather_app < src/db/schema.sql

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled'));

-- Account-level preferences (theme/temperature-unit stay client-side in
-- localStorage, same as everywhere else in the app, so they're not here).
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_city TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS use_geo_on_open BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS save_history BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_alerts BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_daily BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_severe BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS search_history (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city        TEXT NOT NULL,
    country     TEXT,
    temp        INTEGER,
    icon        TEXT,
    searched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_search_history_user_id ON search_history(user_id);
CREATE INDEX IF NOT EXISTS idx_search_history_city ON search_history(city);

CREATE TABLE IF NOT EXISTS favorite_cities (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city       TEXT NOT NULL,
    country    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, city)
);

CREATE INDEX IF NOT EXISTS idx_favorite_cities_user_id ON favorite_cities(user_id);

-- The "session" table is created automatically by connect-pg-simple on
-- first run (createTableIfMissing: true in src/app.js), so it isn't defined
-- here.

CREATE TABLE IF NOT EXISTS activity_log (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action     TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_log_created_at ON activity_log(created_at);

CREATE TABLE IF NOT EXISTS api_requests (
    id          SERIAL PRIMARY KEY,
    endpoint    TEXT NOT NULL,
    success     BOOLEAN NOT NULL,
    duration_ms INTEGER NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_requests_created_at ON api_requests(created_at);

CREATE TABLE IF NOT EXISTS site_settings (
    id               SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    site_name        TEXT NOT NULL DEFAULT 'WeatherView',
    maintenance_mode BOOLEAN NOT NULL DEFAULT false
);

INSERT INTO site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
