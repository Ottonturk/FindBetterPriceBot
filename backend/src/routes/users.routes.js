import { Router } from 'express';
import { pool } from '../db/postgres.js';

const router = Router();

// GET /api/v1/users/:telegramId/profile
router.get('/:telegramId/profile', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }

  const telegramId = Number(req.params.telegramId);
  if (!Number.isFinite(telegramId) || telegramId <= 0) {
    return res.status(400).json({ error: 'Invalid telegramId' });
  }

  try {
    const favRes = await pool.query(
      `SELECT id, item_type, item_code, notify_enabled, last_known_status, created_at
       FROM user_favorites
       WHERE telegram_id = $1
       ORDER BY id DESC
       LIMIT 15`,
      [telegramId]
    );

    const reqRes = await pool.query(
      `SELECT id, trip_type, origin, destination, date_depart, date_return, passengers, created_at
       FROM pilgrim_requests
       WHERE telegram_id = $1
       ORDER BY id DESC
       LIMIT 5`,
      [telegramId]
    );

    res.json({
      telegramId,
      favorites: favRes.rows,
      pilgrimRequests: reqRes.rows
    });
  } catch (err) {
    console.error('Failed to load user profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/v1/users/:telegramId/favorites
router.post('/:telegramId/favorites', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }

  const telegramId = Number(req.params.telegramId);
  const { itemType, itemCode } = req.body || {};

  if (!Number.isFinite(telegramId) || telegramId <= 0 || !itemType || !itemCode) {
    return res.status(400).json({
      error: 'Validation error',
      details: 'Valid telegramId, itemType, and itemCode are required'
    });
  }

  const cleanType = String(itemType).trim().toLowerCase();
  const cleanCode = String(itemCode).trim().toUpperCase();

  if (!['flight', 'airport'].includes(cleanType)) {
    return res.status(400).json({ error: 'itemType must be flight or airport' });
  }

  try {
    const countRes = await pool.query(
      'SELECT COUNT(*)::int AS count FROM user_favorites WHERE telegram_id = $1',
      [telegramId]
    );
    if (countRes.rows[0].count >= 15) {
      return res.status(400).json({ error: 'Достигнут лимит избранного (максимум 15 записей).' });
    }

    const result = await pool.query(
      `INSERT INTO user_favorites (telegram_id, item_type, item_code, notify_enabled)
       VALUES ($1, $2, $3, TRUE)
       ON CONFLICT (telegram_id, item_type, item_code) DO UPDATE SET item_code = EXCLUDED.item_code
       RETURNING id, item_type, item_code, notify_enabled`,
      [telegramId, cleanType, cleanCode]
    );

    res.status(201).json({ status: 'saved', favorite: result.rows[0] });
  } catch (err) {
    console.error('Failed to add favorite:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/v1/users/:telegramId/favorites/:favoriteId/notify
router.patch('/:telegramId/favorites/:favoriteId/notify', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }

  const telegramId = Number(req.params.telegramId);
  const favoriteId = Number(req.params.favoriteId);

  if (!Number.isFinite(telegramId) || !Number.isFinite(favoriteId)) {
    return res.status(400).json({ error: 'Invalid ID parameters' });
  }

  try {
    const result = await pool.query(
      `UPDATE user_favorites
       SET notify_enabled = NOT notify_enabled
       WHERE id = $1 AND telegram_id = $2
       RETURNING id, notify_enabled`,
      [favoriteId, telegramId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Favorite not found' });
    }

    res.json({ status: 'updated', notifyEnabled: result.rows[0].notify_enabled });
  } catch (err) {
    console.error('Failed to toggle favorite notify:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/v1/users/:telegramId/favorites/:favoriteId
router.delete('/:telegramId/favorites/:favoriteId', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }

  const telegramId = Number(req.params.telegramId);
  const favoriteId = Number(req.params.favoriteId);

  if (!Number.isFinite(telegramId) || !Number.isFinite(favoriteId)) {
    return res.status(400).json({ error: 'Invalid ID parameters' });
  }

  try {
    await pool.query(
      'DELETE FROM user_favorites WHERE id = $1 AND telegram_id = $2',
      [favoriteId, telegramId]
    );
    res.json({ status: 'deleted' });
  } catch (err) {
    console.error('Failed to delete favorite by id:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/v1/users/:telegramId/favorites/by-code/:itemType/:itemCode
router.delete('/:telegramId/favorites/by-code/:itemType/:itemCode', async (req, res) => {
  if (!pool) {
    return res.status(503).json({ error: 'Database is not configured' });
  }

  const telegramId = Number(req.params.telegramId);
  const cleanType = String(req.params.itemType).trim().toLowerCase();
  const cleanCode = String(req.params.itemCode).trim().toUpperCase();

  if (!Number.isFinite(telegramId)) {
    return res.status(400).json({ error: 'Invalid telegramId' });
  }

  try {
    await pool.query(
      'DELETE FROM user_favorites WHERE telegram_id = $1 AND item_type = $2 AND item_code = $3',
      [telegramId, cleanType, cleanCode]
    );
    res.json({ status: 'deleted' });
  } catch (err) {
    console.error('Failed to delete favorite by code:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
