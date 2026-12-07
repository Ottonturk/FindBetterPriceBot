import { InlineKeyboard } from 'grammy';

const SORT_OPTIONS = [
  { key: 'smart_score', label: '🔥 Умный' },
  { key: 'price_asc', label: '💰 Дешевле' },
  { key: 'rating_desc', label: '⭐ Рейтинг' },
  { key: 'reviews_desc', label: '💬 Отзывы' },
  { key: 'newest', label: '🆕 Новинки' },
];

export function buildSearchKeyboard({ page, totalPages, sortBy, onlyOfficial }) {
  const kb = new InlineKeyboard();

  // 1-й и 2-й ряды: режимы ранжирования
  SORT_OPTIONS.forEach((opt, idx) => {
    const active = sortBy === opt.key ? `✅ ${opt.label}` : opt.label;
    kb.text(active, `sort:${opt.key}`);
    if (idx === 2) kb.row();
  });
  kb.row();

  // 3-й ряд: фильтр официального магазина / бренда
  const officialText = onlyOfficial
    ? '🏢 Только официальные: ВКЛ ✅'
    : '🏢 Только официальные: ВЫКЛ';
  kb.text(officialText, 'toggle:official').row();

  // 4-й ряд: пагинация
  if (totalPages > 1) {
    if (page > 1) {
      kb.text('⬅️ Назад', `page:${page - 1}`);
    }
    kb.text(`📄 ${page} / ${totalPages}`, 'noop');
    if (page < totalPages) {
      kb.text('Вперед ➡️', `page:${page + 1}`);
    }
  }

  return kb;
}
