function getOzonMockProducts(query) {
  const url = new URL('https://ozon.ru');
  url.searchParams.set('text', query);
  const searchUrl = url.toString();

  return [
    {
      externalId: 'ozon_4001',
      marketplace: 'ozon',
      title: `${query} — Ozon Карта (Доставка завтра)`,
      priceRub: 4390,
      rating: 4.9,
      reviewsCount: 3120,
      sellerName: 'Ozon Россия',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 7 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
    {
      externalId: 'ozon_4002',
      marketplace: 'ozon',
      title: `${query} — Выгодный комплект (Распродажа)`,
      priceRub: 2690,
      rating: 4.6,
      reviewsCount: 1980,
      sellerName: 'ТехноСклад Селлер',
      isOfficialStore: false,
      createdAt: new Date(Date.now() - 30 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
  ];
}

export async function searchOzon(query, limit = 15) {
  const cpaToken = process.env.OZON_CPA_TOKEN;
  const partnerId = process.env.OZON_PARTNER_ID;

  if (!cpaToken || cpaToken === 'your_ozon_cpa_token') {
    return getOzonMockProducts(query);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    // Задел под подключение CPA API (Admitad / ePN) для поиска по фиду Ozon
    const apiUrl = new URL('https://cpa-gateway.example');
    apiUrl.searchParams.set('q', query);
    apiUrl.searchParams.set('limit', String(limit));
    if (partnerId) apiUrl.searchParams.set('partner_id', String(partnerId));

    const res = await fetch(apiUrl.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cpaToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return getOzonMockProducts(query);
    }

    const data = await res.json();
    const rawList = data?.items || [];

    return rawList.map((item) => ({
      externalId: `ozon_${item.id}`,
      marketplace: 'ozon',
      title: item.title || query,
      priceRub: Math.round(parseFloat(item.price || 0)),
      rating: Number(parseFloat(item.rating || 4.7).toFixed(1)),
      reviewsCount: parseInt(item.reviews_count || 0, 10),
      sellerName: item.seller || 'Ozon Seller',
      isOfficialStore: Boolean(item.is_official),
      createdAt: item.created_at || new Date().toISOString(),
      imageUrl: item.image_url || '',
      affiliateUrl: item.deeplink || `https://ozon.ru{encodeURIComponent(query)}`,
    }));
  } catch (err) {
    console.error('Ozon adapter fallback to mock:', err.message);
    return getOzonMockProducts(query);
  } finally {
    clearTimeout(timeout);
  }
}
