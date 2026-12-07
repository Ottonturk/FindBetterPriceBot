import express from 'express';
import { checkDb, initDb, pool } from './db/pool.js';
import { connectRedis, redis } from './db/redis.js';
import searchRoutes from './routes/search.routes.js';
import goRoutes from './routes/go.routes.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/api/health', async (_req, res) => {
  let dbOk = false;
  let redisOk = false;
  try {
    dbOk = await checkDb();
  } catch {}
  try {
    redisOk = redis.isOpen && (await redis.ping()) === 'PONG';
  } catch {}

  res.json({
    status: 'ok',
    service: 'find-better-price-backend',
    db: dbOk,
    redis: redisOk,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/v1/stats', async (req, res) => {
  const adminIds = (process.env.ADMIN_TELEGRAM_IDS || '').split(',').map((s) => s.trim());
  const userId = req.header('X-Telegram-User-Id');
  if (!adminIds.includes(String(userId))) {
    return res.status(403).json({ error: 'Доступ запрещен' });
  }

  if (!pool) {
    return res.json({ totalUsers: 0, clicksByMarketplace: [] });
  }

  const usersRes = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  const clicksRes = await pool.query(
    'SELECT marketplace, COUNT(*)::int AS clicks FROM partner_clicks GROUP BY marketplace'
  );
  res.json({
    totalUsers: usersRes.rows[0].count,
    clicksByMarketplace: clicksRes.rows,
  });
});

app.use('/api/v1/search', searchRoutes);
app.use('/go', goRoutes);

await initDb();
await connectRedis();
app.listen(PORT, '0.0.0.0', () => {
  console.log(`FindBetterPrice backend listening on port ${PORT}`);
});
