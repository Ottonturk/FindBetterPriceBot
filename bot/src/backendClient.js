const BACKEND_URL = process.env.BACKEND_URL || 'http://backend:3000';

export async function searchProducts(userId, payload) {
  const res = await fetch(`${BACKEND_URL}/api/v1/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-User-Id': String(userId),
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Ошибка сервера (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function getHealth(userId) {
  const res = await fetch(`${BACKEND_URL}/api/health`, {
    headers: { 'X-Telegram-User-Id': String(userId) },
  });
  return res.json();
}

export async function getAdminStats(userId) {
  const res = await fetch(`${BACKEND_URL}/api/v1/stats`, {
    headers: { 'X-Telegram-User-Id': String(userId) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Ошибка (${res.status})`);
  }
  return data;
}
