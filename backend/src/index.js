import express from 'express';
import { config } from './config/env.js';
import { initDb } from './db/postgres.js';
import { startFlightNotifier } from './workers/flightNotifier.js';
import { flightsRateLimiter } from './middleware/rateLimiter.js';
import flightsRouter from './routes/flights.routes.js';
import ticketsRouter from './routes/tickets.routes.js';
import usersRouter from './routes/users.routes.js';

const app = express();
app.use(express.json());

let dbConnected = false;

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'backend',
    dbConnected,
    fr24Configured: Boolean(config.fr24.token && config.fr24.token !== 'your_fr24_token_here'),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/v1/info', (req, res) => {
  res.json({
    version: 'v1',
    message: 'API ready for Web and Telegram clients',
    endpoints: [
      '/api/health',
      '/api/v1/info',
      '/api/v1/flights/airports/:code',
      '/api/v1/flights/live',
      '/api/v1/tickets/go/:provider',
      '/api/v1/tickets/pilgrim',
      '/api/v1/users/:telegramId/profile'
    ]
  });
});

app.use('/api/v1/flights', flightsRateLimiter, flightsRouter);
app.use('/api/v1/tickets', ticketsRouter);
app.use('/api/v1/users', usersRouter);

async function start() {
  try {
    dbConnected = await initDb();
  } catch (err) {
    console.error('Database initialization failed:', err.message);
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log('Backend API listening on port ' + config.port);
    if (dbConnected) {
      startFlightNotifier();
    }
  });
}

start();
