import { backendClient } from './backendClient.js';
import {
  airportResultKeyboard,
  backToMainKeyboard,
  buildCabinetKeyboard,
  flightSummaryResultKeyboard,
  nearbyCountResultKeyboard,
  usageKeyboard
} from './keyboards.js';

export function formatApiError(err, notFoundText) {
  if (err.status === 404) return notFoundText;
  if (err.status === 429) return '⏳ ' + (err.details || 'Превышен лимит запросов. Попробуйте позже.');
  if (err.status === 403) return 'У нас пока что нет доступа сюда. Но скоро будет :)';
  if (err.status === 402) return 'Исчерпан лимит кредитов Flightradar24 API.';
  if (err.status === 400) return 'Некорректный параметр запроса: ' + (err.details || err.message);
  return 'Ошибка API (' + (err.status || 500) + '): ' + err.message;
}

export async function sendAirportLight(ctx, code) {
  const userId = ctx.from?.id || null;
  try {
    const a = await backendClient.getAirport(code, userId);
    const lookupCode = a.icao || a.iata || code.toUpperCase();
    await ctx.reply(
      '🏢 Аэропорт: ' + a.name + '\nIATA: ' + (a.iata || '—') + ' | ICAO: ' + (a.icao || '—'),
      { reply_markup: airportResultKeyboard(lookupCode, false, false) }
    );
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Аэропорт «' + code.toUpperCase() + '» не найден.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendAirportFull(ctx, code) {
  const userId = ctx.from?.id || null;
  try {
    const a = await backendClient.getAirportFull(code, userId);
    const text = [
      '🏢 Аэропорт: ' + a.name + ' (' + (a.iata || '—') + ' / ' + (a.icao || '—') + ')',
      'Город / Страна: ' + (a.city || '—') + ', ' + (a.country || '—'),
      'Координаты: ' + a.lat + ', ' + a.lon + ' (высота ' + (a.elevationFeet ?? '—') + ' ft)',
      'Часовой пояс: ' + (a.timezone || '—') + ' | ВПП: ' + a.runwaysCount
    ].join('\n');
    await ctx.reply(text, { reply_markup: airportResultKeyboard(code.toUpperCase(), true, false) });
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Аэропорт «' + code.toUpperCase() + '» не найден.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendAirline(ctx, icao) {
  const userId = ctx.from?.id || null;
  try {
    const airline = await backendClient.getAirline(icao, userId);
    await ctx.reply(
      '🛫 Авиакомпания: ' + airline.name + '\nIATA: ' + (airline.iata || '—') + ' | ICAO: ' + (airline.icao || '—'),
      { reply_markup: backToMainKeyboard }
    );
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Авиакомпания «' + icao.toUpperCase() + '» не найдена.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendFlightSummary(ctx, flight) {
  const cleanFlight = flight.toUpperCase();
  const userId = ctx.from?.id || null;
  try {
    const res = await backendClient.getFlightSummary({ flights: cleanFlight }, userId);
    if (!res.summaries || !res.summaries.length) {
      return ctx.reply('Сводка по рейсу ' + cleanFlight + ' за последние 3 дня не найдена.', {
        reply_markup: backToMainKeyboard
      });
    }
    const first = res.summaries.at(0);
    const favCode =
      first.flight && first.flight !== 'N/A'
        ? first.flight
        : first.callsign && first.callsign !== 'N/A'
          ? first.callsign
          : cleanFlight;

    const lines = res.summaries.map(
      (s) =>
        '✈️ ' + s.flight + ' (' + s.callsign + ', борт ' + s.aircraftType + ' ' + s.registration + '):\n' +
        'Маршрут: ' + s.originIcao + ' ➔ ' + s.destinationIcao + '\n' +
        'Вылет (UTC): ' + (s.takeoffUtc || '—') + '\n' +
        'ID рейса: ' + s.fr24Id
    );
    await ctx.reply('Найдено рейсов (' + res.count + '):\n\n' + lines.join('\n\n'), {
      reply_markup: flightSummaryResultKeyboard(favCode, first.fr24Id, first.destinationIcao, false)
    });
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Рейс «' + cleanFlight + '» не найден.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendLiveByFlight(ctx, flight) {
  const cleanFlight = flight.toUpperCase();
  const userId = ctx.from?.id || null;
  try {
    const res = await backendClient.getLiveFlights({ flights: cleanFlight }, userId);
    if (!res.flights || !res.flights.length) {
      return ctx.reply('Рейс ' + cleanFlight + ' сейчас не в воздухе или не найден.', {
        reply_markup: backToMainKeyboard
      });
    }
    const first = res.flights.at(0);
    const lines = res.flights.map(
      (f) =>
        '📡 ' + f.callsign + ' (ID: ' + f.id + ')\n' +
        'Высота: ' + f.altitudeMeters + ' м | Скорость: ' + f.speedKmh + ' км/ч | Курс: ' + f.track + '°\n' +
        'Координаты: [' + f.lat + ', ' + f.lon + ']'
    );
    await ctx.reply('Активные борты (' + res.count + '):\n\n' + lines.join('\n\n'), {
      reply_markup: flightSummaryResultKeyboard(cleanFlight, first.id, null, false)
    });
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Рейс «' + cleanFlight + '» не найден.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendLiveByBounds(ctx, bounds) {
  const userId = ctx.from?.id || null;
  try {
    const res = await backendClient.getLiveFlights({ bounds, limit: 5 }, userId);
    if (!res.flights || !res.flights.length) {
      return ctx.reply('В заданной зоне активных бортов не найдено.', {
        reply_markup: backToMainKeyboard
      });
    }
    const lines = res.flights.map(
      (f) => '• ' + f.callsign + ' (' + f.id + '): ' + f.altitudeMeters + ' м, ' + f.speedKmh + ' км/ч, [' + f.lat + ', ' + f.lon + ']'
    );
    await ctx.reply('Первые ' + res.count + ' бортов в зоне:\n' + lines.join('\n'), {
      reply_markup: backToMainKeyboard
    });
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Данные по координатам не найдены.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendLiveCount(ctx, bounds) {
  const userId = ctx.from?.id || null;
  try {
    const res = await backendClient.getLiveCount({ bounds }, userId);
    await ctx.reply('🌍 Количество бортов в заданной зоне: ' + res.recordCount, {
      reply_markup: nearbyCountResultKeyboard(bounds)
    });
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Данные по координатам не найдены.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendFlightTrack(ctx, flightId) {
  const userId = ctx.from?.id || null;
  try {
    const t = await backendClient.getFlightTrack(flightId, userId);
    const pos = t.lastPosition
      ? 'Последняя точка (' + t.lastPosition.timestamp + '): [' + t.lastPosition.lat + ', ' + t.lastPosition.lon + '], высота ' + t.lastPosition.altitudeMeters + ' м, скорость ' + t.lastPosition.speedKmh + ' км/ч'
      : 'Координаты трека отсутствуют';
    await ctx.reply('🗺 Трек рейса ' + t.fr24Id + ':\nВсего точек: ' + t.pointsCount + '\n' + pos, {
      reply_markup: backToMainKeyboard
    });
  } catch (err) {
    await ctx.reply(formatApiError(err, 'Трек для ID «' + flightId + '» не найден.'), {
      reply_markup: backToMainKeyboard
    });
  }
}

export async function sendUsageReport(ctx, editMode = false) {
  try {
    const [health, usage] = await Promise.all([
      backendClient.getHealth(),
      backendClient.getUsage('24h')
    ]);
    const items = usage.data || [];
    const usageLines = items.length
      ? items.map((i) => '• ' + i.endpoint + ': ' + i.request_count + ' запр. (' + i.credits + ' кредитов)').join('\n')
      : 'За последние 24 часа запросов к API не зафиксировано.';

    const text = [
      '📊 Расход кредитов и статус системы',
      'Backend: ' + health.status + ' | Токен FR24: ' + (health.fr24Configured ? 'настроен' : 'нет'),
      '',
      'Использование за 24ч:',
      usageLines
    ].join('\n');

    if (editMode) {
      await ctx.editMessageText(text, { reply_markup: usageKeyboard });
    } else {
      await ctx.reply(text, { reply_markup: usageKeyboard });
    }
  } catch (err) {
    if (err.description?.includes('message is not modified') || err.message?.includes('message is not modified')) {
      return;
    }
    const msg = formatApiError(err, 'Статистика использования недоступна.');
    if (editMode) {
      await ctx.editMessageText(msg, { reply_markup: backToMainKeyboard });
    } else {
      await ctx.reply(msg, { reply_markup: backToMainKeyboard });
    }
  }
}

export async function sendUserCabinet(ctx, editMode = false) {
  const userId = ctx.from?.id;
  if (!userId) {
    return ctx.reply('Не удалось определить ваш Telegram ID.', { reply_markup: backToMainKeyboard });
  }

  try {
    const profile = await backendClient.getUserProfile(userId);
    const favs = profile.favorites || [];
    const reqs = profile.pilgrimRequests || [];

    const favText = favs.length
      ? '⭐ Избранное (' + favs.length + '/15):\nНажмите на код для быстрой проверки или 🗑 для удаления.'
      : '⭐ Избранное пока пусто.\nДобавляйте рейсы и аэропорты кнопкой «⭐ В избранное» под карточками поиска!';

    const reqLines = reqs.length
      ? reqs
          .map((r) => {
            const dates =
              r.trip_type === 'round_trip'
                ? r.date_depart + ' ⇄ ' + (r.date_return || '—')
                : r.date_depart;
            return '• ' + r.origin + ' ➔ ' + r.destination + ' (' + dates + ', ' + r.passengers + ' пасс.)';
          })
          .join('\n')
      : '• Заявок пока нет';

    const text = [
      '👤 Мой кабинет',
      '',
      favText,
      '',
      '🧭 Мои последние заявки Pilgrim:',
      reqLines
    ].join('\n');

    const kb = buildCabinetKeyboard(favs);
    if (editMode) {
      await ctx.editMessageText(text, { reply_markup: kb });
    } else {
      await ctx.reply(text, { reply_markup: kb });
    }
  } catch (err) {
if (err.description?.includes('message is not modified') || err.message?.includes('message is not modified')) {
return;
}
const msg = formatApiError(err, 'Не удалось загрузить профиль.');
if (editMode) {
await ctx.editMessageText(msg, { reply_markup: backToMainKeyboard });
} else {
await ctx.reply(msg, { reply_markup: backToMainKeyboard });
}
}
}
export async function sendAdminStats(ctx) {
try {
const stats = await backendClient.getTicketStats();
const clicksLines = stats.partnerClicks.length
? stats.partnerClicks.map((c) => '• ' + c.provider.toUpperCase() + ': ' + c.count + ' перех.').join('\n')
: '• Переходов пока не было';
const requestsLines = stats.recentPilgrimRequests.length
? stats.recentPilgrimRequests
.map((r) => {
const user = r.telegram_username ? '@' + r.telegram_username : 'без ника';
const dates =
r.trip_type === 'round_trip'
? r.date_depart + ' ⇄ ' + (r.date_return || '—')
: r.date_depart + ' (в 1 сторону)';
return '#' + r.id + ' | ' + r.origin + ' ➔ ' + r.destination + ' | ' + dates + ' | ' + r.passengers + ' пасс. (' + user + ')';
})
.join('\n')
: '• Заявок пока нет';
const message = [
'📈 Статистика бота (Admin)',
'',
'🔗 Клики по партнёрам:',
clicksLines,
'',
'🧭 Заявки Pilgrim (всего: ' + stats.pilgrimTotalCount + '):',
requestsLines
].join('\n');
await ctx.reply(message, { reply_markup: backToMainKeyboard });
} catch (err) {
await ctx.reply(formatApiError(err, 'Не удалось загрузить статистику.'), {
reply_markup: backToMainKeyboard
});
}
}