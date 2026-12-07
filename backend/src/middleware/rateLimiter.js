import { pool } from '../db/pool.js';

const minuteBuckets = new Map();
const ADMIN_IDS = new Set(
  (process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
);

export async function rateLimiter(req, res, next) {
  const userId = req.header('X-Telegram-User-Id');
  if (!userId) {
    return res.status(400).json({ error: 'Missing X-Telegram-User-Id header' });
  }

  if (ADMIN_IDS.has(String(userId))) {
    return next();
  }

  const now = Date.now();
  const entry = minuteBuckets.get(userId) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  entry.count += 1;
  minuteBuckets.set(userId, entry);

  if (entry.count > 15) {
    return res.status(429).json({ error: 'Слишком много запросов. Подождите минуту.' });
  }

  if (pool) {
    try {
      const { rows } = await pool.query(
        `INSERT INTO user_daily_usage (telegram_id, usage_date, requests_count)
         VALUES ($1, CURRENT_DATE, 1)
         ON CONFLICT (telegram_id, usage_date)
         DO UPDATE SET requests_count = user_daily_usage.requests_count + 1
         RETURNING requests_count`,
        [userId]
      );
      if (rows[0].requests_count > 40) {
        return res.status(429).json({ error: 'Дневной лимит поиска исчерпан (40/день).' });
      }
    } catch (err) {
      console.error('RateLimiter DB error:', err.message);
    }
  }

  next();
}
