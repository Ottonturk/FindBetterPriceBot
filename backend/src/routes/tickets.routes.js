import { Router } from 'express';
import { pool } from '../db/postgres.js';
import { config } from '../config/env.js';

const router = Router();

// GET /api/v1/tickets/go/:provider?tg_id=123&username=user
// Записывает переход в БД и делает 302 редирект на партнёрскую ссылку
router.get('/go/:provider', async (req, res) => {
  const provider = req.params.provider.toLowerCase();
  const targetUrl = config.partners[provider];

  if (!targetUrl) {
    return res.status(404).json({ error: 'Unknown ticket provider' });
  }

  const tgId = req.query.tg_id ? Number(req.query.tg_id) : null;
  const username = req.query.username ? String(req.query.username) : null;

  if (pool) {
    try {
      await pool.query(
        'INSERT INTO partner_clicks (provider, telegram_id, telegram_username) VALUES ($1, $2, $3)',
        [provider, Number.isFinite(tgId) ? tgId : null, username]
      );
    } catch (err) {
      console.error('Failed to log partner click:', err.message);
    }
  }

  return res.redirect(302, targetUrl);
});

// POST /api/v1/tickets/pilgrim
// Сохраняет демо-заявку пользователя в таблицу pilgrim_requests
router.post('/pilgrim', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }

  const { telegramId, telegramUsername, tripType, origin, destination, dateDepart, dateReturn, passengers } = req.body || {};

  if (!tripType || !origin || !destination || !dateDepart) {
    return res.status(400).json({
      error: 'Validation error',
      details: 'Fields tripType, origin, destination, dateDepart are required'
    });
  }

  const cleanPassengers = Number(passengers) || 1;

  try {
    const result = await pool.query(
      `INSERT INTO pilgrim_requests
        (telegram_id, telegram_username, trip_type, origin, destination, date_depart, date_return, passengers)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, created_at`,
      [
        telegramId || null,
        telegramUsername || null,
        tripType,
        String(origin).trim(),
        String(destination).trim(),
        String(dateDepart).trim(),
        dateReturn ? String(dateReturn).trim() : null,
        cleanPassengers
      ]
    );

    return res.status(201).json({
      status: 'saved',
      id: result.rows.id,
      createdAt: result.rows.created_at
    });
  } catch (err) {
    console.error('Failed to save pilgrim request:', err);
    return res.status(500).json({ error: 'Failed to save request' });
  }
});

// GET /api/v1/tickets/stats (расширенная сводка для админ-команды /stats)
router.get('/stats', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }
  try {
    const clicksRes = await pool.query(
      'SELECT provider, COUNT(*)::int AS count FROM partner_clicks GROUP BY provider ORDER BY count DESC'
    );
    const totalRequestsRes = await pool.query(
      'SELECT COUNT(*)::int AS count FROM pilgrim_requests'
    );
    const recentRequestsRes = await pool.query(
      `SELECT id, telegram_username, trip_type, origin, destination, date_depart, date_return, passengers, created_at
       FROM pilgrim_requests
       ORDER BY id DESC
       LIMIT 5`
    );

    res.json({
      partnerClicks: clicksRes.rows,
      pilgrimTotalCount: totalRequestsRes.rows[0].count,
      recentPilgrimRequests: recentRequestsRes.rows
    });
  } catch (err) {
    console.error('Failed to load ticket stats:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


export default router;
