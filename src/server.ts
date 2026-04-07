import http from 'http';
import { getPhoneNumber, clearCache, inspectCache, getCacheSize } from './smartCache';
import { generateCacheKeys } from './cacheKeyStrategy';
import { getProviderCallCount, resetProviderCallCount } from './mockProvider';
import { PhoneFinderInputs } from './types';

const PORT = 3000;

function parseBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

function json(res: http.ServerResponse, status: number, body: any) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body, null, 2));
}

const server = http.createServer(async (req, res) => {
  const url = req.url || '';
  const method = req.method || '';

  try {
    // POST /api/phone — single lookup
    if (method === 'POST' && url === '/api/phone') {
      const inputs: PhoneFinderInputs = await parseBody(req);
      const keys = generateCacheKeys(inputs);
      const callsBefore = getProviderCallCount();
      const start = Date.now();

      const result = await getPhoneNumber(inputs);

      const elapsed = Date.now() - start;
      const cacheHit = getProviderCallCount() === callsBefore;

      return json(res, 200, {
        ...result,
        _meta: {
          cacheHit,
          responseTimeMs: elapsed,
          keysGenerated: keys,
          providerCallsMade: getProviderCallCount(),
        },
      });
    }

    // POST /api/phone/thundering-herd-demo — fires 5 concurrent calls
    if (method === 'POST' && url === '/api/phone/thundering-herd-demo') {
      const inputs: PhoneFinderInputs = await parseBody(req);

      // Clear cache so we start fresh for this demo
      clearCache();
      resetProviderCallCount();

      const callsBefore = getProviderCallCount();
      const start = Date.now();

      // Fire 5 concurrent requests
      const promises = Array.from({ length: 5 }, (_, i) =>
        getPhoneNumber(inputs).then((r) => ({ requestIndex: i, ...r }))
      );
      const results = await Promise.all(promises);

      const elapsed = Date.now() - start;
      const totalProviderCalls = getProviderCallCount() - callsBefore;

      return json(res, 200, {
        message: `5 concurrent requests completed in ${elapsed}ms`,
        providerCallsMade: totalProviderCalls,
        expectedProviderCalls: 1,
        thunderingHerdPrevented: totalProviderCalls === 1,
        results,
      });
    }

    // GET /api/cache/stats
    if (method === 'GET' && url === '/api/cache/stats') {
      const cache = inspectCache();
      const keys = Array.from(cache.keys());
      return json(res, 200, {
        cacheSize: getCacheSize(),
        providerCallsMade: getProviderCallCount(),
        keys,
      });
    }

    // DELETE /api/cache
    if (method === 'DELETE' && url === '/api/cache') {
      clearCache();
      resetProviderCallCount();
      return json(res, 200, { message: 'Cache cleared, provider call count reset' });
    }

    json(res, 404, { error: 'Not found' });
  } catch (err: any) {
    json(res, 400, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  Smart Cache API server running at http://localhost:${PORT}`);
  console.log(`\n  Endpoints:`);
  console.log(`    POST /api/phone                        — Single phone lookup`);
  console.log(`    POST /api/phone/thundering-herd-demo   — 5 concurrent calls demo`);
  console.log(`    GET  /api/cache/stats                  — View cache state`);
  console.log(`    DELETE /api/cache                      — Clear cache\n`);
});
