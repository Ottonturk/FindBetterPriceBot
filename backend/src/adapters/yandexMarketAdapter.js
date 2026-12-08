function getYandexMockProducts(query) {
  const url = new URL('https://yandex.ru');
  url.searchParams.set('text', query);
  const searchUrl = url.toString();

  return [
    {
      externalId: 'ym_3001',
      marketplace: 'yandex',
      title: `${query} — Яндекс Маркет (Доставка сегодня)`,
      priceRub: 4750,
      rating: 4.9,
      reviewsCount: 920,
      sellerName: 'Яндекс Маркет (Витрина)',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 4 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
    {
      externalId: 'ym_3002',
      marketplace: 'yandex',
      title: `${query} — Оригинал, гарантия производителя`,
      priceRub: 5390,
      rating: 4.8,
      reviewsCount: 1450,
      sellerName: 'Официальный дистрибьютор РФ',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 18 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
  ];
}

export async function searchYandexMarket(query, limit = 15) {
  const token = process.env.YANDEX_MARKET_TOKEN;
  const clid = process.env.YANDEX_MARKET_CLID;

  if (!token || token === 'your_yandex_token') {
    return getYandexMockProducts(query);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const apiUrl = new URL('https://yandex.ru');
    apiUrl.searchParams.set('text', query);
    apiUrl.searchParams.set('count', String(limit));
    if (clid) apiUrl.searchParams.set('clid', String(clid));

    const res = await fetch(apiUrl.toString(), {
      method: 'GET',
      headers: {
        Authorization: `OAuth ${token}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      console.error(`Yandex Market API HTTP ${res.status}`);
      return getYandexMockProducts(query);
    }

    const data = await res.json();
    const rawList = data?.items || data?.searchResult?.items || [];

    return rawList.map((item) => {
      const targetUrl = new URL(item.url || `https://yandex.ru{encodeURIComponent(query)}`);
      if (clid) targetUrl.searchParams.set('clid', String(clid));

      return {
        externalId: `ym_${item.id || item.offerId}`,
        marketplace: 'yandex',
        title: item.title || item.name || query,
        priceRub: Math.round(parseFloat(item.price?.value || item.price || 0)),
        rating: Number(parseFloat(item.rating || 4.7).toFixed(1)),
        reviewsCount: parseInt(item.reviewsCount || item.opinionsCount || 0, 10),
        sellerName: item.shop?.name || 'Яндекс Маркет',
        isOfficialStore: Boolean(item.shop?.isOfficial || item.isOfficial),
        createdAt: item.createdAt || new Date().toISOString(),
        imageUrl: item.photo || item.pictures?.[0]?.url || '',
        affiliateUrl: targetUrl.toString(),
      };
    });
  } catch (err) {
    console.error('Yandex Market fetch error:', err.message);
    return getYandexMockProducts(query);
  } finally {
    clearTimeout(timeout);
  }
}
