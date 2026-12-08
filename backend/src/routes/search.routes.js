import { Router } from 'express';
import crypto from 'crypto';
import { redis } from '../db/redis.js';
import { pool } from '../db/pool.js';
import { searchAliExpressRu } from '../adapters/aliexpressRuAdapter.js';
import { searchAliExpressGlobal } from '../adapters/aliexpressGlobalAdapter.js';
import { rankProducts } from '../services/rankingService.js';
import { rateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/', rateLimiter, async (req, res) => {
  const userId = req.header('X-Telegram-User-Id');
  const {
    query,
    region = 'RU',
    sortBy = 'smart_score',
    onlyOfficial = false,
    page = 1,
    pageSize = 4,
  } = req.body;

  if (!query || String(query).trim().length < 2) {
    return res.status(400).json({ error: 'Введите название товара (минимум 2 символа).' });
  }

  const safeRegion = region === 'GLOBAL' ? 'GLOBAL' : 'RU';
  const cleanQuery = String(query).trim().toLowerCase();
  const cacheKey = `search:v2:${safeRegion}:${cleanQuery}`;

  if (pool) {
    pool
      .query(
        `INSERT INTO users (telegram_id, region) VALUES ($1, $2)
         ON CONFLICT (telegram_id) DO UPDATE SET region = EXCLUDED.region`,
        [userId, safeRegion]
      )
      .catch(() => {});
  }

  try {
    let rawProducts = null;
    const cached = await redis.get(cacheKey);
    if (cached) {
      rawProducts = JSON.parse(cached);
    } else {
      rawProducts =
        safeRegion === 'GLOBAL'
          ? await searchAliExpressGlobal(cleanQuery, 20)
          : await searchAliExpressRu(cleanQuery, 20);

      if (rawProducts.length > 0) {
        await redis.setEx(cacheKey, 900, JSON.stringify(rawProducts));
      }
    }

    const ranked = rankProducts(rawProducts, { sortBy, onlyOfficial });
    const total = ranked.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, Number(page)), totalPages);
    const slice = ranked.slice((safePage - 1) * pageSize, safePage * pageSize);

    const domain = (process.env.DOMAIN_NAME || 'http://localhost:8081').replace(/\/$/, '');

    const items = await Promise.all(
      slice.map(async (item) => {
        const token = crypto.randomBytes(6).toString('hex');
        await redis.setEx(
          `go:${token}`,
          86400,
          JSON.stringify({
            telegramId: userId,
            marketplace: item.marketplace,
            externalId: item.externalId,
            title: item.title,
            priceRub: item.priceRub,
            affiliateUrl: item.affiliateUrl,
          })
        );
        return {
          ...item,
          redirectUrl: `${domain}/go/${token}`,
        };
      })
    );

    res.json({
      query: cleanQuery,
      region: safeRegion,
      page: safePage,
      totalPages,
      totalItems: total,
      items,
    });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Ошибка при поиске товаров. Попробуйте позже.' });
  }
});

export default router;
