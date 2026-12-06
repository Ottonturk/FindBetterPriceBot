import pg from 'pg';
import { config } from '../config/env.js';

const { Pool } = pg;

export const pool = config.databaseUrl
  ? new Pool({ connectionString: config.databaseUrl })
  : null;

export async function initDb() {
  if (!pool) {
    console.log('DATABASE_URL not set. Running without PostgreSQL.');
    return false;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS partner_clicks (
      id SERIAL PRIMARY KEY,
      provider VARCHAR(32) NOT NULL,
      telegram_id BIGINT,
      telegram_username TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pilgrim_requests (
      id SERIAL PRIMARY KEY,
      telegram_id BIGINT,
      telegram_username TEXT,
      trip_type VARCHAR(16) NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      date_depart TEXT NOT NULL,
      date_return TEXT,
      passengers INT NOT NULL DEFAULT 1,
      status VARCHAR(32) NOT NULL DEFAULT 'demo_saved',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_favorites (
      id SERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL,
      item_type VARCHAR(16) NOT NULL,
      item_code VARCHAR(32) NOT NULL,
      notify_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      last_known_status VARCHAR(32),
      last_checked_at TIMESTAMPTZ,
      missed_checks INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (telegram_id, item_type, item_code)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_daily_usage (
      telegram_id BIGINT NOT NULL,
      usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
      requests_count INT NOT NULL DEFAULT 0,
      PRIMARY KEY (telegram_id, usage_date)
    );
  `);

  await pool.query(`
    ALTER TABLE user_favorites
      ADD COLUMN IF NOT EXISTS notify_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS last_known_status VARCHAR(32),
      ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS missed_checks INT NOT NULL DEFAULT 0;
  `);

  console.log('PostgreSQL tables verified/initialized');
  return true;
}
