import { getPhoneNumber, clearCache, getCacheSize } from '../src/smartCache';
import { generateCacheKeys } from '../src/cacheKeyStrategy';
import { resetProviderCallCount, getProviderCallCount } from '../src/mockProvider';

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`  \x1b[32mPASS\x1b[0m: ${name}`);
  } catch (err: any) {
    console.error(`  \x1b[31mFAIL\x1b[0m: ${name} — ${err.message}`);
    process.exitCode = 1;
  }
}

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

async function runTests() {
  console.log('\n=== Cache Key Strategy Tests ===\n');

  await test('LinkedIn ID generates lid: key', async () => {
    const keys = generateCacheKeys({ linkedin_id: 'li_123' });
    assert(keys.includes('lid:li_123'), 'Missing lid key');
  });

  await test('LinkedIn URL generates lurl: key from slug', async () => {
    const keys = generateCacheKeys({
      linkedin_profile_url: 'https://www.linkedin.com/in/john-doe-99/',
    });
    assert(keys.some((k) => k.startsWith('lurl:')), 'Missing lurl key');
    assert(keys.includes('lurl:john-doe-99'), 'Slug not extracted correctly');
  });

  await test('Name + company_website generates name_web: key', async () => {
    const keys = generateCacheKeys({
      first_name: 'John',
      last_name: 'Doe',
      company_website: 'google.com',
    });
    assert(keys.includes('name_web:john|doe|google.com'), 'Missing name_web key');
  });

  await test('Same person via different inputs shares at least one key', async () => {
    const keysA = generateCacheKeys({
      linkedin_profile_url: 'https://www.linkedin.com/in/elena-patel-13/',
      linkedin_id: 'li_551039809',
    });
    const keysB = generateCacheKeys({
      first_name: 'Elena',
      last_name: 'Patel',
      company_website: 'dataloop.com',
      linkedin_id: 'li_551039809',
    });
    const shared = keysA.filter((k) => keysB.includes(k));
    assert(shared.length > 0, 'No shared keys between requests for same person');
  });

  await test('Empty inputs produce no keys', async () => {
    const keys = generateCacheKeys({});
    assert(keys.length === 0, 'Should produce no keys for empty input');
  });

  console.log('\n=== Cache Hit / Miss Tests ===\n');

  clearCache();
  resetProviderCallCount();

  await test('First call is a cache miss (calls provider)', async () => {
    const result = await getPhoneNumber({
      linkedin_id: 'li_781846950',
      first_name: 'Aisha',
      last_name: 'Patel',
      company_website: 'gridline.io',
    });
    assert(result.status === 'found', 'Expected found status');
    assert(result.phone !== null, 'Expected a phone number');
    assert(result.source === 'PROVIDER_CALL', `Expected PROVIDER_CALL, got ${result.source}`);
    assert(getProviderCallCount() === 1, 'Provider should be called once');
  });

  await test('Second call with same inputs is a cache hit', async () => {
    const result = await getPhoneNumber({
      linkedin_id: 'li_781846950',
      first_name: 'Aisha',
      last_name: 'Patel',
      company_website: 'gridline.io',
    });
    assert(result.status === 'found', 'Expected found status');
    assert(result.source === 'CACHE_HIT', `Expected CACHE_HIT, got ${result.source}`);
    assert(result.responseTimeMs < 50, `Expected <50ms, got ${result.responseTimeMs}ms`);
    assert(getProviderCallCount() === 1, 'Provider should NOT be called again');
  });

  await test('Request with different inputs for same person hits cache (via linkedin_id)', async () => {
    const result = await getPhoneNumber({
      linkedin_id: 'li_781846950',
    });
    assert(result.source === 'CACHE_HIT', `Expected CACHE_HIT, got ${result.source}`);
    assert(result.matchedKey === 'lid:li_781846950', `Matched wrong key: ${result.matchedKey}`);
    assert(getProviderCallCount() === 1, 'Provider should NOT be called again');
  });

  console.log('\n=== Thundering Herd Test ===\n');

  clearCache();
  resetProviderCallCount();

  await test('5 concurrent requests trigger only 1 provider call', async () => {
    const inputs = {
      linkedin_id: 'li_999999',
      first_name: 'Test',
      last_name: 'User',
      company_website: 'example.com',
    };

    const promises = Array.from({ length: 5 }, () => getPhoneNumber(inputs));
    const results = await Promise.all(promises);

    const firstPhone = results[0].phone;
    assert(results.every((r) => r.phone === firstPhone), 'All results should be identical');
    assert(getProviderCallCount() === 1, `Provider called ${getProviderCallCount()} times, expected 1`);

    const apiCalls = results.filter((r) => r.source === 'PROVIDER_CALL').length;
    const inFlightJoins = results.filter((r) => r.source === 'IN_FLIGHT_JOIN').length;
    assert(apiCalls === 1, `Expected 1 PROVIDER_CALL, got ${apiCalls}`);
    assert(inFlightJoins === 4, `Expected 4 IN_FLIGHT_JOIN, got ${inFlightJoins}`);
  });

  console.log('\n=== Cross-Input Deduplication Test ===\n');

  clearCache();
  resetProviderCallCount();

  await test('Concurrent requests with overlapping keys deduplicate', async () => {
    const reqA = getPhoneNumber({ linkedin_id: 'li_888888' });
    const reqB = getPhoneNumber({
      linkedin_id: 'li_888888',
      first_name: 'Jane',
      last_name: 'Doe',
      company_website: 'corp.com',
    });
    const [a, b] = await Promise.all([reqA, reqB]);
    assert(a.phone === b.phone, 'Both should return same phone');
    assert(getProviderCallCount() === 1, `Provider called ${getProviderCallCount()} times, expected 1`);
  });

  console.log('\n=== CSV Data Simulation ===\n');

  clearCache();
  resetProviderCallCount();

  await test('Process sample CSV rows and demonstrate caching', async () => {
    const result1 = await getPhoneNumber({
      first_name: 'Elena',
      last_name: 'Patel',
      linkedin_id: 'li_551039809',
      linkedin_profile_url: 'https://www.linkedin.com/in/elena-patel-13/',
      company_name: 'Dataloop',
      company_website: 'dataloop.com',
      email: 'elena.patel@dataloop.com',
    });
    assert(result1.source === 'PROVIDER_CALL', 'First call should be PROVIDER_CALL');
    const callsAfterFirst = getProviderCallCount();

    const result2 = await getPhoneNumber({ email: 'elena.patel@dataloop.com' });
    assert(result2.phone === result1.phone, 'Should return cached phone');
    assert(result2.source === 'CACHE_HIT', 'Should be CACHE_HIT');
    assert(result2.matchedKey === 'email:elena.patel@dataloop.com', `Wrong key: ${result2.matchedKey}`);
    assert(getProviderCallCount() === callsAfterFirst, 'Should not call provider again');

    const result3 = await getPhoneNumber({
      first_name: 'Elena',
      last_name: 'Patel',
      company_website: 'dataloop.com',
    });
    assert(result3.phone === result1.phone, 'Should return cached phone via name+company');
    assert(result3.source === 'CACHE_HIT', 'Should be CACHE_HIT');
    assert(result3.matchedKey === 'name_web:elena|patel|dataloop.com', `Wrong key: ${result3.matchedKey}`);
    assert(getProviderCallCount() === callsAfterFirst, 'Still no extra provider calls');
  });

  console.log('\n=== All tests complete ===\n');
}

runTests();
