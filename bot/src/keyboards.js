import { InlineKeyboard } from 'grammy';

const SORT_OPTIONS = [
  { key: 'smart_score', label: '🔥 Умный' },
  { key: 'price_asc', label: '💰 Дешевле' },
  { key: 'rating_desc', label: '⭐ Рейтинг' },
  { key: 'reviews_desc', label: '💬 Отзывы' },
  { key: 'newest', label: '🆕 Новинки' },
];

const RU_MARKETS = [
  { key: 'aliexpress_ru', label: 'AliExpress' },
  { key: 'yandex', label: 'Я.Маркет' },
  { key: 'ozon', label: 'Ozon' },
];

export function buildHomeKeyboard(region = 'RU') {
  const regionLabel = region === 'GLOBAL' ? '🌍 Регион: 🌐 Global' : '🌍 Регион: 🇷🇺 РФ / СНГ';
  return new InlineKeyboard()
    .text(regionLabel, 'toggle:region')
    .row()
    .text('🔥 Пример: Наушники', 'quick:беспроводные наушники')
    .text('⌨️ Пример: Клавиатура', 'quick:механическая клавиатура');
}

export function buildSearchKeyboard({
  page,
  totalPages,
  sortBy,
  onlyOfficial,
  region,
  marketplaces = ['aliexpress_ru', 'yandex', 'ozon'],
}) {
  const kb = new InlineKeyboard();

  // 1-й и 2-й ряды: режимы ранжирования
  SORT_OPTIONS.forEach((opt, idx) => {
    const active = sortBy === opt.key ? `✅ ${opt.label}` : opt.label;
    kb.text(active, `sort:${opt.key}`);
    if (idx === 2) kb.row();
  });
  kb.row();

  // 3-й ряд: фильтр по маркетплейсам (только для региона RU)
  if (region !== 'GLOBAL') {
    RU_MARKETS.forEach((m) => {
      const enabled = marketplaces.includes(m.key);
      kb.text(`${enabled ? '✅' : '⬜'} ${m.label}`, `mkt:${m.key}`);
    });
    kb.row();
  }

  // 4-й ряд: официальные магазины + переключение региона
  const officialText = onlyOfficial ? '🏢 Официальные: ВКЛ ✅' : '🏢 Официальные: ВЫКЛ';
  const regionText = region === 'GLOBAL' ? '🌐 Global' : '🇷🇺 РФ';
  kb.text(officialText, 'toggle:official').text(`🌍 ${regionText}`, 'toggle:region').row();

  // 5-й ряд: пагинация
  if (totalPages > 1) {
    if (page > 1) {
      kb.text('⬅️ Назад', `page:${page - 1}`);
    }
    kb.text(`📄 ${page} / ${totalPages}`, 'noop');
    if (page < totalPages) {
      kb.text('Вперед ➡️', `page:${page + 1}`);
    }
    kb.row();
  }

  // 6-й ряд: возврат в Главное меню поиска
  kb.text('🏠 Главная', 'go:home');

  return kb;
}
