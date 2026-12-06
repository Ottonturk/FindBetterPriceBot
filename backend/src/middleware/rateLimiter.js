import { pool } from '../db/postgres.js';
import { config } from '../config/env.js';

const minuteWindows = new Map();

export async function flightsRateLimiter(req, res, next) {
  const rawUserId = req.header('X-Telegram-User-Id');
  if (!rawUserId) {
    return next();
  }

  const userId = Number(rawUserId);
  if (!Number.isFinite(userId) || userId <= 0) {
    return next();
  }

  // Администраторы освобождены от лимитов
  if (config.adminIds.includes(userId)) {
    return next();
  }

  // 1. Защита от флуда: не более N запросов в минуту
  const now = Date.now();
  const windowStart = now - 60 * 1000;
  const timestamps = (minuteWindows.get(userId) || []).filter((ts) => ts > windowStart);

  if (timestamps.length >= config.rateLimit.perMinute) {
    return res.status(429).json({
      error: 'Too many requests',
      details: 'Слишком частые запросы (лимит: ' + config.rateLimit.perMinute + ' в минуту). Подождите немного.'
    });
  }
  timestamps.push(now);
  minuteWindows.set(userId, timestamps);

  // 2. Дневная квота в PostgreSQL (если БД подключена)
  if (pool) {
    try {
      const result = await pool.query(
        `INSERT INTO user_daily_usage (telegram_id, usage_date, requests_count)
         VALUES ($1, CURRENT_DATE, 1)
         ON CONFLICT (telegram_id, usage_date)
         DO UPDATE SET requests_count = user_daily_usage.requests_count + 1
         RETURNING requests_count`,
        [userId]
      );

      const count = result.rows.at(0)?.requests_count || 1;
      if (count > config.rateLimit.perDay) {
        return res.status(429).json({
          error: 'Daily quota exceeded',
          details: 'Вы исчерпали дневной лимит запросов (' + config.rateLimit.perDay + ' в сутки). Попробуйте снова завтра!'
        });
      }
    } catch (err) {
      console.error('Rate limiter DB error:', err.message);
    }
  }

  return next();
}
