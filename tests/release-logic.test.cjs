// Release-logic test suite for scheduled-content visibility & access control.
// Run: node tests/release-logic.test.cjs
const path = require('path');
const fs = require('fs');
const ts = require('typescript');

// Compile src/lib/release.ts in-memory so tests always run against the real source.
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'release.ts'), 'utf8');
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, require);
const { isReleased, isPubliclyVisible, isUpcoming, upcomingLabel } = mod.exports;

let pass = 0, fail = 0;
const failures = [];
function test(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; } else { fail++; failures.push(`${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); }
}

const NOW = new Date('2026-12-26T12:00:00Z');
const past = '2026-12-26T11:59:59Z';
const exact = '2026-12-26T12:00:00.000Z';   // exact release boundary
const future = '2027-01-15T10:00:00Z';

// === RELEASE RULE ===
test('published released', isReleased('published', null, NOW), true);
test('published+future date still released (explicit publish wins)', isReleased('published', future, NOW), true);
test('scheduled+past released', isReleased('scheduled', past, NOW), true);
test('scheduled+exactly-now released (boundary)', isReleased('scheduled', exact, NOW), true);
test('scheduled+future locked', isReleased('scheduled', future, NOW), false);
test('scheduled+null locked', isReleased('scheduled', null, NOW), false);
test('scheduled+undefined locked', isReleased('scheduled', undefined, NOW), false);
test('draft locked', isReleased('draft', past, NOW), false);
test('archived locked', isReleased('archived', past, NOW), false);
test('null status locked', isReleased(null, past, NOW), false);
test('scheduled+garbage-date locked (fail-closed)', isReleased('scheduled', 'not-a-date', NOW), false);

// === VISIBILITY ===
test('published visible', isPubliclyVisible('published'), true);
test('scheduled visible', isPubliclyVisible('scheduled'), true);
test('draft invisible', isPubliclyVisible('draft'), false);
test('archived invisible', isPubliclyVisible('archived'), false);

// === UPCOMING (visible but locked) ===
test('scheduled+future upcoming', isUpcoming('scheduled', future, NOW), true);
test('scheduled+null upcoming', isUpcoming('scheduled', null, NOW), true);
test('scheduled+past NOT upcoming', isUpcoming('scheduled', past, NOW), false);
test('published NOT upcoming', isUpcoming('published', null, NOW), false);
test('draft NOT upcoming (invisible entirely)', isUpcoming('draft', future, NOW), false);
test('boundary: exactly-now NOT upcoming', isUpcoming('scheduled', exact, NOW), false);

// === LABELS ===
test('EN upcoming label month+year', upcomingLabel(future, 'en'), 'Upcoming: January 2027');
test('RW upcoming label month+year', upcomingLabel(future, 'rw'), 'Bizaboneka: Mutarama 2027');
test('EN no-date label', upcomingLabel(null, 'en'), 'Scheduled');
test('RW no-date label', upcomingLabel(null, 'rw'), 'Biteganyijwe');
test('EN garbage-date falls back to Scheduled', upcomingLabel('junk', 'en'), 'Scheduled');

// === STREAM-ENDPOINT DECISION ORDER (mirror of src/app/api/stream/episode/[id]/route.ts) ===
function streamDecision(episode, parent, now) {
  if (!episode) return 404;
  if (!isReleased(episode.status, episode.scheduled_at, now)) return 403;
  if (parent && !isReleased(parent.status, parent.scheduled_at, now)) return 403;
  return 'entitlement-check';
}
const pubEp = { status: 'published', scheduled_at: null };
test('published ep + published podcast => proceeds to entitlement check', streamDecision(pubEp, { status: 'published' }, NOW), 'entitlement-check');
test('published ep + scheduled-future podcast => 403 (parent gate)', streamDecision(pubEp, { status: 'scheduled', scheduled_at: future }, NOW), 403);
test('published ep + draft podcast => 403', streamDecision(pubEp, { status: 'draft' }, NOW), 403);
test('published ep + archived podcast => 403', streamDecision(pubEp, { status: 'archived' }, NOW), 403);
test('scheduled-future ep + published podcast => 403', streamDecision({ status: 'scheduled', scheduled_at: future }, { status: 'published' }, NOW), 403);
test('scheduled-nodate ep => 403', streamDecision({ status: 'scheduled', scheduled_at: null }, { status: 'published' }, NOW), 403);
test('draft ep => 403', streamDecision({ status: 'draft' }, { status: 'published' }, NOW), 403);
test('released-scheduled ep + released-scheduled podcast => proceeds', streamDecision({ status: 'scheduled', scheduled_at: past }, { status: 'scheduled', scheduled_at: past }, NOW), 'entitlement-check');
test('boundary: ep exactly at release time => proceeds', streamDecision({ status: 'scheduled', scheduled_at: exact }, { status: 'published' }, NOW), 'entitlement-check');
test('ep released but parent scheduled-nodate => 403', streamDecision(pubEp, { status: 'scheduled', scheduled_at: null }, NOW), 403);
test('missing episode => 404', streamDecision(null, null, NOW), 404);

console.log(`\n${pass} passed, ${fail} failed`);
if (failures.length) { console.log('FAILURES:'); failures.forEach(f => console.log(' -', f)); process.exit(1); }
console.log('ALL RELEASE-LOGIC TESTS PASS');
