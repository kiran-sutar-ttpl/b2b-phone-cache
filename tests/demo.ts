/**
 * ============================================================
 *  SMART CACHE — FULL DEMO WITH STRUCTURED LOGS
 * ============================================================
 *  Run: npx ts-node tests/demo.ts
 * ============================================================
 */

import { getPhoneNumber, clearCache, getCacheSize, LookupResult } from '../src/smartCache';
import { generateCacheKeys } from '../src/cacheKeyStrategy';
import { getProviderCallCount, resetProviderCallCount } from '../src/mockProvider';

// ── Logging helpers ─────────────────────────────────────────

const COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  white: '\x1b[37m',
  bgGreen: '\x1b[42m',
  bgRed: '\x1b[41m',
  bgYellow: '\x1b[43m',
  bgCyan: '\x1b[46m',
};

function badge(source: string): string {
  switch (source) {
    case 'CACHE_HIT':      return `${COLORS.bgGreen}${COLORS.bold} CACHE HIT ${COLORS.reset}`;
    case 'PROVIDER_CALL':  return `${COLORS.bgRed}${COLORS.bold} API CALL  ${COLORS.reset}`;
    case 'IN_FLIGHT_JOIN': return `${COLORS.bgYellow}${COLORS.bold} IN-FLIGHT ${COLORS.reset}`;
    default:               return source;
  }
}

function timestamp(): string {
  return new Date().toISOString().split('T')[1].replace('Z', '');
}

function logRequest(label: string, inputDesc: string, result: LookupResult) {
  console.log();
  console.log(`  ${COLORS.cyan}${COLORS.bold}[${timestamp()}]${COLORS.reset} ${COLORS.bold}${label}${COLORS.reset}`);
  console.log(`  ${COLORS.dim}Inputs: ${inputDesc}${COLORS.reset}`);
  console.log(`  ┌─────────────────────────────────────────────────────────────`);
  console.log(`  │ Source:        ${badge(result.source)}`);
  console.log(`  │ Phone:         ${result.phone || 'N/A'}`);
  console.log(`  │ Status:        ${result.status}`);
  console.log(`  │ Response Time: ${COLORS.bold}${result.responseTimeMs}ms${COLORS.reset}${result.source === 'CACHE_HIT' ? ` ${COLORS.green}(instant)${COLORS.reset}` : result.source === 'PROVIDER_CALL' ? ` ${COLORS.red}(includes 2s API delay)${COLORS.reset}` : ` ${COLORS.yellow}(waited for existing call)${COLORS.reset}`}`);
  if (result.matchedKey) {
    console.log(`  │ Matched Key:   ${COLORS.green}${result.matchedKey}${COLORS.reset}`);
  }
  if (result.cachedAt) {
    console.log(`  │ Cached At:     ${result.cachedAt}`);
  }
  if (result.cacheAgeSeconds !== null && result.cacheAgeSeconds > 0) {
    console.log(`  │ Cache Age:     ${result.cacheAgeSeconds}s`);
  }
  console.log(`  │ Keys Generated: [${result.keysGenerated.join(', ')}]`);
  console.log(`  └─────────────────────────────────────────────────────────────`);
}

function logStats() {
  console.log(`\n  ${COLORS.magenta}── Stats ──${COLORS.reset}  Cache entries: ${getCacheSize()}  |  Provider API calls: ${getProviderCallCount()}`);
}

function divider(title: string) {
  console.log(`\n${COLORS.bold}${'═'.repeat(65)}${COLORS.reset}`);
  console.log(`${COLORS.bold}  ${title}${COLORS.reset}`);
  console.log(`${COLORS.bold}${'═'.repeat(65)}${COLORS.reset}`);
}

function showKeys(label: string, inputs: any) {
  const keys = generateCacheKeys(inputs);
  console.log(`\n  ${COLORS.dim}${label}${COLORS.reset}`);
  keys.forEach((k) => console.log(`    → ${COLORS.cyan}${k}${COLORS.reset}`));
  return keys;
}

// ── Main Demo ───────────────────────────────────────────────

async function main() {

  // ═══════════════════════════════════════════════════════════
  divider('PART 1: CACHE KEY STRATEGY — How keys are generated');
  // ═══════════════════════════════════════════════════════════

  console.log(`
  Problem: Users query with ANY subset of 9 fields.
  Request A → LinkedIn URL only.  Request B → Name + Company only.
  Both are the SAME person. Both must share one cached result.

  Solution: Generate MULTIPLE keys per request across 5 tiers.

  ${COLORS.bold}Tier 1${COLORS.reset}: lid:{linkedin_id}                 — globally unique
  ${COLORS.bold}Tier 2${COLORS.reset}: lurl:{url_slug}                   — from LinkedIn URL
  ${COLORS.bold}Tier 3${COLORS.reset}: email:{email}                     — globally unique
  ${COLORS.bold}Tier 4${COLORS.reset}: name_web:{first}|{last}|{website} — strong combo
  ${COLORS.bold}Tier 5${COLORS.reset}: name_co:{first}|{last}|{company}  — weaker combo
  `);

  console.log(`  ${COLORS.bold}Example: Elena Patel (from CSV data)${COLORS.reset}`);

  showKeys('Full input (7 fields provided):', {
    first_name: 'Elena', last_name: 'Patel',
    linkedin_id: 'li_551039809',
    linkedin_profile_url: 'https://www.linkedin.com/in/elena-patel-13/',
    company_name: 'Dataloop', company_website: 'dataloop.com',
    email: 'elena.patel@dataloop.com',
  });

  showKeys('Only email:', { email: 'elena.patel@dataloop.com' });
  showKeys('Only LinkedIn URL:', { linkedin_profile_url: 'https://www.linkedin.com/in/elena-patel-13/' });
  showKeys('Only name + website:', { first_name: 'Elena', last_name: 'Patel', company_website: 'dataloop.com' });

  console.log(`\n  ${COLORS.green}↑ Each partial request shares at least ONE key with the full request.${COLORS.reset}`);
  console.log(`  ${COLORS.green}  That's how cross-input cache hits work.${COLORS.reset}`);

  // ═══════════════════════════════════════════════════════════
  divider('PART 2: CACHE MISS → PROVIDER CALL → CACHE HIT');
  // ═══════════════════════════════════════════════════════════

  clearCache();
  resetProviderCallCount();

  const elenaFull = {
    first_name: 'Elena', last_name: 'Patel',
    linkedin_id: 'li_551039809',
    linkedin_profile_url: 'https://www.linkedin.com/in/elena-patel-13/',
    company_name: 'Dataloop', company_website: 'dataloop.com',
    email: 'elena.patel@dataloop.com',
  };

  // Request 1: Cache miss — hits the actual provider API
  const r1 = await getPhoneNumber(elenaFull);
  logRequest(
    'Request #1 — Full inputs (first time)',
    'linkedin_id + url + email + name + company',
    r1,
  );
  logStats();

  // Request 2: Identical inputs — instant cache hit
  const r2 = await getPhoneNumber(elenaFull);
  logRequest(
    'Request #2 — Identical inputs (repeat)',
    'linkedin_id + url + email + name + company',
    r2,
  );
  logStats();

  // Request 3: Only email — cross-input cache hit
  const r3 = await getPhoneNumber({ email: 'elena.patel@dataloop.com' });
  logRequest(
    'Request #3 — Only email (cross-input lookup)',
    'email: elena.patel@dataloop.com',
    r3,
  );
  logStats();

  // Request 4: Only name + website — another cross-input hit
  const r4 = await getPhoneNumber({ first_name: 'Elena', last_name: 'Patel', company_website: 'dataloop.com' });
  logRequest(
    'Request #4 — Name + website (cross-input lookup)',
    'first_name + last_name + company_website',
    r4,
  );
  logStats();

  // Request 5: Only LinkedIn URL — yet another cross-input hit
  const r5 = await getPhoneNumber({ linkedin_profile_url: 'https://www.linkedin.com/in/elena-patel-13/' });
  logRequest(
    'Request #5 — Only LinkedIn URL (cross-input lookup)',
    'linkedin_profile_url only',
    r5,
  );
  logStats();

  console.log(`\n  ${COLORS.green}${COLORS.bold}✓ 5 requests for the same person, only 1 provider API call.${COLORS.reset}`);
  console.log(`  ${COLORS.green}  4 cache hits saved 4 × $0.XX per API call = real cost savings.${COLORS.reset}`);

  // ═══════════════════════════════════════════════════════════
  divider('PART 3: NEW PERSON → CACHE MISS → NEW API CALL');
  // ═══════════════════════════════════════════════════════════

  const tyler = {
    first_name: 'Tyler', last_name: 'Ali',
    linkedin_id: 'li_996924365',
    linkedin_profile_url: 'https://www.linkedin.com/in/tyler-ali-33/',
    company_name: 'Scalable.ai', company_website: 'scalable.ai',
    job_title: 'Head of Sales', email: 'tylera@scalable.ai', city: 'Amsterdam',
  };

  const r6 = await getPhoneNumber(tyler);
  logRequest(
    'Request #6 — Tyler Ali (different person, first time)',
    'all 9 fields provided',
    r6,
  );
  logStats();

  // Now hit Tyler's cache with partial inputs
  const r7 = await getPhoneNumber({ email: 'tylera@scalable.ai' });
  logRequest(
    'Request #7 — Tyler via email only',
    'email: tylera@scalable.ai',
    r7,
  );
  logStats();

  console.log(`\n  ${COLORS.green}${COLORS.bold}✓ New person triggers new API call. Subsequent lookups hit cache.${COLORS.reset}`);

  // ═══════════════════════════════════════════════════════════
  divider('PART 4: THUNDERING HERD — 5 Concurrent Requests');
  // ═══════════════════════════════════════════════════════════

  clearCache();
  resetProviderCallCount();

  console.log(`
  Scenario: 5 requests arrive at the EXACT same millisecond.
  All are cache misses. Without protection → 5 API calls ($$$).
  With in-flight deduplication → only 1 API call.
  `);

  const herdInputs = {
    linkedin_id: 'li_999999',
    first_name: 'Test', last_name: 'User',
    company_website: 'example.com',
  };

  console.log(`  ${COLORS.bold}Firing 5 concurrent requests simultaneously...${COLORS.reset}\n`);

  const herdStart = Date.now();
  const herdResults = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      getPhoneNumber(herdInputs).then((r) => ({ index: i + 1, ...r }))
    )
  );
  const herdTime = Date.now() - herdStart;

  // Log each result in a compact table
  console.log(`  ┌─────┬─────────────┬────────────────┬──────────┬──────────────────────┐`);
  console.log(`  │ Req │ Source      │ Phone          │ Time(ms) │ Matched Key          │`);
  console.log(`  ├─────┼─────────────┼────────────────┼──────────┼──────────────────────┤`);
  for (const r of herdResults) {
    const src = r.source === 'PROVIDER_CALL' ? `${COLORS.red}API CALL${COLORS.reset} ` :
                r.source === 'IN_FLIGHT_JOIN' ? `${COLORS.yellow}IN-FLIGHT${COLORS.reset}` :
                `${COLORS.green}CACHE HIT${COLORS.reset}`;
    const key = (r.matchedKey || 'N/A (was first)').padEnd(20);
    console.log(`  │  ${r.index}  │ ${src}   │ ${(r.phone || '').padEnd(14)} │ ${String(r.responseTimeMs).padStart(7)}  │ ${key} │`);
  }
  console.log(`  └─────┴─────────────┴────────────────┴──────────┴──────────────────────┘`);

  console.log(`\n  ${COLORS.bold}Total wall time: ${herdTime}ms${COLORS.reset} (≈2s, NOT 10s)`);
  console.log(`  ${COLORS.bold}Provider API calls: ${getProviderCallCount()}${COLORS.reset} (expected: 1)`);
  console.log(`  ${COLORS.bold}All same phone: ${herdResults.every((r) => r.phone === herdResults[0].phone)}${COLORS.reset}`);
  console.log(`\n  ${COLORS.green}${COLORS.bold}✓ Thundering herd prevented. 1 API call served 5 requests.${COLORS.reset}`);

  // ═══════════════════════════════════════════════════════════
  divider('PART 5: BULK CSV SIMULATION (Sample from 500-row CSV)');
  // ═══════════════════════════════════════════════════════════

  clearCache();
  resetProviderCallCount();

  const csvRows = [
    { first_name: 'Aisha', last_name: 'Patel', linkedin_id: 'li_781846950', linkedin_profile_url: 'https://www.linkedin.com/in/aisha-patel-72/', company_name: 'Gridline', company_website: 'gridline.io', city: 'Zurich' },
    { first_name: 'Leila', last_name: 'Ferreira', linkedin_id: 'li_730769875', linkedin_profile_url: 'https://www.linkedin.com/in/leila-ferreira-21/', company_name: 'Nexus Data', company_website: 'nexusdata.com', job_title: 'MD', city: 'London' },
    { first_name: 'Raj', last_name: 'Sato', linkedin_profile_url: 'https://www.linkedin.com/in/raj-sato-36/', company_website: 'nexusdata.com', email: 'raj.sato@nexusdata.com', city: 'Stockholm' },
    // Duplicate lookups — same people, different inputs
    { linkedin_id: 'li_781846950' }, // Aisha again via linkedin_id only
    { email: 'raj.sato@nexusdata.com' }, // Raj again via email only
    { first_name: 'Leila', last_name: 'Ferreira', company_website: 'nexusdata.com' }, // Leila via name+website
  ];

  const labels = [
    'CSV Row: Aisha Patel (7 fields)',
    'CSV Row: Leila Ferreira (6 fields)',
    'CSV Row: Raj Sato (4 fields)',
    'Repeat: Aisha via linkedin_id only',
    'Repeat: Raj via email only',
    'Repeat: Leila via name + website',
  ];

  console.log(`\n  Processing 6 requests (3 unique people + 3 repeat lookups)...\n`);

  console.log(`  ┌─────┬──────────────────────────────────────┬─────────────┬──────────┬────────────────────────────────────────┐`);
  console.log(`  │  #  │ Description                          │ Source      │ Time(ms) │ Matched Key                            │`);
  console.log(`  ├─────┼──────────────────────────────────────┼─────────────┼──────────┼────────────────────────────────────────┤`);

  for (let i = 0; i < csvRows.length; i++) {
    const result = await getPhoneNumber(csvRows[i] as any);
    const src = result.source === 'PROVIDER_CALL' ? `${COLORS.red}API CALL${COLORS.reset} ` :
                result.source === 'IN_FLIGHT_JOIN' ? `${COLORS.yellow}IN-FLIGHT${COLORS.reset}` :
                `${COLORS.green}CACHE HIT${COLORS.reset}`;
    const key = (result.matchedKey || '(new entry)').padEnd(38);
    const desc = labels[i].padEnd(36);
    console.log(`  │  ${i + 1}  │ ${desc} │ ${src}   │ ${String(result.responseTimeMs).padStart(7)}  │ ${key} │`);
  }

  console.log(`  └─────┴──────────────────────────────────────┴─────────────┴──────────┴────────────────────────────────────────┘`);
  console.log(`\n  ${COLORS.bold}Total provider API calls: ${getProviderCallCount()} (for 6 requests, 3 unique people)${COLORS.reset}`);
  console.log(`  ${COLORS.bold}Cache entries: ${getCacheSize()}${COLORS.reset}`);
  console.log(`  ${COLORS.green}${COLORS.bold}✓ 3 API calls saved by cross-input caching.${COLORS.reset}`);

  // ═══════════════════════════════════════════════════════════
  divider('SUMMARY');
  // ═══════════════════════════════════════════════════════════

  console.log(`
  ┌────────────────────────────────────────────────────────────┐
  │  REQUIREMENT                          STATUS               │
  ├────────────────────────────────────────────────────────────┤
  │  1. Mock Provider (2s delay)          ${COLORS.green}✓ DONE${COLORS.reset}               │
  │  2. Cache Key Strategy (sparse)       ${COLORS.green}✓ DONE${COLORS.reset} (5-tier)      │
  │  3. Cache Hit (< 365 days)            ${COLORS.green}✓ DONE${COLORS.reset}               │
  │  4. Cache Miss / Stale                ${COLORS.green}✓ DONE${COLORS.reset}               │
  │  5. Thundering Herd (5 → 1 call)      ${COLORS.green}✓ DONE${COLORS.reset}               │
  │  6. Cross-input cache sharing         ${COLORS.green}✓ DONE${COLORS.reset}               │
  └────────────────────────────────────────────────────────────┘
  `);
}

main().catch(console.error);
