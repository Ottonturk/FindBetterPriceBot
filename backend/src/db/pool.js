import pg from 'pg';
const { Pool } = pg;

const dbUrl = process.env.DATABASE_URL;
export const pool = dbUrl ? new Pool({ connectionString: dbUrl }) : null;

export async function initDb() {
  if (!pool) {
    console.warn('DATABASE_URL is empty — running without PostgreSQL');
    return;
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      telegram_id BIGINT PRIMARY KEY,
      username VARCHAR(255),
      region VARCHAR(10) DEFAULT 'RU',
      default_sort VARCHAR(32) DEFAULT 'smart_score',
      only_official BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );

    ALTER TABLE users ADD COLUMN IF NOT EXISTS region VARCHAR(10) DEFAULT 'RU';

    CREATE TABLE IF NOT EXISTS partner_clicks (
      id SERIAL PRIMARY KEY,
      telegram_id BIGINT,
      marketplace VARCHAR(32) NOT NULL,
      external_id VARCHAR(128) NOT NULL,
      product_title TEXT,
      price_rub NUMERIC(12, 2),
      clicked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_daily_usage (
      telegram_id BIGINT NOT NULL,
      usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
      requests_count INT NOT NULL DEFAULT 1,
      PRIMARY KEY (telegram_id, usage_date)
    );

    CREATE INDEX IF NOT EXISTS idx_partner_clicks_marketplace ON partner_clicks(marketplace);
    CREATE INDEX IF NOT EXISTS idx_partner_clicks_clicked_at ON partner_clicks(clicked_at);
  `);
}

export async function checkDb() {
  if (!pool) return false;
  const res = await pool.query('SELECT 1 AS ok');
  return res.rows[0]?.ok === 1;
}
