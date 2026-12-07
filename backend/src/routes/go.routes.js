import { Router } from 'express';
import { redis } from '../db/redis.js';
import { pool } from '../db/pool.js';

const router = Router();

router.get('/:token', async (req, res) => {
  try {
    const raw = await redis.get(`go:${req.params.token}`);
    if (!raw) {
      return res.status(404).send('Ссылка устарела. Повторите поиск в боте @FindBetterPrice_bot');
    }
    const payload = JSON.parse(raw);

    if (pool) {
      pool
        .query(
          `INSERT INTO partner_clicks (telegram_id, marketplace, external_id, product_title, price_rub)
           VALUES ($1, $2, $3, $4, $5)`,
          [payload.telegramId, payload.marketplace, payload.externalId, payload.title, payload.priceRub]
        )
        .catch((e) => console.error('Click log error:', e.message));
    }

    return res.redirect(302, payload.affiliateUrl);
  } catch (err) {
    console.error('Redirect error:', err);
    return res.status(500).send('Ошибка перенаправления');
  }
});

export default router;
