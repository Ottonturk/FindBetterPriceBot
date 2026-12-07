import crypto from 'crypto';

const API_URL = 'https://aliexpress.com';

function signRequest(params, appSecret) {
  const sortedKeys = Object.keys(params).sort();
  const baseString = sortedKeys.map((k) => `${k}${params[k]}`).join('');
  return crypto
    .createHmac('sha256', appSecret)
    .update(baseString, 'utf8')
    .digest('hex')
    .toUpperCase();
}

function getMockProducts(query) {
  const searchUrl = 'https://aliexpress.ru' + encodeURIComponent(query);
  return [
    {
      externalId: 'ali_1005001',
      marketplace: 'aliexpress',
      title: `${query} — Pro Edition (Official Store)`,
      priceRub: 4890,
      rating: 4.9,
      reviewsCount: 1540,
      sellerName: 'Official Flagship Store',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 5 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: `https://aliexpress.ru{encodeURIComponent(query)}`,
    },
    {
      externalId: 'ali_1005002',
      marketplace: 'aliexpress',
      title: `${query} — Базовая версия с быстрой доставкой`,
      priceRub: 2990,
      rating: 4.7,
      reviewsCount: 3820,
      sellerName: 'Top Tech Global',
      isOfficialStore: false,
      createdAt: new Date(Date.now() - 40 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: `https://aliexpress.ru{encodeURIComponent(query)}`,
    },
    {
      externalId: 'ali_1005003',
      marketplace: 'aliexpress',
      title: `${query} — Новинка 2026 года (Бренд)`,
      priceRub: 6450,
      rating: 4.8,
      reviewsCount: 410,
      sellerName: 'Brand Direct Store',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 1 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: `https://aliexpress.ru{encodeURIComponent(query)}`,
    },
    {
      externalId: 'ali_1005004',
      marketplace: 'aliexpress',
      title: `${query} — Бюджетный вариант (Хит продаж)`,
      priceRub: 1850,
      rating: 4.5,
      reviewsCount: 6200,
      sellerName: 'Smart Gadgets Shop',
      isOfficialStore: false,
      createdAt: new Date(Date.now() - 90 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: `https://aliexpress.ru{encodeURIComponent(query)}`,
    },
  ];
}

export async function searchAliExpress(query, limit = 15) {
  const appKey = process.env.ALI_APP_KEY;
  const appSecret = process.env.ALI_APP_SECRET;
  const trackingId = process.env.ALI_TRACKING_ID || 'default';

  if (!appKey || appKey === 'your_app_key' || !appSecret || appSecret === 'your_app_secret') {
    return getMockProducts(query);
  }

  const params = {
    app_key: appKey,
    method: 'aliexpress.affiliate.product.query',
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    keywords: query,
    page_size: String(limit),
    target_currency: 'RUB',
    target_language: 'RU',
    tracking_id: trackingId,
  };
  params.sign = signRequest(params, appSecret);

  const body = new URLSearchParams(params);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body,
      signal: controller.signal,
    });
    const data = await res.json();
    const rawList =
      data?.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product || [];

    return rawList.map((item) => ({
      externalId: `ali_${item.product_id}`,
      marketplace: 'aliexpress',
      title: item.product_title,
      priceRub: Math.round(parseFloat(item.target_sale_price || item.target_original_price || 0)),
      rating: parseFloat(item.evaluate_rate || '4.5') / 20 || 4.5,
      reviewsCount: parseInt(item.lastest_volume || '0', 10),
      sellerName: item.shop_title || 'AliExpress Seller',
      isOfficialStore: /official|flagship/i.test(item.shop_title || ''),
      createdAt: new Date().toISOString(),
      imageUrl: item.product_main_image_url,
      affiliateUrl: item.promotion_link || item.product_detail_url,
    }));
  } finally {
    clearTimeout(timeout);
  }
}
