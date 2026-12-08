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

function getGlobalMockProducts(query) {
  const url = new URL('https://aliexpress.com');
  url.searchParams.set('SearchText', query);
  const searchUrl = url.toString();

  return [
    {
      externalId: 'aliglobal_2001',
      marketplace: 'aliexpress_global',
      title: `${query} — Global Flagship Version (Worldwide)`,
      priceRub: 4950,
      rating: 4.9,
      reviewsCount: 2310,
      sellerName: 'Global Official Store',
      isOfficialStore: true,
      createdAt: new Date(Date.now() - 4 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
    {
      externalId: 'aliglobal_2002',
      marketplace: 'aliexpress_global',
      title: `${query} — International Standard Edition`,
      priceRub: 3150,
      rating: 4.6,
      reviewsCount: 4890,
      sellerName: 'Shenzhen Direct Tech',
      isOfficialStore: false,
      createdAt: new Date(Date.now() - 35 * 86400_000).toISOString(),
      imageUrl: 'https://unsplash.com',
      affiliateUrl: searchUrl,
    },
  ];
}

export async function searchAliExpressGlobal(query, limit = 20) {
  const appKey = process.env.ALI_APP_KEY;
  const appSecret = process.env.ALI_APP_SECRET;
  const trackingId = process.env.ALI_TRACKING_ID || 'default';

  if (!appKey || appKey === 'your_app_key' || !appSecret || appSecret === 'your_app_secret') {
    return getGlobalMockProducts(query);
  }

  const params = {
    app_key: appKey,
    method: 'aliexpress.affiliate.product.query',
    sign_method: 'sha256',
    timestamp: Date.now().toString(),
    keywords: query,
    page_size: String(limit),
    target_currency: 'RUB',
    target_language: 'EN',
    tracking_id: trackingId,
  };
  params.sign = signRequest(params, appSecret);

  const body = new URLSearchParams(params);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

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

    return rawList.map((item) => {
      const rawRate = String(item.evaluate_rate || '90').replace('%', '');
      const parsedRating = Math.min(5, Math.max(0, parseFloat(rawRate) / 20 || 4.5));
      return {
        externalId: `aliglobal_${item.product_id}`,
        marketplace: 'aliexpress_global',
        title: item.product_title,
        priceRub: Math.round(parseFloat(item.target_sale_price || item.target_original_price || 0)),
        rating: Number(parsedRating.toFixed(1)),
        reviewsCount: parseInt(item.lastest_volume || '0', 10),
        sellerName: item.shop_title || 'AliExpress Global Seller',
        isOfficialStore: /official|flagship/i.test(item.shop_title || ''),
        createdAt: new Date().toISOString(),
        imageUrl: item.product_main_image_url,
        affiliateUrl: item.promotion_link || item.product_detail_url,
      };
    });
  } finally {
    clearTimeout(timeout);
  }
}
