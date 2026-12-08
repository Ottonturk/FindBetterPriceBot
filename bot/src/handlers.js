import { searchProducts, getHealth, getAdminStats } from './backendClient.js';
import { buildSearchKeyboard, buildHomeKeyboard } from './keyboards.js';

const SORT_NAMES = {
  smart_score: '🔥 Оптимальный выбор',
  price_asc: '💰 Сначала дешевле',
  rating_desc: '⭐ По высокому рейтингу',
  reviews_desc: '💬 По количеству отзывов',
  newest: '🆕 Новинки',
};

const MARKET_LABELS = {
  aliexpress_ru: 'AliExpress RU',
  aliexpress_global: 'AliExpress Global',
  yandex: 'Яндекс Маркет',
  ozon: 'Ozon',
};

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getHomeText(region, statusLine = '') {
  const regionDesc =
    region === 'GLOBAL'
      ? '🌐 <b>Global</b> (международный поиск AliExpress)'
      : '🇷🇺 <b>РФ / СНГ</b> (AliExpress RU + Яндекс Маркет + Ozon)';

  return (
    `🏠 <b>Главное меню поиска @FindBetterPrice_bot</b>\n\n` +
    `Текущий регион: ${regionDesc}\n` +
    `🔎 <b>Напишите название товара</b> в чат или выберите быстрый пример ниже:` +
    statusLine
  );
}

function formatProductList(data, sessionState) {
  const { query, region, page, totalPages, totalItems, items } = data;
  const sortLabel = SORT_NAMES[sessionState.sortBy] || SORT_NAMES.smart_score;
  const regionBadge = region === 'GLOBAL' ? '🌐 Global' : '🇷🇺 РФ';

  if (!items || items.length === 0) {
    return (
      `🔍 По запросу <b>«${escapeHtml(query)}»</b> (${regionBadge}) ничего не найдено.\n` +
      `Попробуйте включить больше площадок, изменить запрос или отключить фильтр «Официальные».`
    );
  }

  const lines = [
    `🛒 <b>Результаты:</b> «${escapeHtml(query)}» (${regionBadge})`,
    `📊 Сортировка: ${sortLabel} | Найдено: <b>${totalItems}</b>`,
    '',
  ];

  items.forEach((item, index) => {
    const num = (page - 1) * 4 + index + 1;
    const badge = item.isOfficialStore ? ' ✅ <i>Official</i>' : '';
    const price = Number(item.priceRub).toLocaleString('ru-RU');
    const marketName = MARKET_LABELS[item.marketplace] || item.marketplace;

    lines.push(
      `<b>${num}. ${escapeHtml(item.title)}</b>\n` +
        `💵 <b>${price} ₽</b> | ⭐ ${item.rating.toFixed(1)} (${item.reviewsCount} отз.)\n` +
        `🏪 ${escapeHtml(item.sellerName)}${badge} • [<b>${marketName}</b>]\n` +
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
    console.warn('MediaGroup preview skipped:', err.message);
  }
}

async function executeNewSearch(ctx, query) {
  ctx.session.query = query;
  ctx.session.page = 1;

  const waitMsg = await ctx.reply('🔎 Сравниваю цены на маркетплейсах...');

  try {
    const data = await searchProducts(ctx.from.id, {
      query: ctx.session.query,
      region: ctx.session.region,
      marketplaces: ctx.session.marketplaces,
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
      region: ctx.session.region,
      marketplaces: ctx.session.marketplaces,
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

export async function handleStart(ctx) {
  if (!ctx.session.regionInitialized) {
    ctx.session.region = ctx.from?.language_code === 'ru' ? 'RU' : 'GLOBAL';
    ctx.session.regionInitialized = true;
  }

  let statusLine = '';
  try {
    const health = await getHealth(ctx.from.id);
    statusLine = `\n\n<i>Статус: Backend ${health.status} | БД: ${health.db ? 'OK' : 'ошибка'} | Кэш: ${health.redis ? 'OK' : 'ошибка'}</i>`;
  } catch {
    statusLine = '\n\n<i>⚠️ Сервер поиска временно недоступен</i>';
  }

  await ctx.reply(getHomeText(ctx.session.region, statusLine), {
    parse_mode: 'HTML',
    reply_markup: buildHomeKeyboard(ctx.session.region),
  });
}

export async function handleStats(ctx) {
  try {
    const stats = await getAdminStats(ctx.from.id);
    const clicksText =
      stats.clicksByMarketplace.length > 0
        ? stats.clicksByMarketplace
            .map((c) => `• ${MARKET_LABELS[c.marketplace] || c.marketplace}: <b>${c.clicks}</b>`)
            .join('\n')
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
  await executeNewSearch(ctx, query);
}

export async function handleCallback(ctx) {
  const action = ctx.callbackQuery?.data;
  if (!action || action === 'noop') {
    return ctx.answerCallbackQuery();
  }

  if (action === 'go:home') {
    ctx.session.query = '';
    ctx.session.page = 1;
    await ctx.editMessageText(getHomeText(ctx.session.region), {
      parse_mode: 'HTML',
      reply_markup: buildHomeKeyboard(ctx.session.region),
    });
    return ctx.answerCallbackQuery('Главное меню');
  }

  if (action.startsWith('quick:')) {
    const sampleQuery = action.split(':')[1];
    await ctx.answerCallbackQuery();
    return executeNewSearch(ctx, sampleQuery);
  }

  if (action === 'toggle:region') {
    ctx.session.region = ctx.session.region === 'GLOBAL' ? 'RU' : 'GLOBAL';
    ctx.session.page = 1;

    if (!ctx.session.query) {
      await ctx.editMessageText(getHomeText(ctx.session.region), {
        parse_mode: 'HTML',
        reply_markup: buildHomeKeyboard(ctx.session.region),
      });
      return ctx.answerCallbackQuery(`Регион: ${ctx.session.region}`);
    }
  } else if (!ctx.session.query) {
    return ctx.answerCallbackQuery({
      text: 'Сессия устарела. Нажмите «Главная» или введите название товара.',
      show_alert: true,
    });
  }

  if (action.startsWith('sort:')) {
    ctx.session.sortBy = action.split(':')[1];
    ctx.session.page = 1;
  } else if (action === 'toggle:official') {
    ctx.session.onlyOfficial = !ctx.session.onlyOfficial;
    ctx.session.page = 1;
  } else if (action.startsWith('mkt:')) {
    const targetMkt = action.split(':')[1];
    const current = ctx.session.marketplaces || ['aliexpress_ru', 'yandex', 'ozon'];
    if (current.includes(targetMkt)) {
      if (current.length === 1) {
        return ctx.answerCallbackQuery({
          text: 'Должен быть выбран хотя бы один маркетплейс!',
          show_alert: true,
        });
      }
      ctx.session.marketplaces = current.filter((m) => m !== targetMkt);
    } else {
      ctx.session.marketplaces = [...current, targetMkt];
    }
    ctx.session.page = 1;
  } else if (action.startsWith('page:')) {
    ctx.session.page = Number(action.split(':')[1]) || 1;
  }

  try {
    const data = await searchProducts(ctx.from.id, {
      query: ctx.session.query,
      region: ctx.session.region,
      marketplaces: ctx.session.marketplaces,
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
      region: ctx.session.region,
      marketplaces: ctx.session.marketplaces,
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
