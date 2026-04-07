# Smart Cache — B2B Phone Number Caching Layer

A Node.js/TypeScript module that acts as a "Smart Cache" wrapper around a mock 3rd-party phone finder API, designed for the Scalelist trial task.

## Features

- **Multi-tier cache key strategy** — handles sparse inputs by generating multiple keys per request
- **365-day TTL** — cached results expire after one year
- **Thundering herd protection** — concurrent identical requests trigger only one provider call
- **Cross-input cache hits** — Request A with LinkedIn URL and Request B with Name + Domain for the same person share cache entries

## Cache Key Strategy

The core challenge is that users can query with any combination of 9 inputs. Two requests for the same person may provide completely different fields.

**Solution:** Generate multiple cache keys per request, one per "identity tier":

| Tier | Key Format | Example |
|------|-----------|---------|
| 1 | `lid:{linkedin_id}` | `lid:li_551039809` |
| 2 | `lurl:{url_slug}` | `lurl:elena-patel-13` |
| 3 | `email:{email}` | `email:elena.patel@dataloop.com` |
| 4 | `name_web:{first}\|{last}\|{website}` | `name_web:elena\|patel\|dataloop.com` |
| 5 | `name_co:{first}\|{last}\|{company}` | `name_co:elena\|patel\|dataloop` |

**On lookup:** Check ALL generated keys. If ANY key hits a valid cache entry, return it immediately.

**On store:** Save the result under ALL generated keys. Future requests with different input combinations for the same person will hit cache.

**Thundering herd:** A shared in-flight promise map ensures that concurrent cache misses for the same keys only trigger one provider call. All waiting requests resolve with the same result.

## Getting Started

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Build the Project
```bash
npm run build
```

### Step 3: Run Tests
```bash
npm test
```

Tests cover:
- Cache key generation for all tiers
- Cache hit / miss behavior
- Thundering herd (5 concurrent requests → 1 provider call)
- Cross-input deduplication
- CSV sample data simulation

### Step 4: Run Interactive Demo
```bash
npx ts-node tests/demo.ts
```

The demo showcases:
- Multi-tier cache key generation strategy
- Cache miss → provider call → cache hit flow
- Cross-input cache hits (different inputs, same person)
- Thundering herd protection with concurrent requests
- Structured logging with color-coded output

### Step 5: Use the Module
```typescript
import { getPhoneNumber } from './dist/index.js';

const result = await getPhoneNumber({
  firstName: 'Elena',
  lastName: 'Patel',
  companyWebsite: 'dataloop.com'
});
```

## Project Structure

```
src/
  types.ts            — TypeScript interfaces
  cacheKeyStrategy.ts — Multi-tier cache key generation
  mockProvider.ts     — Mock 3rd-party API (2s delay)
  smartCache.ts       — Main getPhoneNumber() with cache + dedup
  index.ts            — Public exports
tests/
  smartCache.test.ts  — Comprehensive test suite
```
