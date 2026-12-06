import { pool } from '../db/postgres.js';
import { fr24Client } from '../clients/fr24Client.js';
import { config } from '../config/env.js';

async function sendTelegramMessage(chatId, text) {
  const token = config.telegramBotToken;
  if (!token || token === 'your_token_here') return;

  const url = 'https://api.' + 'telegram.org' + '/bot' + token + '/sendMessage';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text })
    });
    if (!res.ok) {
      const errBody = await res.text();
      console.error('Telegram notify failed for ' + chatId + ': ' + res.status + ' ' + errBody);
    }
  } catch (err) {
    console.error('Telegram notify network error for ' + chatId + ': ' + err.message);
  }
}

async function fetchLiveFlightItem(code) {
  // 1. Сначала ищем по номеру рейса (flights)
  const byFlight = await fr24Client.getLivePositionsLight({
    flights: code,
    limit: 5
  });
  if (Array.isArray(byFlight.data) && byFlight.data.length > 0) {
    return byFlight.data.at(0);
  }

  // 2. Если не нашлось, пробуем поиск по позывному (callsigns)
  const byCallsign = await fr24Client.getLivePositionsLight({
    callsigns: code,
    limit: 5
  });
  if (Array.isArray(byCallsign.data) && byCallsign.data.length > 0) {
    return byCallsign.data.at(0);
  }

  return null;
}

export async function checkFavoriteFlightsOnce() {
  if (!pool || !config.fr24.token || config.fr24.token === 'your_fr24_token_here') {
    return;
  }

  try {
    const subsRes = await pool.query(
      `SELECT id, telegram_id, item_code, last_known_status, COALESCE(missed_checks, 0) AS missed_checks
       FROM user_favorites
       WHERE item_type = 'flight' AND notify_enabled = TRUE`
    );

    const subs = subsRes.rows;
    if (!subs.length) return;

    const uniqueCodes = [...new Set(subs.map((s) => s.item_code.toUpperCase()))];
    console.log('[FlightNotifier] Checking flights: ' + uniqueCodes.join(', '));

    // Храним результат по каждому коду: { ok: boolean, item: object | null }
    const resultsMap = new Map();

    for (const code of uniqueCodes) {
      try {
        const item = await fetchLiveFlightItem(code);
        resultsMap.set(code, { ok: true, item });
      } catch (err) {
        console.error('[FlightNotifier] FR24 error for ' + code + ': ' + err.message);
        resultsMap.set(code, { ok: false, item: null });
      }
    }

    for (const sub of subs) {
      const code = sub.item_code.toUpperCase();
      const checkRes = resultsMap.get(code);

      // Если запрос к FR24 завершился ошибкой сети/лимита — пропускаем, не меняя статус
      if (!checkRes || !checkRes.ok) {
        continue;
      }

      const liveItem = checkRes.item;
      const prevStatus = sub.last_known_status;

      // Сценарий А: Самолёт обнаружен в воздухе (in_air)
      if (liveItem) {
        await pool.query(
          'UPDATE user_favorites SET last_known_status = $1, missed_checks = 0, last_checked_at = NOW() WHERE id = $2',
          ['in_air', sub.id]
        );

        if (prevStatus !== 'in_air') {
          console.log('[FlightNotifier] Takeoff detected for ' + code + ': ' + prevStatus + ' -> in_air');
          const alt = liveItem.alt ? Math.round(liveItem.alt * 0.3048) : 0;
          const speed = liveItem.gspeed ? Math.round(liveItem.gspeed * 1.852) : 0;
          const callsignInfo = liveItem.callsign ? ' (' + liveItem.callsign + ')' : '';
          const msg =
            '🛫 Рейс ' + code + callsignInfo + ' в воздухе!\n' +
            'Высота: ' + alt + ' м | Скорость: ' + speed + ' км/ч | Курс: ' + (liveItem.track ?? '—') + '°\n' +
            'Координаты: [' + liveItem.lat + ', ' + liveItem.lon + ']';
          await sendTelegramMessage(sub.telegram_id, msg);
        }
        continue;
      }

      // Сценарий Б: Самолёт НЕ обнаружен в воздухе
      if (prevStatus === 'in_air') {
        const nextMiss = Number(sub.missed_checks || 0) + 1;

        // Подтверждаем посадку только после 2 подряд пустых проверок (защита от потери ADS-B)
        if (nextMiss >= 2) {
          await pool.query(
            'UPDATE user_favorites SET last_known_status = $1, missed_checks = 0, last_checked_at = NOW() WHERE id = $2',
            ['on_ground', sub.id]
          );
          console.log('[FlightNotifier] Landing confirmed for ' + code + ' after 2 missed checks');
          const msg = '🛬 Рейс ' + code + ' совершил посадку (или завершил полёт).';
          await sendTelegramMessage(sub.telegram_id, msg);
        } else {
          await pool.query(
            'UPDATE user_favorites SET missed_checks = $1, last_checked_at = NOW() WHERE id = $2',
            [nextMiss, sub.id]
          );
          console.log('[FlightNotifier] Signal lost for ' + code + ' (miss ' + nextMiss + '/2), waiting confirmation');
        }
      } else {
        // Первая проверка на земле или подтверждение нахождения на земле
        await pool.query(
          'UPDATE user_favorites SET last_known_status = $1, missed_checks = 0, last_checked_at = NOW() WHERE id = $2',
          ['on_ground', sub.id]
        );
      }
    }
  } catch (err) {
    console.error('[FlightNotifier] Worker error:', err.message);
  }
}

export function startFlightNotifier() {
  const intervalMs = config.notifyIntervalMinutes * 60 * 1000;
  console.log('Flight notifier scheduled every ' + config.notifyIntervalMinutes + ' minutes');

  setTimeout(() => {
    checkFavoriteFlightsOnce();
  }, 30 * 1000);

  setInterval(() => {
    checkFavoriteFlightsOnce();
  }, intervalMs);
}
