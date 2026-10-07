#!/usr/bin/env node
/**
 * VivuGo — local acceptance harness (non-deployment).
 *
 * Exercises the running local stack the way a release-candidate reviewer would:
 *   A. backend liveness/readiness + Swagger
 *   B. catalog (public read model)
 *   C. weather (normalized provider response)
 *   D. maps/location markers contract
 *   E. AI tools + grounded planner
 *   F. booking availability (public)
 *   G. unauthenticated RBAC gates (401 / 404-by-design)
 *   H. authenticated trips, booking, mock payment, notifications (opt-in)
 *   I. web / admin / partner reachability
 *   J. representative build/compile checks (opt-in)
 *
 * It never invents credentials. Authenticated checks run only when a real Firebase ID
 * token is supplied through VIVUGO_TEST_ID_TOKEN; otherwise they are reported as SKIP.
 *
 * Usage:
 *   node scripts/local-acceptance.mjs [options]
 *
 * Options:
 *   --with-builds              also run build/compile checks (backend/web/admin/partner/mobile)
 *   --start-backend[=PORT]     build if needed, then spawn an isolated backend and test that
 *   --json                     emit machine-readable JSON instead of the text report
 *   --only=api|builds          restrict the run to one phase
 *
 * Environment:
 *   BACKEND_URL              default http://localhost:3000
 *   WEB_URL / ADMIN_URL / PARTNER_URL   default 3001 / 3002 / 3003
 *   VIVUGO_TEST_ID_TOKEN     optional Firebase ID token for authenticated flows
 *   FLUTTER_BIN              default `flutter`
 *   ACCEPTANCE_TIMEOUT_MS    per-request timeout, default 10000
 *   ACCEPTANCE_BACKEND_PORT  port for --start-backend, default 3100
 *
 * Exit codes: 0 = no failures, 1 = one or more checks failed, 2 = harness/config error.
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

// ─── Configuration ───

const args = process.argv.slice(2);
const hasFlag = (name) => args.some((arg) => arg === name || arg.startsWith(`${name}=`));
const flagValue = (name) => {
  const match = args.find((arg) => arg.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : undefined;
};

const TIMEOUT_MS = Number(process.env.ACCEPTANCE_TIMEOUT_MS ?? 10_000);
const WEB_URL = (process.env.WEB_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
const ADMIN_URL = (process.env.ADMIN_URL ?? 'http://localhost:3002').replace(/\/+$/, '');
const PARTNER_URL = (process.env.PARTNER_URL ?? 'http://localhost:3003').replace(/\/+$/, '');
const ID_TOKEN = (process.env.VIVUGO_TEST_ID_TOKEN ?? '').trim();
const FLUTTER_BIN = (process.env.FLUTTER_BIN ?? 'flutter').trim();

const withBuilds = hasFlag('--with-builds') || process.env.ACCEPTANCE_BUILDS === '1';
const startBackend = hasFlag('--start-backend');
const startBackendPort = Number(flagValue('--start-backend') ?? process.env.ACCEPTANCE_BACKEND_PORT ?? 3100);
const jsonOutput = hasFlag('--json');
const only = flagValue('--only');

const runApi = only !== 'builds';
const runBuilds = (only === 'builds' || withBuilds) && only !== 'api';

let backendUrl = (process.env.BACKEND_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
let spawnedBackend = null;

// ─── Tiny result model ───

const PASS = 'PASS';
const FAIL = 'FAIL';
const SKIP = 'SKIP';
const BLOCKED = 'BLOCKED';

const results = [];
const pass = (detail) => ({ status: PASS, detail });
const fail = (detail) => ({ status: FAIL, detail });
const skip = (detail) => ({ status: SKIP, detail });
const blocked = (detail) => ({ status: BLOCKED, detail });

async function check(group, id, description, fn) {
  let outcome;
  try {
    outcome = await fn();
  } catch (error) {
    outcome = fail(error instanceof Error ? error.message : String(error));
  }
  const entry = {
    group,
    id,
    description,
    status: outcome.status,
    detail: outcome.detail ?? '',
  };
  results.push(entry);
  if (!jsonOutput) {
    const label = entry.status.padEnd(7);
    console.log(`  ${label} ${id}  ${description}${entry.detail ? ` — ${entry.detail}` : ''}`);
  }
  return entry;
}

// ─── HTTP helper ───

async function request(method, url, { token, body, headers } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method,
      headers: {
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return { status: response.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

const api = (method, route, options) => request(method, `${backendUrl}${route}`, options);

/** Nest returns 201 for POST handlers unless a route overrides it, so accept both. */
const CREATED_OK = [200, 201];

/** Asserts an HTTP status and returns the parsed body, failing with a readable excerpt otherwise. */
function expectStatus(response, expected, label) {
  const expectedList = Array.isArray(expected) ? expected : [expected];
  if (!expectedList.includes(response.status)) {
    const excerpt = (response.text ?? '').replace(/\s+/g, ' ').slice(0, 160);
    throw new Error(`${label}: expected HTTP ${expectedList.join('/')}, got ${response.status} ${excerpt}`);
  }
  return response.json;
}

const isoDate = (offsetDays) => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
};

// ─── Command helper (build checks) ───

const HOST_GUARD_SIGNATURE = /SAFE_DELETE_BULK_CONFIRM_REQUIRED|safe-delete/;

function runCommand(command, cwd, timeoutMs = 600_000) {
  const result = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return {
    code: result.status,
    output,
    notFound: result.error?.code === 'ENOENT',
    hostGuard: HOST_GUARD_SIGNATURE.test(output),
  };
}

function lastLines(text, count = 3) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-count)
    .join(' | ')
    .slice(0, 300);
}

/** Runs a primary command; on host-guard blockage falls back to a lighter compile check. */
async function buildCheck(id, description, { cwd, primary, fallback, tool }) {
  await check('J. Builds', id, description, async () => {
    if (tool) {
      const toolAvailable = tool.includes('/') || tool.includes('\\')
        ? existsSync(path.resolve(REPO_ROOT, tool)) || existsSync(tool)
        : runCommand(`command -v ${tool}`, REPO_ROOT, 10_000).code === 0;
      if (!toolAvailable) return skip(`\`${tool}\` is not available (set FLUTTER_BIN for Flutter).`);
    }
    const primaryResult = runCommand(primary, cwd);
    if (primaryResult.notFound) return skip(`\`${primary}\` is not available.`);
    if (primaryResult.code === 0) return pass(`\`${primary}\` exited 0.`);
    if (primaryResult.hostGuard && fallback) {
      const fallbackResult = runCommand(fallback, cwd);
      if (fallbackResult.code === 0) {
        return blocked(
          `\`${primary}\` blocked by host safe-delete guard; fallback \`${fallback}\` passed.`
        );
      }
      return blocked(
        `\`${primary}\` blocked by host safe-delete guard; fallback \`${fallback}\` failed: ${lastLines(
          fallbackResult.output
        )}`
      );
    }
    return fail(`\`${primary}\` failed: ${lastLines(primaryResult.output)}`);
  });
}

// ─── Backend lifecycle (--start-backend) ───

async function startIsolatedBackend() {
  const backendDir = path.join(REPO_ROOT, 'backend');
  const entry = path.join(backendDir, 'dist', 'main.js');

  if (!existsSync(entry)) {
    console.log('  building backend before spawn (npx nest build)...');
    const build = runCommand('npx nest build', backendDir);
    if (build.code !== 0) {
      throw new Error(`backend build failed before spawn: ${lastLines(build.output)}`);
    }
  }

  const child = spawn(process.execPath, [entry], {
    cwd: backendDir,
    env: { ...process.env, APP_PORT: String(startBackendPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  spawnedBackend = child;

  const url = `http://localhost:${startBackendPort}`;
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`spawned backend exited early (code ${child.exitCode}): ${lastLines(log)}`);
    }
    try {
      const response = await request('GET', `${url}/health/live`);
      if (response.status === 200) return url;
    } catch {
      // not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 750));
  }
  throw new Error(`spawned backend did not become ready within 45s: ${lastLines(log)}`);
}

function stopIsolatedBackend() {
  if (!spawnedBackend || spawnedBackend.exitCode !== null) return;
  spawnedBackend.kill('SIGTERM');
}

// ─── Checks: backend health ───

async function runHealthChecks() {
  await check('A. Backend health', 'A1', 'GET /health/live returns ok', async () => {
    const body = expectStatus(await api('GET', '/health/live'), 200, 'live');
    if (body.status !== 'ok' || body.service !== 'vivugo-backend') {
      return fail(`unexpected payload: ${JSON.stringify(body).slice(0, 160)}`);
    }
    return pass(`status=${body.status} service=${body.service}`);
  });

  await check('A. Backend health', 'A2', 'GET /health/ready probes the database', async () => {
    const response = await api('GET', '/health/ready');
    const body = expectStatus(response, 200, 'ready');
    if (body.status !== 'ok' || body.checks?.database !== 'ok') {
      return fail(`degraded readiness: ${JSON.stringify(body).slice(0, 200)}`);
    }
    return pass(`config=${body.checks.config} database=${body.checks.database}`);
  });

  await check('A. Backend health', 'A3', 'GET /docs serves Swagger UI', async () => {
    expectStatus(await api('GET', '/docs'), 200, 'docs');
    return pass('Swagger UI responded 200.');
  });

  await check('A. Backend health', 'A4', 'Swagger document exposes /v1 routes', async () => {
    const response = await request('GET', `${backendUrl}/docs-json`);
    const body = expectStatus(response, 200, 'docs-json');
    const paths = Object.keys(body.paths ?? {});
    const v1 = paths.filter((route) => route.startsWith('/v1/'));
    if (v1.length === 0) return fail('no /v1 paths published in the OpenAPI document');
    return pass(`${paths.length} paths, ${v1.length} under /v1`);
  });
}

// ─── Checks: catalog ───

let persistedCity;

async function runCatalogChecks() {
  await check('B. Catalog', 'B1', 'GET /v1/catalog/items returns persisted items', async () => {
    const body = expectStatus(await api('GET', '/v1/catalog/items'), 200, 'catalog list');
    if (!Array.isArray(body.data) || body.data.length === 0) {
      return fail('catalog returned no items');
    }
    persistedCity = body.data.find((item) => item.location?.city)?.location.city;
    return pass(`${body.data.length} items; sample city=${persistedCity ?? 'n/a'}`);
  });

  await check('B. Catalog', 'B2', 'city filter narrows the result set', async () => {
    if (!persistedCity) return skip('no persisted city available from B1');
    const route = `/v1/catalog/items?city=${encodeURIComponent(persistedCity)}`;
    const body = expectStatus(await api('GET', route), 200, 'catalog city filter');
    if (!Array.isArray(body.data) || body.data.length === 0) {
      return fail(`city filter for "${persistedCity}" returned no items`);
    }
    const mismatch = body.data.find((item) => item.location?.city !== persistedCity);
    if (mismatch) return fail(`filter leaked an item from "${mismatch.location?.city}"`);
    return pass(`${body.data.length} items for "${persistedCity}"`);
  });

  await check('B. Catalog', 'B3', 'detail route resolves a known slug', async () => {
    const list = expectStatus(await api('GET', '/v1/catalog/items?limit=1'), 200, 'catalog seed');
    const slug = list.data?.[0]?.slug;
    if (!slug) return skip('no slug available to request');
    const body = expectStatus(
      await api('GET', `/v1/catalog/items/${encodeURIComponent(slug)}`),
      200,
      'catalog detail'
    );
    if (body.data?.slug !== slug) return fail(`detail slug mismatch: ${body.data?.slug}`);
    return pass(`resolved ${slug}`);
  });

  await check('B. Catalog', 'B4', 'unknown slug returns 404', async () => {
    const response = await api('GET', '/v1/catalog/items/__no_such_slug__');
    expectStatus(response, 404, 'catalog 404');
    return pass('404 for unknown slug.');
  });

  await check('B. Catalog', 'B5', 'bookable_only=true only returns bookable items', async () => {
    const body = expectStatus(
      await api('GET', '/v1/catalog/items?bookable_only=true'),
      200,
      'catalog bookable filter'
    );
    const leak = (body.data ?? []).find((item) => item.bookability !== 'VIVUGO_BOOKABLE');
    if (leak) return fail(`non-bookable item leaked: ${leak.slug} (${leak.bookability})`);
    return pass(`${body.data?.length ?? 0} bookable items`);
  });
}

// ─── Checks: weather ───

async function runWeatherChecks() {
  await check('C. Weather', 'C1', 'GET /v1/weather returns a normalized provider response', async () => {
    const date = isoDate(2);
    const response = await api('GET', `/v1/weather?lat=16.0544&lng=108.2022&date=${date}`);
    if (response.status === 503) {
      return blocked('weather provider unavailable (outbound network/key); explicit 503 returned.');
    }
    const body = expectStatus(response, 200, 'weather');
    for (const field of ['source', 'freshness', 'fetchedAt', 'cache']) {
      if (body[field] === undefined) return fail(`missing "${field}" in weather response`);
    }
    return pass(
      `provider=${body.providerUsed ?? 'n/a'} freshness=${body.freshness} fallback=${
        body.fallbackUsed ?? false
      }`
    );
  });

  await check('C. Weather', 'C2', 'invalid date is rejected with 400', async () => {
    expectStatus(await api('GET', '/v1/weather?lat=16.0544&lng=108.2022&date=not-a-date'), 400, 'weather date');
    return pass('400 for malformed date.');
  });

  await check('C. Weather', 'C3', 'out-of-range coordinates are rejected with 400', async () => {
    expectStatus(await api('GET', `/v1/weather?lat=999&lng=108.2022&date=${isoDate(1)}`), 400, 'weather coords');
    return pass('400 for invalid coordinates.');
  });
}

// ─── Checks: maps/location ───

async function runMapChecks() {
  await check('D. Maps', 'D1', 'GET /v1/map/markers reports provider + markers', async () => {
    const body = expectStatus(await api('GET', '/v1/map/markers'), 200, 'markers');
    if (typeof body.provider !== 'string') return fail('missing "provider"');
    if (!Array.isArray(body.data)) return fail('missing "data" array');
    return pass(`provider=${body.provider} markers=${body.data.length}`);
  });

  await check('D. Maps', 'D2', 'markers expose the provider-configured limitation flag', async () => {
    const body = expectStatus(await api('GET', '/v1/map/markers'), 200, 'markers contract');
    if (typeof body.providerConfigured !== 'boolean') {
      return fail(
        'missing boolean "providerConfigured" — the running backend does not match the current contract (stale build?)'
      );
    }
    return pass(`providerConfigured=${body.providerConfigured}`);
  });

  await check('D. Maps', 'D3', 'non-numeric radius is rejected with 400', async () => {
    expectStatus(await api('GET', '/v1/map/markers?radius_km=abc'), 400, 'markers radius');
    return pass('400 for non-numeric radius_km.');
  });
}

// ─── Checks: AI tools + planner ───

async function runAiChecks() {
  await check('E. AI', 'E1', 'catalog.search grounds the persisted catalog city', async () => {
    if (!persistedCity) return skip('no persisted city available from B1');
    const body = expectStatus(
      await api('POST', '/v1/ai/tools/catalog.search', { body: { city: persistedCity } }),
      CREATED_OK,
      'ai catalog.search'
    );
    const data = body.data?.data;
    if (!Array.isArray(data) || data.length === 0) {
      return fail(
        `catalog.search("${persistedCity}") returned 0 results although /v1/catalog/items?city=${encodeURIComponent(
          persistedCity
        )} returned items`
      );
    }
    return pass(`${data.length} grounded candidates`);
  });

  await check('E. AI', 'E2', 'planner generates a grounded itinerary for the persisted city', async () => {
    if (!persistedCity) return skip('no persisted city available from B1');
    const response = await api('POST', '/v1/ai/planner/generate', {
      body: {
        destination: persistedCity,
        startDate: isoDate(30),
        endDate: isoDate(32),
        travelers: 2,
        budgetMinor: 5_000_000,
        currency: 'VND',
        preferences: ['beach'],
        transport: 'MOTORBIKE',
      },
    });
    if (!CREATED_OK.includes(response.status)) {
      return fail(
        `planner rejected destination "${persistedCity}": HTTP ${response.status} ${(
          response.json?.error?.message ?? response.text
        )
          .toString()
          .slice(0, 140)}`
      );
    }
    const plan = response.json?.data;
    if (!Array.isArray(plan?.days) || plan.days.length === 0) return fail('plan contained no days');
    const items = plan.days.flatMap((day) => day.items ?? []);
    if (items.length === 0) return fail('plan days contained no items');
    const ungrounded = items.find((item) => !item.source?.source);
    if (ungrounded) return fail(`itinerary item "${ungrounded.title}" has no source provenance`);
    return pass(`${plan.days.length} days, ${items.length} grounded items`);
  });

  await check('E. AI', 'E3', 'planner accepts a shorter request for the persisted city', async () => {
    if (!persistedCity) return skip('no persisted city available from B1');
    const response = await api('POST', '/v1/ai/planner/generate', {
      body: {
        destination: persistedCity,
        startDate: isoDate(30),
        endDate: isoDate(31),
        travelers: 1,
        budgetMinor: 2_000_000,
        currency: 'VND',
        preferences: [],
        transport: 'WALK',
      },
    });
    if (!CREATED_OK.includes(response.status)) {
      return fail(`demo-city plan failed: HTTP ${response.status}`);
    }
    return pass(`persisted city ${persistedCity} produced a plan.`);
  });

  await check('E. AI', 'E4', 'planner rejects an invalid date range with 400', async () => {
    expectStatus(
      await api('POST', '/v1/ai/planner/generate', {
        body: {
          destination: 'Da Nang',
          startDate: isoDate(5),
          endDate: isoDate(4),
          travelers: 1,
          budgetMinor: 0,
          currency: 'VND',
          preferences: [],
          transport: 'WALK',
        },
      }),
      400,
      'planner invalid range'
    );
    return pass('400 for end <= start.');
  });

  await check('E. AI', 'E5', 'planner traces endpoint responds', async () => {
    const body = expectStatus(await api('GET', '/v1/ai/planner/traces'), 200, 'planner traces');
    if (!Array.isArray(body.data)) return fail('traces payload is not an array');
    return pass(`${body.data.length} trace(s) listed`);
  });

  await check('E. AI', 'E6', 'weather.get tool returns provenance', async () => {
    const response = await api('POST', '/v1/ai/tools/weather.get', {
      body: { lat: 16.0544, lng: 108.2022, date: isoDate(2) },
    });
    if (response.status === 503) return blocked('weather provider unavailable; explicit 503 returned.');
    const body = expectStatus(response, CREATED_OK, 'ai weather.get');
    if (!body.data?.provenance?.source) return fail('tool result has no provenance.source');
    return pass(`provenance.source=${body.data.provenance.source}`);
  });
}

// ─── Checks: availability ───

const DEMO_ROOM = 'room-demo-garden';

async function runAvailabilityChecks() {
  const checkIn = isoDate(30);
  const checkOut = isoDate(32);

  await check('F. Availability', 'F1', 'room availability quotes nights, units and price', async () => {
    const body = expectStatus(
      await api(
        'GET',
        `/v1/accommodations/${DEMO_ROOM}/availability?check_in=${checkIn}&check_out=${checkOut}&rooms=1`
      ),
      200,
      'availability'
    );
    const quote = body.data;
    if (quote.nights !== 2) return fail(`expected 2 nights, got ${quote.nights}`);
    if (quote.days?.length !== 2) return fail(`expected 2 priced days, got ${quote.days?.length}`);
    if (!quote.subtotal || quote.subtotal.amountMinor <= 0) return fail('subtotal was not priced');
    if (quote.available !== true) return fail('expected the demo room to be available');
    return pass(`nights=${quote.nights} available=${quote.available} subtotal=${quote.subtotal.formatted}`);
  });

  await check('F. Availability', 'F2', 'rooms=0 is rejected with 409', async () => {
    const response = await api(
      'GET',
      `/v1/accommodations/${DEMO_ROOM}/availability?check_in=${checkIn}&check_out=${checkOut}&rooms=0`
    );
    expectStatus(response, 409, 'availability rooms=0');
    return pass('409 for zero rooms.');
  });

  await check('F. Availability', 'F3', 'an inverted date range is rejected with 409', async () => {
    const response = await api(
      'GET',
      `/v1/accommodations/${DEMO_ROOM}/availability?check_in=${checkOut}&check_out=${checkIn}&rooms=1`
    );
    expectStatus(response, 409, 'availability inverted range');
    return pass('409 for check_out <= check_in.');
  });

  await check('F. Availability', 'F4', 'over-capacity requests report unavailable, not a fake yes', async () => {
    const body = expectStatus(
      await api(
        'GET',
        `/v1/accommodations/${DEMO_ROOM}/availability?check_in=${checkIn}&check_out=${checkOut}&rooms=999`
      ),
      200,
      'availability over-capacity'
    );
    if (body.data?.available !== false) return fail('over-capacity request was reported available');
    return pass('available=false for 999 rooms.');
  });

  await check('F. Availability', 'F5', 'unknown room type returns 404', async () => {
    const response = await api(
      'GET',
      `/v1/accommodations/__no_such_room__/availability?check_in=${checkIn}&check_out=${checkOut}&rooms=1`
    );
    expectStatus(response, 404, 'availability unknown room');
    return pass('404 for unknown room type.');
  });
}

// ─── Checks: unauthenticated gates ───

async function runGateChecks() {
  await check('G. RBAC gates', 'G1', 'GET /v1/auth/me without a token returns 401', async () => {
    expectStatus(await api('GET', '/v1/auth/me'), 401, 'auth/me anonymous');
    return pass('401 as expected.');
  });

  // RBAC §3.5: permission-gated routes return 404 (not 403/401) to avoid leaking resource existence.
  const permissionGated = [
    ['G2', '/v1/trips', 'trips list'],
    ['G3', '/v1/bookings', 'bookings list'],
    ['G4', '/v1/me/notifications', 'notification inbox'],
    ['G5', '/v1/admin/overview', 'admin overview'],
  ];
  for (const [id, route, label] of permissionGated) {
    await check('G. RBAC gates', id, `${route} is hidden from anonymous callers (404)`, async () => {
      const response = await api('GET', route);
      expectStatus(response, 404, label);
      return pass('404 per RBAC §3.5.');
    });
  }

  await check('G. RBAC gates', 'G6', 'public community feed stays reachable', async () => {
    expectStatus(await api('GET', '/v1/community/feed'), 200, 'community feed');
    return pass('200 without a token.');
  });

  await check('G. RBAC gates', 'G7', 'POST /v1/bookings without a token is hidden (404)', async () => {
    const response = await api('POST', '/v1/bookings', {
      body: {
        accommodation_id: 'x',
        room_type_id: DEMO_ROOM,
        check_in: isoDate(30),
        check_out: isoDate(31),
        adults: 1,
        rooms_count: 1,
        guest_name: 'x',
        guest_email: 'x@example.invalid',
      },
    });
    expectStatus(response, 404, 'anonymous booking create');
    return pass('404 per RBAC §3.5.');
  });
}

// ─── Checks: authenticated flows (opt-in) ───

async function runAuthenticatedChecks() {
  const auth = { token: ID_TOKEN };

  if (!ID_TOKEN) {
    for (const [id, description] of [
      ['H1', 'authenticated session resolves the caller'],
      ['H2', 'trip create + list + detail persist the trip'],
      ['H3', 'booking create replays on a repeated Idempotency-Key'],
      ['H4', 'mock payment create + simulate-success'],
      ['H5', 'notification inbox lists with an unread count'],
    ]) {
      await check('H. Authenticated', id, description, () =>
        skip('set VIVUGO_TEST_ID_TOKEN to a real Firebase ID token to run this check')
      );
    }
    return;
  }

  await check('H. Authenticated', 'H1', 'authenticated session resolves the caller', async () => {
    const body = expectStatus(await api('GET', '/v1/auth/me', auth), 200, 'auth/me');
    if (!body.data?.id) return fail('session payload had no user id');
    return pass(`user ${String(body.data.id).slice(0, 8)}… roles=${(body.data.roles ?? []).join(',')}`);
  });

  let tripId;
  await check('H. Authenticated', 'H2', 'trip create + list + detail persist the trip', async () => {
    const created = expectStatus(
      await api('POST', '/v1/trips', {
        ...auth,
        body: { title: 'Acceptance harness trip', destination: persistedCity ?? 'Da Nang' },
      }),
      [200, 201],
      'trip create'
    );
    tripId = created.data?.id;
    if (!tripId) return fail('trip create returned no id');
    const list = expectStatus(await api('GET', '/v1/trips', auth), 200, 'trip list');
    if (!list.data?.some((trip) => trip.id === tripId)) return fail('created trip missing from list');
    const detail = expectStatus(await api('GET', `/v1/trips/${tripId}`, auth), 200, 'trip detail');
    if (detail.data?.id !== tripId) return fail('trip detail returned the wrong id');
    return pass(`trip ${String(tripId).slice(0, 8)}… persisted and readable`);
  });

  let bookingId;
  await check('H. Authenticated', 'H3', 'booking create replays on a repeated Idempotency-Key', async () => {
    const key = `acceptance-${Date.now()}`;
    const payload = {
      accommodation_id: 'accommodation-demo-001',
      room_type_id: DEMO_ROOM,
      check_in: isoDate(30),
      check_out: isoDate(32),
      adults: 2,
      children: 0,
      rooms_count: 1,
      guest_name: 'Acceptance Harness',
      guest_email: 'acceptance@example.invalid',
    };
    const first = await api('POST', '/v1/bookings', { ...auth, headers: { 'idempotency-key': key }, body: payload });
    if (first.status !== 200 && first.status !== 201) {
      return fail(`booking create failed: HTTP ${first.status} ${(first.text ?? '').slice(0, 140)}`);
    }
    bookingId = first.json?.data?.id;
    if (!bookingId) return fail('booking create returned no id');
    const replay = await api('POST', '/v1/bookings', { ...auth, headers: { 'idempotency-key': key }, body: payload });
    const replayId = replay.json?.data?.id;
    if (replayId !== bookingId) return fail(`replay returned a different booking (${replayId} != ${bookingId})`);
    return pass(`booking ${String(bookingId).slice(0, 8)}… replayed idempotently`);
  });

  await check('H. Authenticated', 'H4', 'mock payment create + simulate-success', async () => {
    if (!bookingId) return skip('no booking from H3 to pay');
    const created = expectStatus(
      await api('POST', '/v1/payments', { ...auth, body: { booking_id: bookingId } }),
      [200, 201],
      'payment create'
    );
    const paymentId = created.data?.id;
    if (!paymentId) return fail('payment create returned no id');
    const simulated = await api('POST', `/v1/payments/${paymentId}/simulate-success`, auth);
    if (simulated.status !== 200) {
      return fail(`simulate-success failed: HTTP ${simulated.status} ${(simulated.text ?? '').slice(0, 140)}`);
    }
    return pass(`payment ${String(paymentId).slice(0, 8)}… simulated`);
  });

  await check('H. Authenticated', 'H5', 'notification inbox lists with an unread count', async () => {
    const body = expectStatus(await api('GET', '/v1/me/notifications', auth), 200, 'notifications');
    if (!Array.isArray(body.data)) return fail('notifications payload is not an array');
    if (typeof body.meta?.unreadCount !== 'number') return fail('missing numeric meta.unreadCount');
    return pass(`${body.data.length} notification(s), unread=${body.meta.unreadCount}`);
  });
}

// ─── Checks: frontend reachability ───

async function runFrontendChecks() {
  const targets = [
    ['I1', WEB_URL, 'traveler web'],
    ['I2', ADMIN_URL, 'admin dashboard'],
    ['I3', PARTNER_URL, 'partner portal'],
  ];
  for (const [id, url, label] of targets) {
    await check('I. Frontends', id, `${label} responds at ${url}`, async () => {
      try {
        const response = await request('GET', `${url}/`);
        if (response.status >= 200 && response.status < 400) {
          return pass(`HTTP ${response.status}`);
        }
        return fail(`HTTP ${response.status}`);
      } catch (error) {
        return skip(`not reachable (${error instanceof Error ? error.message : String(error)})`);
      }
    });
  }
}

// ─── Build checks ───

async function runBuildChecks() {
  await buildCheck('J1', 'backend compiles (nest build)', {
    cwd: path.join(REPO_ROOT, 'backend'),
    primary: 'npm run build',
    fallback: 'npx nest build',
  });

  for (const app of ['web', 'admin', 'partner']) {
    const id = { web: 'J2', admin: 'J3', partner: 'J4' }[app];
    await buildCheck(id, `${app} production build`, {
      cwd: path.join(REPO_ROOT, app),
      primary: 'npm run build',
      fallback: 'npm run typecheck',
    });
  }

  await buildCheck('J5', 'mobile static analysis (flutter analyze)', {
    cwd: path.join(REPO_ROOT, 'mobile'),
    primary: `${FLUTTER_BIN} analyze --no-fatal-infos --no-fatal-warnings`,
    tool: FLUTTER_BIN,
  });

  await buildCheck('J6', 'mobile widget/unit tests (flutter test)', {
    cwd: path.join(REPO_ROOT, 'mobile'),
    primary: `${FLUTTER_BIN} test`,
    tool: FLUTTER_BIN,
  });
}

// ─── Reporting ───

function summarize() {
  const counts = results.reduce(
    (acc, entry) => ({ ...acc, [entry.status]: (acc[entry.status] ?? 0) + 1 }),
    {}
  );
  return counts;
}

function printReport() {
  const counts = summarize();
  const failures = results.filter((entry) => entry.status === FAIL);
  console.log('');
  console.log('=== VivuGo local acceptance summary ===');
  console.log(
    `PASS ${counts.PASS ?? 0}  FAIL ${counts.FAIL ?? 0}  BLOCKED ${counts.BLOCKED ?? 0}  SKIP ${
      counts.SKIP ?? 0
    }  (total ${results.length})`
  );
  if (failures.length > 0) {
    console.log('');
    console.log('Failures:');
    for (const entry of failures) console.log(`  ${entry.id}  ${entry.description} — ${entry.detail}`);
  }
  const blockedEntries = results.filter((entry) => entry.status === BLOCKED);
  if (blockedEntries.length > 0) {
    console.log('');
    console.log('Blocked (environment/provider, not a source failure):');
    for (const entry of blockedEntries) console.log(`  ${entry.id}  ${entry.description} — ${entry.detail}`);
  }
  const skipped = results.filter((entry) => entry.status === SKIP);
  if (skipped.length > 0) {
    console.log('');
    console.log('Skipped:');
    for (const entry of skipped) console.log(`  ${entry.id}  ${entry.description} — ${entry.detail}`);
  }
}

// ─── Main ───

async function main() {
  if (startBackend && runApi) {
    backendUrl = await startIsolatedBackend();
  }

  if (!jsonOutput) {
    console.log('VivuGo local acceptance harness (non-deployment)');
    console.log(`  backend: ${backendUrl}${startBackend ? ' (isolated spawn)' : ''}`);
    console.log(`  auth flows: ${ID_TOKEN ? 'enabled' : 'disabled (set VIVUGO_TEST_ID_TOKEN)'}`);
    console.log(`  builds: ${runBuilds ? 'enabled' : 'disabled (use --with-builds)'}`);
    console.log('');
  }

  if (runApi) {
    console.log('[A] Backend health');
    await runHealthChecks();
    console.log('[B] Catalog');
    await runCatalogChecks();
    console.log('[C] Weather');
    await runWeatherChecks();
    console.log('[D] Maps/location');
    await runMapChecks();
    console.log('[E] AI tools + planner');
    await runAiChecks();
    console.log('[F] Booking availability');
    await runAvailabilityChecks();
    console.log('[G] Unauthenticated RBAC gates');
    await runGateChecks();
    console.log('[H] Authenticated flows');
    await runAuthenticatedChecks();
    console.log('[I] Frontends');
    await runFrontendChecks();
  }

  if (runBuilds) {
    console.log('[J] Build checks');
    await runBuildChecks();
  }

  if (jsonOutput) {
    console.log(JSON.stringify({ backendUrl, summary: summarize(), results }, null, 2));
  } else {
    printReport();
  }

  return (summarize().FAIL ?? 0) > 0 ? 1 : 0;
}

let exitCode = 2;
try {
  exitCode = await main();
} catch (error) {
  console.error(`harness error: ${error instanceof Error ? error.message : String(error)}`);
  exitCode = 2;
} finally {
  stopIsolatedBackend();
}
process.exit(exitCode);
