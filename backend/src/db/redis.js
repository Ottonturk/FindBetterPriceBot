import { createClient } from 'redis';

const memoryCache = new Map();
const redisUrl = process.env.REDIS_URL;

const rawClient = redisUrl
  ? createClient({
      url: redisUrl,
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    })
  : null;

if (rawClient) {
  rawClient.on('error', (err) => console.warn('Redis warning:', err.message));
}

export const redis = {
  get isOpen() {
    return Boolean(rawClient?.isOpen);
  },
  async ping() {
    if (rawClient?.isOpen) return rawClient.ping();
    return 'PONG_MEM';
  },
  async get(key) {
    if (rawClient?.isOpen) return rawClient.get(key);
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value;
  },
  async setEx(key, ttlSec, value) {
    if (rawClient?.isOpen) return rawClient.setEx(key, ttlSec, value);
    memoryCache.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
  },
};

export async function connectRedis() {
  if (!rawClient) return;
  try {
    if (!rawClient.isOpen) await rawClient.connect();
  } catch (err) {
    console.warn('Redis unavailable, falling back to memory cache:', err.message);
  }
}
