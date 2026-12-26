// INTEGRATION TEST — executes the REAL stream route handler
// (src/app/api/stream/episode/[id]/route.ts) with a mocked Supabase backend.
// This exercises the actual authorization code path end to end: status/release
// checks, parent-podcast gate, entitlement tiers, signed-URL generation.
// Run: node tests/stream-auth.integration.test.cjs
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

function compileTs(file) {
  const src = fs.readFileSync(file, 'utf8');
  return ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
}

// ---- compile the real release module (dependency of the route) ----
const releaseJs = compileTs(path.join(__dirname, '..', 'src', 'lib', 'release.ts'));
const releaseMod = { exports: {} };
new Function('module', 'exports', 'require', releaseJs)(releaseMod, releaseMod.exports, require);

// ---- mock next/server ----
const nextServerMock = {
  NextResponse: {
    json: (body, init) => ({
      status: (init && init.status) || 200,
      _body: body,
      json: async () => body,
    }),
  },
};

// ---- mock supabase backend state (set per test) ----
let mockEpisode = null;
let mockUserRank = 0;
let mockContentRank = 0;
let signedUrlCalls = [];
let playbackInserts = [];

function makeQueryBuilder(table) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    single: async () => {
      if (table === 'episodes') {
        return mockEpisode
          ? { data: mockEpisode, error: null }
          : { data: null, error: { message: 'not found' } };
      }
      return { data: null, error: { message: 'not found' } };
    },
    insert: async (row) => { playbackInserts.push({ table, row }); return { error: null }; },
  };
  return builder;
}

const supabaseMock = {
  createClient: (url, key) => {
    const isService = key === 'test-service-key';
    return {
      auth: {
        getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: (table) => makeQueryBuilder(table),
      rpc: async (fn) => {
        if (fn === 'get_user_tier_rank') return { data: mockUserRank };
        if (fn === 'get_episode_tier_rank') return { data: mockContentRank };
        return { data: null };
      },
      storage: {
        from: (bucket) => ({
          createSignedUrl: async (p, expiry) => {
            signedUrlCalls.push({ bucket, path: p, expiry });
            return { data: { signedUrl: `https://signed.test/${bucket}/${p}?token=abc` }, error: null };
          },
        }),
      },
    };
  },
};

// ---- load the REAL route handler with dependency interception ----
const routeJs = compileTs(path.join(__dirname, '..', 'src', 'app', 'api', 'stream', 'episode', '[id]', 'route.ts'));
const routeMod = { exports: {} };
const interceptRequire = (id) => {
  if (id === '@supabase/supabase-js') return supabaseMock;
  if (id === '@/lib/release') return releaseMod.exports;
  if (id === 'next/server') return nextServerMock;
  return require(id);
};
new Function('module', 'exports', 'require', routeJs)(routeMod, routeMod.exports, interceptRequire);
const { GET } = routeMod.exports;

// env so route considers itself configured
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

function makeRequest(withToken) {
  return {
    headers: { get: (h) => (withToken && h.toLowerCase() === 'authorization' ? 'Bearer test-token' : null) },
  };
}

const AUDIO = 'https://test.supabase.co/storage/v1/object/public/episode-audio/ep1.mp3';
const now = Date.now();
const pastIso = new Date(now - 3600e3).toISOString();
const futureIso = new Date(now + 3600e3).toISOString();

function ep(status, scheduled_at, parentStatus = 'published', parentSched = null) {
  return {
    id: 'ep1', audio_url: AUDIO, status, scheduled_at, podcast_id: 'pod1', access_tier_id: null,
    podcast: { id: 'pod1', access_tier_id: null, status: parentStatus, scheduled_at: parentSched },
  };
}

let pass = 0, fail = 0;
const failures = [];
async function test(name, episode, { userRank = 0, contentRank = 0, token = true, expectStatus, expectSignedUrl }) {
  mockEpisode = episode; mockUserRank = userRank; mockContentRank = contentRank;
  signedUrlCalls = []; playbackInserts = [];
  const res = await GET(makeRequest(token), { params: { id: 'ep1' } });
  const signed = signedUrlCalls.length > 0;
  const problems = [];
  if (res.status !== expectStatus) problems.push(`status ${res.status} != ${expectStatus}`);
  if (signed !== expectSignedUrl) problems.push(`signedUrl generated=${signed}, expected=${expectSignedUrl}`);
  if (problems.length === 0) { pass++; console.log(`  PASS ${name} [${res.status}]`); }
  else { fail++; failures.push(`${name}: ${problems.join('; ')}`); console.log(`  FAIL ${name}: ${problems.join('; ')}`); }
}

(async () => {
  console.log('STREAM ENDPOINT INTEGRATION TESTS (real route handler, mocked backend)\n');

  // --- pre-release lockdown ---
  await test('future scheduled episode => 403, no signed URL',
    ep('scheduled', futureIso), { expectStatus: 403, expectSignedUrl: false });
  await test('scheduled episode without date => 403, no signed URL',
    ep('scheduled', null), { expectStatus: 403, expectSignedUrl: false });
  await test('published episode under future-scheduled podcast => 403 (parent gate)',
    ep('published', null, 'scheduled', futureIso), { expectStatus: 403, expectSignedUrl: false });
  await test('published episode under no-date scheduled podcast => 403',
    ep('published', null, 'scheduled', null), { expectStatus: 403, expectSignedUrl: false });
  await test('draft episode => 403', ep('draft', null), { expectStatus: 403, expectSignedUrl: false });
  await test('archived episode => 403', ep('archived', null), { expectStatus: 403, expectSignedUrl: false });
  await test('published episode under draft podcast => 403',
    ep('published', null, 'draft'), { expectStatus: 403, expectSignedUrl: false });
  await test('published episode under archived podcast => 403',
    ep('published', null, 'archived'), { expectStatus: 403, expectSignedUrl: false });
  await test('missing episode => 404', null, { expectStatus: 404, expectSignedUrl: false });

  // --- released content ---
  await test('published FREE episode => 200 + signed URL',
    ep('published', null), { expectStatus: 200, expectSignedUrl: true });
  await test('released scheduled (past) FREE episode => 200 + signed URL',
    ep('scheduled', pastIso), { expectStatus: 200, expectSignedUrl: true });
  await test('released ep under released scheduled podcast => 200',
    ep('scheduled', pastIso, 'scheduled', pastIso), { expectStatus: 200, expectSignedUrl: true });

  // --- entitlements unchanged ---
  await test('PAID episode, user rank 0 => 402, no signed URL',
    ep('published', null), { contentRank: 2, userRank: 0, expectStatus: 402, expectSignedUrl: false });
  await test('PAID episode, entitled user rank 2 => 200 + signed URL',
    ep('published', null), { contentRank: 2, userRank: 2, expectStatus: 200, expectSignedUrl: true });
  await test('PAID episode, anonymous (no token) => 402',
    ep('published', null), { contentRank: 2, token: false, expectStatus: 402, expectSignedUrl: false });

  // --- rescheduling / re-gating semantics ---
  await test('re-gated: released content re-scheduled to future => 403 again',
    ep('scheduled', futureIso), { expectStatus: 403, expectSignedUrl: false });
  await test('rescheduled but date already passed => 200 (immediately released)',
    ep('scheduled', pastIso), { expectStatus: 200, expectSignedUrl: true });

  console.log(`\n${pass} passed, ${fail} failed`);
  if (failures.length) { console.log('FAILURES:'); failures.forEach(f => console.log(' -', f)); process.exit(1); }
  console.log('ALL STREAM INTEGRATION TESTS PASS');
  process.exit(0);
})();
