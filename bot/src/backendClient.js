const BACKEND_URL = process.env.BACKEND_URL || 'http://backend:3000';

async function fetchBackend(path, options = {}, userId = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (userId) {
    headers['X-Telegram-User-Id'] = String(userId);
  }

  const response = await fetch(BACKEND_URL + path, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || 'Backend HTTP ' + response.status);
    err.status = response.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

export const backendClient = {
  getHealth: () => fetchBackend('/api/health'),
  getAirport: (code, userId = null) =>
    fetchBackend('/api/v1/flights/airports/' + encodeURIComponent(code), {}, userId),
  getAirportFull: (code, userId = null) =>
    fetchBackend('/api/v1/flights/airports/' + encodeURIComponent(code) + '/full', {}, userId),
  getAirline: (icao, userId = null) =>
    fetchBackend('/api/v1/flights/airlines/' + encodeURIComponent(icao), {}, userId),
  getLiveFlights: (queryParams, userId = null) => {
    const qs = new URLSearchParams(queryParams).toString();
    return fetchBackend('/api/v1/flights/live?' + qs, {}, userId);
  },
  getLiveCount: (queryParams, userId = null) => {
    const qs = new URLSearchParams(queryParams).toString();
    return fetchBackend('/api/v1/flights/live/count?' + qs, {}, userId);
  },
  getFlightSummary: (queryParams, userId = null) => {
    const qs = new URLSearchParams(queryParams).toString();
    return fetchBackend('/api/v1/flights/summary?' + qs, {}, userId);
  },
  getFlightTrack: (flightId, userId = null) =>
    fetchBackend('/api/v1/flights/tracks/' + encodeURIComponent(flightId), {}, userId),
  getUsage: (period = '24h') =>
    fetchBackend('/api/v1/flights/usage?period=' + encodeURIComponent(period)),
  savePilgrimRequest: (payload) =>
    fetchBackend('/api/v1/tickets/pilgrim', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getTicketStats: () => fetchBackend('/api/v1/tickets/stats'),

  // Методы личного кабинета и избранного
  getUserProfile: (telegramId) =>
    fetchBackend('/api/v1/users/' + encodeURIComponent(telegramId) + '/profile'),
  addFavorite: (telegramId, itemType, itemCode) =>
    fetchBackend('/api/v1/users/' + encodeURIComponent(telegramId) + '/favorites', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemCode })
    }),
  removeFavoriteById: (telegramId, favoriteId) =>
    fetchBackend('/api/v1/users/' + encodeURIComponent(telegramId) + '/favorites/' + encodeURIComponent(favoriteId), {
      method: 'DELETE'
    }),
  removeFavoriteByCode: (telegramId, itemType, itemCode) =>
    fetchBackend(
      '/api/v1/users/' + encodeURIComponent(telegramId) + '/favorites/by-code/' + encodeURIComponent(itemType) + '/' + encodeURIComponent(itemCode),
      { method: 'DELETE' }
    ),
  toggleFavoriteNotify: (telegramId, favoriteId) =>
    fetchBackend(
      '/api/v1/users/' + encodeURIComponent(telegramId) + '/favorites/' + encodeURIComponent(favoriteId) + '/notify',
      { method: 'PATCH' }
    )
};
