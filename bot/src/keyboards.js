import { InlineKeyboard } from 'grammy';

export const mainMenuKeyboard = new InlineKeyboard()
  .text('✈️ Поиск рейса', 'menu:flights')
  .text('🏢 Аэропорты', 'menu:airports')
  .row()
  .text('🌍 Самолёты рядом', 'menu:nearby')
  .text('🛫 Авиакомпании', 'menu:airlines')
  .row()
  .text('📊 Расход кредитов', 'menu:usage')
  .text('🎫 Авиабилеты', 'menu:tickets')
  .row()
  .text('👤 Мой кабинет', 'menu:cabinet');

export const backToMainKeyboard = new InlineKeyboard()
  .text('🏠 В главное меню', 'menu:main');

export const backHomeResultKeyboard = new InlineKeyboard()
  .text('🏠 Вернуться на главную', 'menu:main');

export const cancelKeyboard = new InlineKeyboard()
  .text('❌ Отмена', 'menu:main');

export const flightsSubmenuKeyboard = new InlineKeyboard()
  .text('🔍 По номеру рейса (EK184)', 'action:flight_summary')
  .row()
  .text('📡 Позиция в воздухе (Live)', 'action:flight_live')
  .row()
  .text('🗺 Трек по ID рейса', 'action:flight_track')
  .row()
  .text('🏠 В главное меню', 'menu:main');

export const airportsSubmenuKeyboard = new InlineKeyboard()
  .text('📋 Краткая справка (ввести код)', 'action:airport_light')
  .row()
  .text('📑 Полная карточка + ВПП', 'action:airport_full')
  .row()
  .text('🇸🇪 ESSA (Стокгольм)', 'quick:airport:ESSA')
  .text('🇦🇪 OMDB (Дубай)', 'quick:airport:OMDB')
  .row()
  .text('🏠 В главное меню', 'menu:main');

export const airlinesSubmenuKeyboard = new InlineKeyboard()
  .text('🇷🇺 AFL (Aeroflot)', 'quick:airline:AFL')
  .text('🇦🇪 UAE (Emirates)', 'quick:airline:UAE')
  .row()
  .text('🏠 В главное меню', 'menu:main');

export const nearbySubmenuKeyboard = new InlineKeyboard()
  .text('🇪🇺 Центр Европы (тест)', 'quick:count:50.682,46.218,14.422,22.243')
  .row()
  .text('🏠 В главное меню', 'menu:main');

export const usageKeyboard = new InlineKeyboard()
  .text('🔄 Обновить', 'menu:usage')
  .text('🏠 В главное меню', 'menu:main');

export function buildTicketsMenuKeyboard(publicBaseUrl, user) {
  const base = (publicBaseUrl || '').replace(/\/$/, '');
  const params = new URLSearchParams({
    tg_id: String(user?.id || ''),
    username: String(user?.username || '')
  }).toString();

  const aviasalesUrl = base
    ? `${base}/api/v1/tickets/go/aviasales?${params}`
    : 'https://aviasales.ru';
  const tripUrl = base
    ? `${base}/api/v1/tickets/go/trip?${params}`
    : 'https://trip.com';
  const yandexUrl = base
    ? `${base}/api/v1/tickets/go/yandex?${params}`
    : 'https://yandex.ru';

  return new InlineKeyboard()
    .url('✈️ Aviasales', aviasalesUrl)
    .url('🌐 Trip.com', tripUrl)
    .row()
    .url('🟡 Яндекс Путешествия', yandexUrl)
    .text('🧭 Pilgrim (Демо)', 'action:pilgrim_start')
    .row()
    .text('🏠 В главное меню', 'menu:main');
}

export const pilgrimTripTypeKeyboard = new InlineKeyboard()
  .text('➡️ Только туда', 'pilgrim:type:one_way')
  .text('🔄 Туда и обратно', 'pilgrim:type:round_trip')
  .row()
  .text('❌ Отмена', 'menu:main');

export function airportResultKeyboard(code, isFull = false, isFavorite = false) {
  const kb = new InlineKeyboard();
  if (!isFull) {
    kb.text('📑 Полная информация + ВПП', `quick:airport_full:${code}`).row();
  }
  if (isFavorite) {
    kb.text('✅ В избранном (удалить)', `fav:rem:airport:${code}`).row();
  } else {
    kb.text('⭐ В избранное', `fav:add:airport:${code}`).row();
  }
  return kb.text('🏠 В главное меню', 'menu:main');
}

export function flightSummaryResultKeyboard(flightCode, fr24Id, destIcao, isFavorite = false) {
  const kb = new InlineKeyboard();
  if (flightCode && flightCode !== 'N/A') {
    kb.text('📡 Где он сейчас? (Live)', `quick:live:${flightCode}`).row();
    if (isFavorite) {
      kb.text('✅ В избранном (удалить)', `fav:rem:flight:${flightCode}`).row();
    } else {
      kb.text('⭐ В избранное', `fav:add:flight:${flightCode}`).row();
    }
  }
  if (fr24Id) {
    kb.text('🗺 Трек полёта', `quick:track:${fr24Id}`).row();
  }
  if (destIcao && destIcao !== 'N/A') {
    kb.text(`🏢 Аэропорт прилёта (${destIcao})`, `quick:airport:${destIcao}`).row();
  }
  return kb.text('🏠 В главное меню', 'menu:main');
}

export function nearbyCountResultKeyboard(bounds) {
  return new InlineKeyboard()
    .text('✈️ Показать первые 5 бортов', `quick:live_bounds:${bounds}`)
    .row()
    .text('🏠 В главное меню', 'menu:main');
}

export function buildCabinetKeyboard(favorites = []) {
  const kb = new InlineKeyboard();
  for (const fav of favorites) {
    const isFlight = fav.item_type === 'flight';
    const icon = isFlight ? '✈️' : '🏢';
    const checkAction = isFlight
      ? 'quick:live:' + fav.item_code
      : 'quick:airport:' + fav.item_code;

    kb.text(icon + ' ' + fav.item_code, checkAction);
    if (isFlight) {
      const bell = fav.notify_enabled ? '🔔' : '🔕';
      kb.text(bell, 'fav:notify:' + fav.id);
    }
    kb.text('🗑', 'fav:del_id:' + fav.id).row();
  }
  kb.text('🔄 Обновить', 'menu:cabinet')
    .text('🏠 В главное меню', 'menu:main');
  return kb;
}

