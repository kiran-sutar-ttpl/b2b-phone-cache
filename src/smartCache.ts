import { PhoneFinderInputs, ProviderResponse, CacheEntry } from './types';
import { generateCacheKeys } from './cacheKeyStrategy';
import { fetchFromProvider } from './mockProvider';

const CACHE_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 365 days

// The cache store: each key maps to a shared CacheEntry
const cache = new Map<string, CacheEntry>();

// In-flight request deduplication (thundering herd protection)
// Maps a cache key to a pending Promise so concurrent requests share one provider call
const inFlight = new Map<string, Promise<ProviderResponse>>();

export interface LookupResult {
  phone: string | null;
  status: 'found' | 'not found';
  source: 'CACHE_HIT' | 'PROVIDER_CALL' | 'IN_FLIGHT_JOIN';
  matchedKey: string | null;
  keysGenerated: string[];
  responseTimeMs: number;
  cachedAt: string | null;       // ISO timestamp of when the cache entry was stored
  cacheAgeSeconds: number | null;
}

export async function getPhoneNumber(inputs: PhoneFinderInputs): Promise<LookupResult> {
  const start = Date.now();
  const keys = generateCacheKeys(inputs);

  if (keys.length === 0) {
    const response = await fetchFromProvider(inputs);
    return {
      ...response,
      source: 'PROVIDER_CALL',
      matchedKey: null,
      keysGenerated: [],
      responseTimeMs: Date.now() - start,
      cachedAt: null,
      cacheAgeSeconds: null,
    };
  }

  // 1. Check cache: if ANY key hits a valid (non-stale) entry, return it
  const now = Date.now();
  for (const key of keys) {
    const entry = cache.get(key);
    if (entry && (now - entry.timestamp) < CACHE_TTL_MS) {
      return {
        ...entry.response,
        source: 'CACHE_HIT',
        matchedKey: key,
        keysGenerated: keys,
        responseTimeMs: Date.now() - start,
        cachedAt: new Date(entry.timestamp).toISOString(),
        cacheAgeSeconds: Math.round((now - entry.timestamp) / 1000),
      };
    }
  }

  // 2. Check in-flight: if any key has a pending request, wait for it
  for (const key of keys) {
    const pending = inFlight.get(key);
    if (pending) {
      const response = await pending;
      return {
        ...response,
        source: 'IN_FLIGHT_JOIN',
        matchedKey: key,
        keysGenerated: keys,
        responseTimeMs: Date.now() - start,
        cachedAt: null,
        cacheAgeSeconds: null,
      };
    }
  }

  // 3. Cache miss — call provider, but deduplicate with a shared promise
  const promise = fetchFromProvider(inputs).then((response) => {
    const entry: CacheEntry = {
      response,
      timestamp: Date.now(),
      keys,
    };
    for (const key of keys) {
      cache.set(key, entry);
    }
    for (const key of keys) {
      inFlight.delete(key);
    }
    return response;
  });

  // Register ALL keys as in-flight
  for (const key of keys) {
    inFlight.set(key, promise);
  }

  const response = await promise;
  return {
    ...response,
    source: 'PROVIDER_CALL',
    matchedKey: null,
    keysGenerated: keys,
    responseTimeMs: Date.now() - start,
    cachedAt: new Date().toISOString(),
    cacheAgeSeconds: 0,
  };
}

// Utility exports for testing
export function clearCache(): void {
  cache.clear();
  inFlight.clear();
}

export function getCacheSize(): number {
  return cache.size;
}

export function inspectCache(): Map<string, CacheEntry> {
  return cache;
}
