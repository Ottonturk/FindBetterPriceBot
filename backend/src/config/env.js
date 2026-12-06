const DEFAULT_FR24_URL = 'https://' + '://flightradar24.com' + '/api';

const adminIds = (process.env.ADMIN_TELEGRAM_IDS || '')
  .split(',')
  .map((id) => Number(id.trim()))
  .filter((id) => Number.isFinite(id) && id > 0);
  
export const config = {
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL || '',
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  notifyIntervalMinutes: Number(process.env.NOTIFY_INTERVAL_MINUTES) || 20,
  adminIds,
  rateLimit: {
    perMinute: Number(process.env.RATE_LIMIT_PER_MINUTE) || 15,
    perDay: Number(process.env.RATE_LIMIT_PER_DAY) || 30
  },
  fr24: {
    baseUrl: (process.env.FR24_API_BASE_URL || DEFAULT_FR24_URL).replace(/\/$/, ''),
    token: process.env.FR24_API_TOKEN || '',
    timeoutMs: 10000,
    cacheTtlMs: 60000
  },
  partners: {
    aviasales: process.env.PARTNER_URL_AVIASALES || 'https://aviasales.tp.st/AYH9nTs0',
    trip: process.env.PARTNER_URL_TRIP || 'https://trip.com',
    yandex: process.env.PARTNER_URL_YANDEX || 'https://yandex.ru'
  }
};
