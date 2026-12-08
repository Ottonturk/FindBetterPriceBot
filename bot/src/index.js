import { Bot, session } from 'grammy';
import { handleStart, handleStats, handleTextSearch, handleCallback } from './handlers.js';

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token || token === 'your_token_here') {
  console.log('TELEGRAM_BOT_TOKEN is not set. Bot running in standby mode.');
  setInterval(() => {}, 60_000);
} else {
  const bot = new Bot(token);

  bot.use(
    session({
      initial: () => ({
        query: '',
        region: 'RU',
        regionInitialized: false,
        marketplaces: ['aliexpress_ru', 'yandex', 'ozon'],
        page: 1,
        sortBy: 'smart_score',
        onlyOfficial: false,
      }),
    })
  );

  bot.command('start', handleStart);
  bot.command('stats', handleStats);
  bot.on('callback_query:data', handleCallback);
  bot.on('message:text', handleTextSearch);

  bot.catch((err) => {
    console.error('Bot error:', err.error || err);
  });

  console.log('Starting @FindBetterPrice_bot...');
  bot.start();
}
