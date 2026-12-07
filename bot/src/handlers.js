import { searchProducts, getHealth, getAdminStats } from './backendClient.js';
import { buildSearchKeyboard } from './keyboards.js';

const SORT_NAMES = {
  smart_score: '🔥 Оптимальный выбор',
  price_asc: '💰 Сначала дешевле',
  rating_desc: '⭐ По высокому рейтингу',
  reviews_desc: '💬 По количеству отзывов',
  newest: '🆕 Новинки',
};

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatProductList(data, sessionState) {
  const { query, page, totalPages, totalItems, items } = data;
  const sortLabel = SORT_NAMES[sessionState.sortBy] || SORT_NAMES.smart_score;

  if (!items || items.length === 0) {
    return (
      `🔍 По запросу <b>«${escapeHtml(query)}»</b> ничего не найдено.\n` +
      `Попробуйте изменить запрос или отключить фильтр «Только официальные».`
    );
  }

  const lines = [
    `🛒 <b>Результаты по запросу:</b> «${escapeHtml(query)}»`,
    `📊 Сортировка: ${sortLabel} | Найдено: <b>${totalItems}</b>`,
    '',
  ];

  items.forEach((item, index) => {
    const num = (page - 1) * 4 + index + 1;
    const badge = item.isOfficialStore ? ' ✅ <i>Official</i>' : '';
    const price = Number(item.priceRub).toLocaleString('ru-RU');
    lines.push(
      `<b>${num}. ${escapeHtml(item.title)}</b>\n` +
        `💵 <b>${price} ₽</b> | ⭐ ${item.rating.toFixed(1)} (${item.reviewsCount} отз.)\n` +
        `🏪 ${escapeHtml(item.sellerName)}${badge} • [AliExpress]\n` +
        `👉 <a href="${item.redirectUrl}">Перейти к товару</a>\n`
    );
  });

  lines.push(`<i>Страница ${page} из ${totalPages}</i>`);
  return lines.join('\n');
}

async function sendMediaPreview(ctx, items) {
  const withPhotos = items.filter((i) => i.imageUrl).slice(0, 3);
  if (withPhotos.length === 0) return;

  try {
    const media = withPhotos.map((item, idx) => ({
      type: 'photo',
      media: item.imageUrl,
      caption:
        idx === 0
          ? `📸 Топ-${withPhotos.length} товаров на странице:\n1. ${item.title.slice(0, 80)} — ${Number(item.priceRub).toLocaleString('ru-RU')} ₽`
          : `${idx + 1}. ${item.title.slice(0, 80)} — ${Number(item.priceRub).toLocaleString('ru-RU')} ₽`,
    }));
    await ctx.replyWithMediaGroup(media);
  } catch (err) {
    // Если внешняя картинка маркетплейса временно недоступна для Telegram, не ломаем выдачу списка
    console.warn('MediaGroup preview skipped:', err.message);
  }
}

export async function handleStart(ctx) {
  let statusLine = '';
  try {
    const health = await getHealth(ctx.from.id);
    statusLine = `\n\n<i>Статус системы: Backend ${health.status} | БД: ${health.db ? 'OK' : 'ошибка'} | Кэш: ${health.redis ? 'OK' : 'ошибка'}</i>`;
  } catch {
    statusLine = '\n\n<i>⚠️ Сервер поиска временно недоступен</i>';
  }

  await ctx.reply(
    `👋 Привет! Я <b>@FindBetterPrice_bot</b> — помогу найти лучшие цены и проверенных продавцов на маркетплейсах (сейчас подключен <b>AliExpress</b>).\n\n` +
      `🔎 <b>Просто напишите название товара</b>, который хотите найти (например: <code>беспроводные наушники</code> или <code>механическая клавиатура</code>).` +
      statusLine,
    { parse_mode: 'HTML' }
  );
}

export async function handleStats(ctx) {
  try {
    const stats = await getAdminStats(ctx.from.id);
    const clicksText =
      stats.clicksByMarketplace.length > 0
        ? stats.clicksByMarketplace.map((c) => `• ${c.marketplace}: <b>${c.clicks}</b>`).join('\n')
        : '• Пока нет переходов';

    await ctx.reply(
      `📈 <b>Статистика @FindBetterPrice_bot</b>\n\n` +
        `👥 Всего пользователей: <b>${stats.totalUsers}</b>\n` +
        `🖱 Переходы по партнерским ссылкам:\n${clicksText}`,
      { parse_mode: 'HTML' }
    );
  } catch (err) {
    await ctx.reply(`⛔ ${err.message}`);
  }
}

export async function handleTextSearch(ctx) {
  const query = ctx.message?.text?.trim();
  if (!query || query.startsWith('/')) return;

  ctx.session.query = query;
  ctx.session.page = 1;

  const waitMsg = await ctx.reply('🔎 Ищу лучшие предложения на AliExpress...');

  try {
    const data = await searchProducts(ctx.from.id, {
      query: ctx.session.query,
      sortBy: ctx.session.sortBy,
      onlyOfficial: ctx.session.onlyOfficial,
      page: 1,
      pageSize: 4,
    });

    await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});

    if (data.items.length > 0) {
      await sendMediaPreview(ctx, data.items);
    }

    const text = formatProductList(data, ctx.session);
    const keyboard = buildSearchKeyboard({
      page: data.page,
      totalPages: data.totalPages,
      sortBy: ctx.session.sortBy,
      onlyOfficial: ctx.session.onlyOfficial,
    });

    await ctx.reply(text, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: keyboard,
    });
  } catch (err) {
    await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});
    await ctx.reply(`⚠️ ${err.message}`);
  }
}

export async function handleCallback(ctx) {
  const action = ctx.callbackQuery?.data;
  if (!action || action === 'noop') {
    return ctx.answerCallbackQuery();
  }

  if (!ctx.session.query) {
    return ctx.answerCallbackQuery({
      text: 'Сессия устарела. Введите название товара заново.',
      show_alert: true,
    });
  }

  if (action.startsWith('sort:')) {
    ctx.session.sortBy = action.split(':')[1];
    ctx.session.page = 1;
  } else if (action === 'toggle:official') {
    ctx.session.onlyOfficial = !ctx.session.onlyOfficial;
    ctx.session.page = 1;
  } else if (action.startsWith('page:')) {
    ctx.session.page = Number(action.split(':')[1]) || 1;
  }

  try {
    const data = await searchProducts(ctx.from.id, {
      query: ctx.session.query,
      sortBy: ctx.session.sortBy,
      onlyOfficial: ctx.session.onlyOfficial,
      page: ctx.session.page,
      pageSize: 4,
    });

    const text = formatProductList(data, ctx.session);
    const keyboard = buildSearchKeyboard({
      page: data.page,
      totalPages: data.totalPages,
      sortBy: ctx.session.sortBy,
      onlyOfficial: ctx.session.onlyOfficial,
    });

    await ctx.editMessageText(text, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: keyboard,
    });
    await ctx.answerCallbackQuery();
  } catch (err) {
    await ctx.answerCallbackQuery({ text: err.message, show_alert: true });
  }
}
