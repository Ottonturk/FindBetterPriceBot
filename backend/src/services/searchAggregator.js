import { redis } from '../db/redis.js';
import { searchAliExpressRu } from '../adapters/aliexpressRuAdapter.js';
import { searchAliExpressGlobal } from '../adapters/aliexpressGlobalAdapter.js';
import { searchYandexMarket } from '../adapters/yandexMarketAdapter.js';
import { searchOzon } from '../adapters/ozonAdapter.js';

const RU_ADAPTERS = {
  aliexpress_ru: searchAliExpressRu,
  yandex: searchYandexMarket,
  ozon: searchOzon,
};

export async function aggregateSearch({ query, region = 'RU', marketplaces = [] }) {
  const cleanQuery = String(query).trim().toLowerCase();

  if (region === 'GLOBAL') {
    const cacheKey = `search:v3:GLOBAL:${cleanQuery}`;
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const items = await searchAliExpressGlobal(cleanQuery, 20);
    if (items.length > 0) {
      await redis.setEx(cacheKey, 900, JSON.stringify(items));
    }
    return items;
  }

  // Для контура RU опрашиваем выбранные площадки параллельно
  const activeKeys =
    Array.isArray(marketplaces) && marketplaces.length > 0
      ? marketplaces.filter((m) => RU_ADAPTERS[m])
      : Object.keys(RU_ADAPTERS);

  if (activeKeys.length === 0) return [];

  const sortedKeys = [...activeKeys].sort();
  const cacheKey = `search:v3:RU:${sortedKeys.join(',')}:${cleanQuery}`;

  const cached = await redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const tasks = sortedKeys.map((key) => RU_ADAPTERS[key](cleanQuery, 15));
  const settled = await Promise.allSettled(tasks);

  const combined = [];
  settled.forEach((result, idx) => {
    if (result.status === 'fulfilled' && Array.isArray(result.value)) {
      combined.push(...result.value);
    } else {
      console.warn(`Adapter ${sortedKeys[idx]} failed:`, result.reason?.message || 'Unknown error');
    }
  });

  if (combined.length > 0) {
    await redis.setEx(cacheKey, 900, JSON.stringify(combined));
  }

  return combined;
}
