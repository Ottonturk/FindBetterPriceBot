function getRuMockProducts(query) {
  const url = new URL('https://aliexpress.ru');
  url.searchParams.set('SearchText', query);
  const searchUrl = url.toString();

  return [
    {
      externalId: 'aeru_1001',
      marketplace: 'aliexpress_ru',
      title: `${query} — Официальная поставка РФ (AE Platform)`,
      priceRub: 4590,
      rating: 4.9,
      reviewsCount: 1840,
      sellerName: 'AliExpress Russia Official',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
    {
      externalId: 'aeru_1002',
      marketplace: 'aliexpress_ru',
      title: `${query} — Экспресс-доставка со склада в Москве`,
      priceRub: 2890,
      rating: 4.7,
      reviewsCount: 4120,
      sellerName: 'TMALL Rus Store',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 25 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
    {
      externalId: 'aeru_1003',
      marketplace: 'aliexpress_ru',
      title: `${query} — Новая модель 2026 (Гарантия 1 год)`,
      priceRub: 6190,
      rating: 4.8,
      reviewsCount: 530,
      sellerName: 'Brand Direct RU',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 1 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
    {
      externalId: 'aeru_1004',
      marketplace: 'aliexpress_ru',
      title: `${query} — Лучшая цена в категории`,
      priceRub: 1790,
      rating: 4.5,
      reviewsCount: 5900,
      sellerName: 'Smart Choice RU',
      isOfficialStore: false,
      createdAt: new Date(Date.now() - 60 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
  ];
}

export async function searchAliExpressRu(query, limit = 20) {
  const token = process.env.AE_PLATFORM_TOKEN;
  const platformId = process.env.AE_PLATFORM_ID;

  if (!token || token === 'your_ae_token') {
    return getRuMockProducts(query);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const apiUrl = new URL('https://aeplatform.ru');
    apiUrl.searchParams.set('q', query);
    apiUrl.searchParams.set('limit', String(limit));
    if (platformId) apiUrl.searchParams.set('platform_id', String(platformId));

    const res = await fetch(apiUrl.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`AE Platform API HTTP ${res.status}:`, errText);
      return getRuMockProducts(query);
    }

    const data = await res.json();
    const rawList = data?.items || data?.data || data?.products || [];

    if (!Array.isArray(rawList) || rawList.length === 0) {
      return [];
    }

    return rawList.map((item) => ({
      externalId: `aeru_${item.id || item.product_id}`,
      marketplace: 'aliexpress_ru',
      title: item.title || item.name || query,
      priceRub: Math.round(parseFloat(item.sale_price || item.price || 0)),
      rating: Number((parseFloat(item.rating || 4.7)).toFixed(1)),
      reviewsCount: parseInt(item.orders_count || item.reviews_count || 0, 10),
      sellerName: item.shop_name || item.seller || 'AliExpress RU',
      isOfficialStore: Boolean(item.is_official || /official|tmall/i.test(item.shop_name || '')),
      createdAt: item.created_at || new Date().toISOString(),
      imageUrl: item.image_url || item.picture || '',
      affiliateUrl: item.deeplink || item.url || `https://aliexpress.ru{item.id}.html`,
    }));
  } catch (err) {
    console.error('AE Platform fetch error:', err.message);
    return getRuMockProducts(query);
  } finally {
    clearTimeout(timeout);
  }
}
