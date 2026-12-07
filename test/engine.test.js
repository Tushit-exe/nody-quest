const { test } = require('node:test');
const assert = require('node:assert/strict');
const NQ = require('../js/engine.js');
require('../js/mockapi.js');
require('../js/mockai.js');
require('../js/info.js');
require('../js/lessons.js');
const LEVELS = require('../js/levels.js');
require('../js/master.js');
require('../js/pro.js');
require('../js/skills.js');
require('../js/ai.js');
require('../js/arena.js');
require('../js/workshop.js');
require('../js/checker.js');

const build = (level) => {
  const src = level.solution || level.start;
  return {
    nodes: src.nodes.map((n) => ({ x: 0, y: 0, ...n, params: { ...(n.params || {}) } })), // own copy: tests may edit it
    edges: src.edges,
  };
};
const startWf = (level) => ({
  nodes: (level.start ? level.start.nodes : [{ id: 'trigger', type: 'trigger', params: {} }]).map((n) => ({ params: {}, ...n })),
  edges: level.start ? level.start.edges : [],
});
const ctx = (level, wf, { done }) => {
  const result = done ? NQ.run(wf, level.trigger.items) : null;
  return {
    wf,
    result,
    verdict: result && level.expect ? NQ.check(level, result) : null,
    selectedId: null,
    inspected: done ? new Set(wf.nodes.map((n) => n.id)) : new Set(),
    acked: done ? new Set((level.steps || []).map((s) => s.index)) : new Set(),
  };
};

test('there are 8 Academy lessons followed by the practice levels, plus the Pro, Skills and AI tracks', () => {
  assert.equal(LEVELS.filter((l) => l.kind === 'lesson' && !l.tier).length, 8);
  assert.equal(LEVELS.filter((l) => l.tier === 'skills').length, 7);
  assert.equal(LEVELS.filter((l) => l.tier === 'ai').length, 3);
  assert.equal(LEVELS.filter((l) => l.tier === 'pro').length, 6);
  assert.ok(LEVELS.filter((l) => l.kind === 'practice').length >= 4);
  assert.equal(LEVELS[0].kind, 'lesson');
  const ids = LEVELS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, 'level ids are unique');
});

for (const level of LEVELS.filter((l) => l.expect)) {
  test(`reference solution passes: ${level.title}`, () => {
    const verdict = NQ.check(level, NQ.run(build(level), level.trigger.items));
    assert.deepEqual(verdict.notes, []);
    assert.equal(verdict.ok, true);
  });
}

for (const level of LEVELS.filter((l) => l.kind === 'lesson')) {
  test(`lesson is completable and well formed: ${level.title}`, () => {
    // every step has what the coach needs
    for (const s of level.steps) {
      assert.equal(typeof s.text, 'string');
      assert.equal(typeof s.target, 'string');
      assert.equal(typeof s.done, 'function');
    }
    // quiz answers point at real options
    for (const q of level.quiz) {
      assert.ok(q.answer >= 0 && q.answer < q.options.length);
      assert.ok(q.explain.length > 10);
    }
    // not complete before the learner does anything
    assert.equal(NQ.lessonComplete(level, ctx(level, startWf(level), { done: false })), false);
    // complete once the reference workflow is built, run and inspected
    const wf = level.build === false ? startWf(level) : build(level);
    assert.equal(NQ.lessonComplete(level, ctx(level, wf, { done: true })), true);
  });
}

test('lesson steps for building tasks are not all satisfied by an empty canvas', () => {
  for (const level of LEVELS.filter((l) => l.kind === 'lesson' && l.build !== false && !l.start)) {
    const c = ctx(level, startWf(level), { done: false });
    const open = level.steps.filter((s) => !s.read && !s.done(c));
    assert.ok(open.length >= 2, `${level.title} has real work to do`);
  }
});

test('an empty workflow fails every checked level', () => {
  for (const level of LEVELS.filter((l) => l.expect && !l.start)) {
    const wf = { nodes: [{ id: 'trigger', type: 'trigger', params: {} }], edges: [] };
    assert.equal(NQ.check(level, NQ.run(wf, level.trigger.items)).ok, false);
  }
});

test('engine records input and output data for every node', () => {
  const level = LEVELS.find((l) => l.id === 'l4-if');
  const r = NQ.run(build(level), level.trigger.items);
  assert.equal(r.nodeIO.n1.in.length, 4);
  assert.equal(r.nodeIO.n1.out.true.length, 2);
  assert.equal(r.nodeIO.n1.out.false.length, 2);
  assert.equal(r.slack[0].node, 'n2');
});

test('node errors are reported per node', () => {
  const wf = {
    nodes: [
      { id: 'trigger', type: 'trigger', params: {} },
      { id: 'a', type: 'if', params: { field: '', op: '=', value: '' } },
    ],
    edges: [{ from: 'trigger', port: 'out', to: 'a' }],
  };
  const r = NQ.run(wf, [{ id: 1 }]);
  assert.match(r.nodeErrors.a, /IF node/);
});

test('practice level 2: using >= instead of > is rejected (1000 must not pass)', () => {
  const level = LEVELS.find((l) => l.id === 'big-spenders');
  const wf = build(level);
  wf.nodes.find((n) => n.type === 'if').params.op = '>=';
  const v = NQ.check(level, NQ.run(wf, level.trigger.items));
  assert.equal(v.ok, false);
  assert.match(v.notes.join(' '), /Neha/);
});

test('swapping the IF outputs is rejected', () => {
  const level = LEVELS.find((l) => l.id === 'two-roads');
  const wf = build(level);
  for (const e of wf.edges) e.port = e.port === 'true' ? 'false' : e.port === 'false' ? 'true' : e.port;
  assert.equal(NQ.check(level, NQ.run(wf, level.trigger.items)).ok, false);
});

test('cycles are detected', () => {
  const wf = {
    nodes: [
      { id: 'trigger', type: 'trigger', params: {} },
      { id: 'a', type: 'set', params: { field: 'x', value: '1' } },
      { id: 'b', type: 'set', params: { field: 'y', value: '2' } },
    ],
    edges: [
      { from: 'trigger', port: 'out', to: 'a' },
      { from: 'a', port: 'out', to: 'b' },
      { from: 'b', port: 'out', to: 'a' },
    ],
  };
  assert.match(NQ.run(wf, [{ id: 1 }]).errors.join(' '), /loops/);
});

test('disconnected nodes produce a warning', () => {
  const wf = {
    nodes: [{ id: 'trigger', type: 'trigger', params: {} }, { id: 'a', type: 'slack', params: {} }],
    edges: [],
  };
  assert.equal(NQ.run(wf, [{ id: 1 }]).warnings.length, 1);
});

test('master levels exist and cannot be solved by shortcuts', () => {
  const masters = LEVELS.filter((l) => l.tier === 'master');
  assert.equal(masters.length, 3);
  for (const level of masters) {
    // dropping the last node of the reference solution must fail
    const wf = build(level);
    wf.nodes.pop();
    wf.edges = wf.edges.filter((e) => wf.nodes.some((n) => n.id === e.to));
    assert.equal(NQ.check(level, NQ.run(wf, level.trigger.items)).ok, false, level.title);
  }
});

test('VIP master level checks the tier on each row', () => {
  const level = LEVELS.find((l) => l.id === 'm2-vip');
  const wf = build(level);
  wf.nodes.find((n) => n.id === 'd').params.value = 'vip'; // everyone vip
  const v = NQ.check(level, NQ.run(wf, level.trigger.items));
  assert.equal(v.ok, false);
  assert.match(v.notes.join(' '), /tier/);
});

test('arena: same seed gives the same challenge, different seeds differ', () => {
  const a = NQ.arenaGen(12345, 0), b = NQ.arenaGen(12345, 0), c = NQ.arenaGen(54321, 0);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.trigger.items, c.trigger.items);
});

test('arena: every generated challenge is solvable, and an empty canvas fails', () => {
  for (let seed = 1; seed <= 300; seed++) {
    for (let t = 0; t < NQ.ARENA_TEMPLATES; t++) {
      const a = NQ.arenaGen(seed, t);
      assert.equal(NQ.check(a, NQ.run(build(a), a.trigger.items)).ok, true, `seed ${seed} template ${t}`);
      const empty = { nodes: [{ id: 'trigger', type: 'trigger', params: {} }], edges: [] };
      assert.equal(NQ.check(a, NQ.run(empty, a.trigger.items)).ok, false);
    }
  }
});

test('arena stars reward speed and tidiness', () => {
  assert.equal(NQ.starsFor(60, 4, 4), 3);
  assert.equal(NQ.starsFor(200, 4, 4), 2);
  assert.equal(NQ.starsFor(900, 4, 4), 1);
  assert.equal(NQ.starsFor(60, 9, 4), 2);
});

test('workshops produce structurally valid n8n workflows', () => {
  const W = LEVELS.filter((l) => l.kind === 'workshop');
  assert.ok(W.length >= 3);
  for (const w of W) {
    const j = JSON.parse(JSON.stringify(w.workflow()));
    const names = new Set(j.nodes.map((n) => n.name));
    assert.equal(names.size, j.nodes.length, 'node names are unique');
    assert.equal(new Set(j.nodes.map((n) => n.id)).size, j.nodes.length, 'node ids are unique');
    for (const n of j.nodes) {
      assert.match(n.type, /^(n8n-nodes-base|@n8n\/n8n-nodes-langchain)\./);
      assert.equal(typeof n.typeVersion, 'number');
      assert.equal(n.position.length, 2);
    }
    for (const [from, kinds] of Object.entries(j.connections)) {
      assert.ok(names.has(from), `${w.id}: connection source ${from}`);
      for (const arrs of Object.values(kinds)) for (const arr of arrs) for (const t of arr) assert.ok(names.has(t.node), `${w.id}: target ${t.node}`);
    }
    assert.ok(w.setup.length >= 5 && w.sell.pitch.length > 40 && w.sell.honest.length > 10);
  }
});

test('the lead finder keeps only businesses without a website', () => {
  const w = LEVELS.find((l) => l.id === 'w1-lead-finder');
  const code = w.workflow().nodes.find((n) => n.type === 'n8n-nodes-base.code').parameters.jsCode;
  const fn = new Function('$input', code);
  const out = fn({ first: () => ({ json: { elements: [
    { tags: { name: 'A Dental', amenity: 'dentist', phone: '123' } },
    { tags: { name: 'B Dental', amenity: 'dentist', website: 'https://b.example' } },
    { tags: { amenity: 'dentist' } },
  ] } }) });
  assert.equal(out.length, 1);
  assert.equal(out[0].json.name, 'A Dental');
});

test('Nody explains every solved level in plain words with the technical term in brackets', () => {
  for (const level of LEVELS.filter((l) => l.expect)) {
    const wf = build(level);
    const lines = NQ.explain(wf, NQ.run(wf, level.trigger.items), level);
    assert.ok(lines.length >= 3, `${level.id}: too short`);
    assert.match(lines[0], /\(the Trigger\)/, level.id);
    assert.match(lines.at(-1), /\(a workflow\)/, level.id);
    for (const l of lines) assert.doesNotMatch(l, /undefined|NaN|\[object/, `${level.id}: ${l}`);
  }
});

test('the IF explanation names who went down each branch', () => {
  const level = LEVELS.find((l) => l.id === 'l5-branches');
  const wf = build(level);
  const text = NQ.explain(wf, NQ.run(wf, level.trigger.items), level).join(' ');
  assert.match(text, /Site is down and Payment failing said yes .*\(the true branch\)/);
  assert.match(text, /said no .*\(the false branch\)/);
  assert.match(text, /\(the Google Sheets node added 3 rows\)/);
});

test('lessons block a second copy of a node but allow the first', () => {
  const level = LEVELS.find((l) => l.id === 'l0-board');
  const wf = { nodes: [{ id: 'trigger', type: 'trigger', params: {} }], edges: [] };
  assert.equal(NQ.nodeCheck(level, wf, 'slack'), null);
  wf.nodes.push({ id: 'n1', type: 'slack', params: {} });
  assert.deepEqual(NQ.nodeCheck(level, wf, 'slack'), { reason: 'extra', have: 1, need: 1 });
  assert.equal(NQ.nodeCheck(level, wf, 'sheets').reason, 'unused');
});

test('practice levels never block nodes, so puzzles stay puzzles', () => {
  const level = LEVELS.find((l) => l.kind === 'practice');
  const wf = build(level);
  for (const t of level.allowed) assert.equal(NQ.nodeCheck(level, wf, t), null);
});

test('every node a lesson solution needs can be added from an empty canvas', () => {
  for (const level of LEVELS.filter((l) => l.kind === 'lesson' && l.solution && !l.start)) {
    const wf = { nodes: [{ id: 'trigger', type: 'trigger', params: {} }], edges: [] };
    for (const n of level.solution.nodes.filter((x) => x.type !== 'trigger')) {
      assert.equal(NQ.nodeCheck(level, wf, n.type), null, `${level.id}: ${n.type} was blocked`);
      wf.nodes.push({ id: n.id, type: n.type, params: {} });
    }
  }
});


/* ---------- n8n Pro: pretend API, HTTP Request, WhatsApp ---------- */
const API = NQ.MOCK_API.base, KEY = NQ.MOCK_API.key;
const httpWf = (params, next) => ({
  nodes: [{ id: 'trigger', type: 'trigger', params: {} }, { id: 'h', type: 'http', params }].concat(next ? [next] : []),
  edges: [{ from: 'trigger', port: 'out', to: 'h' }].concat(next ? [{ from: 'h', port: 'out', to: next.id }] : []),
});

test('the pretend API answers with real status codes', () => {
  assert.equal(NQ.mockApi('GET', `${API}/orders`, '', {}).status, 200);
  assert.equal(NQ.mockApi('GET', `${API}/leads`, '', {}).status, 401);
  assert.equal(NQ.mockApi('GET', `${API}/leads`, 'wrong', {}).status, 401);
  assert.equal(NQ.mockApi('GET', `${API}/leads`, KEY, {}).status, 200);
  assert.equal(NQ.mockApi('GET', `${API}/contacts`, KEY, {}).status, 405);
  assert.equal(NQ.mockApi('POST', `${API}/contacts`, KEY, { id: 7, name: 'X' }).items[0].contact_id, 'C-1007');
  assert.equal(NQ.mockApi('GET', `${API}/places`, KEY, {}).status, 400);
  assert.equal(NQ.mockApi('GET', `${API}/places?city=hubballi&type=cafe`, KEY, {}).items.length, 2);
  assert.equal(NQ.mockApi('GET', `${API}/nope`, KEY, {}).status, 404);
  assert.match(NQ.mockApi('GET', 'https://example.com/x', '', {}).message, /no real internet/);
  assert.match(NQ.mockApi('GET', 'not a url', '', {}).message, /https:\/\//);
});

test('HTTP Request turns the response into items and fills expressions in the URL', () => {
  const r = NQ.run(httpWf({ method: 'GET', url: `${API}/places?city={{city}}&type={{category}}`, key: KEY }), [{ id: 1, city: 'Dharwad', category: 'dentist' }]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.nodeIO.h.out.out.length, 1);
  assert.equal(r.nodeIO.h.out.out[0].name, 'Dharwad Dental Centre');
  assert.equal(r.http[0].url, `${API}/places?city=Dharwad&type=dentist`);
});

test('HTTP Request errors teach the status code', () => {
  const run = (params) => NQ.run(httpWf(params), [{ id: 1 }]).errors.join(' ');
  assert.match(run({ method: '', url: `${API}/orders` }), /method/);
  assert.match(run({ method: 'GET', url: '' }), /URL/);
  assert.match(run({ method: 'GET', url: `${API}/leads` }), /401 Unauthorized/);
  assert.match(run({ method: 'POST', url: `${API}/orders` }), /405 Method Not Allowed/);
  assert.match(run({ method: 'GET', url: `${API}/order` }), /404 Not Found/);
});

test('IF "is empty" needs no value and splits blank fields from filled ones', () => {
  const wf = { nodes: [{ id: 'trigger', type: 'trigger', params: {} }, { id: 'a', type: 'if', params: { field: 'website', op: 'is empty', value: '' } }], edges: [{ from: 'trigger', port: 'out', to: 'a' }] };
  const r = NQ.run(wf, [{ id: 1, website: '' }, { id: 2, website: 'https://x.example' }, { id: 3 }]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.nodeIO.a.out.true.map((i) => i.id), [1, 3]);
  assert.deepEqual(r.nodeIO.a.out.false.map((i) => i.id), [2]);
});

test('WhatsApp bot: replies must go to the sender and greet them by name', () => {
  const level = LEVELS.find((l) => l.id === 'p6-whatsapp-bot');
  const wf = build(level);
  wf.nodes.filter((n) => n.type === 'whatsapp')[0].params.to = '+91 00000 00000';
  let v = NQ.check(level, NQ.run(wf, level.trigger.items));
  assert.equal(v.ok, false);
  assert.match(v.notes.join(' '), /\{\{from\}\}/);
  const wf2 = build(level);
  wf2.nodes.filter((n) => n.type === 'whatsapp')[1].params.message = 'We are open 9 to 7.';
  v = NQ.check(level, NQ.run(wf2, level.trigger.items));
  assert.equal(v.ok, false);
  assert.match(v.notes.join(' '), /greet them by name/);
});

test('lead finder lesson keeps only businesses with no website, and the API key step counts a 401 run', () => {
  const level = LEVELS.find((l) => l.id === 'p5-lead-finder');
  const r = NQ.run(build(level), level.trigger.items);
  assert.deepEqual(r.sheets.map((x) => x.id), [301, 303, 305]);
  const keys = LEVELS.find((l) => l.id === 'p2-api-keys');
  const breakStep = keys.steps[3];
  const wf = build(keys); wf.nodes.find((n) => n.type === 'http').params.key = '';
  assert.equal(breakStep.done({ wf, events: new Set() }), false);
  assert.equal(breakStep.done({ wf, events: new Set(['http:401']) }), true);
});

test('every Pro lesson shows the real n8n settings, and the builds link to real Workshop workflows', () => {
  const ids = new Set(LEVELS.map((l) => l.id));
  for (const l of LEVELS.filter((x) => x.tier === 'pro')) {
    assert.ok(Array.isArray(l.real) && l.real.length >= 2, l.id);
    for (const w of l.workshops || []) assert.ok(ids.has(w), `${l.id} links to missing ${w}`);
  }
  for (const id of ['w4-whatsapp-bot', 'w5-places-leads', 'w6-lead-alert']) assert.ok(ids.has(id), id);
});

test('the Places lead finder drops businesses that already have a website', () => {
  const w = LEVELS.find((l) => l.id === 'w5-places-leads');
  const code = w.workflow().nodes.find((n) => n.type === 'n8n-nodes-base.code').parameters.jsCode;
  const out = new Function('$input', code)({ first: () => ({ json: { places: [
    { displayName: { text: 'A Dental' }, nationalPhoneNumber: '0836 1', rating: 4.5 },
    { displayName: { text: 'B Dental' }, websiteUri: 'https://b.example' },
  ] } }) });
  assert.equal(out.length, 1);
  assert.equal(out[0].json.name, 'A Dental');
});

test('exported workflows never contain a real-looking API key', () => {
  for (const w of LEVELS.filter((l) => l.kind === 'workshop')) {
    const json = JSON.stringify(w.workflow());
    assert.doesNotMatch(json, /AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|EAA[A-Za-z0-9]{20,}/, w.id);
  }
});


/* ---------- real n8n expressions ---------- */
test('real n8n expressions work the same as the game shortcut', () => {
  const item = { name: 'Asha', 'first name': 'A' };
  assert.equal(NQ.fill('Hi {{name}}', item), 'Hi Asha');
  assert.equal(NQ.fill('Hi {{ $json.name }}', item), 'Hi Asha');
  assert.equal(NQ.fill('Hi {{$json["first name"]}}', item), 'Hi A');
  assert.equal(NQ.toReal('Saved {{name}} as {{ contact_id }}'), 'Saved {{ $json.name }} as {{ $json.contact_id }}');
  assert.equal(NQ.toGame('To {{ $json.from }}'), 'To {{from}}');
});

test('lesson steps accept the real n8n form of an expression', () => {
  const level = LEVELS.find((l) => l.id === 'p6-whatsapp-bot');
  const wf = build(level);
  wf.nodes.filter((n) => n.type === 'whatsapp').forEach((n) => { n.params.to = '{{ $json.from }}'; n.params.message = NQ.toReal(n.params.message); });
  assert.equal(NQ.check(level, NQ.run(wf, level.trigger.items)).ok, true);
  const c = ctx(level, wf, { done: true });
  assert.equal(level.steps.every((s) => s.done(c)), true);
});

/* ---------- More Skills: Switch, Merge, puzzles ---------- */
const sw = (params) => ({
  nodes: [{ id: 'trigger', type: 'trigger', params: {} }, { id: 's', type: 'switch', params }],
  edges: [{ from: 'trigger', port: 'out', to: 's' }],
});
test('Switch sends each item down the first matching rule, ignoring capitals, and the rest to fallback', () => {
  const r = NQ.run(sw({ field: 'city', v1: 'Pune', v2: 'hubli', v3: '' }), [{ id: 1, city: 'pune' }, { id: 2, city: 'Hubli' }, { id: 3, city: 'Goa' }]);
  assert.deepEqual(r.nodeIO.s.out.r1.map((i) => i.id), [1]);
  assert.deepEqual(r.nodeIO.s.out.r2.map((i) => i.id), [2]);
  assert.deepEqual(r.nodeIO.s.out.fallback.map((i) => i.id), [3]);
  assert.match(NQ.run(sw({ field: '', v1: 'x' }), [{ id: 1 }]).errors[0], /field/);
  assert.match(NQ.run(sw({ field: 'city', v1: '', v2: '', v3: '' }), [{ id: 1 }]).errors[0], /rule/);
});

test('Merge joins two roads into one list', () => {
  const level = LEVELS.find((l) => l.id === 'k2-merge');
  const r = NQ.run(build(level), level.trigger.items);
  const merge = build(level).nodes.find((n) => n.type === 'merge').id;
  assert.equal(r.nodeIO[merge].out.out.length, 5);
});

test('Fix-it puzzles start broken and the fix works', () => {
  for (const level of LEVELS.filter((l) => l.puzzle === 'fix')) {
    assert.equal(NQ.check(level, NQ.run(startWf(level), level.trigger.items)).ok, false, level.id);
    assert.equal(NQ.check(level, NQ.run(build({ solution: level.solution }), level.trigger.items)).ok, true, level.id);
  }
});

test('Predict puzzles: the right answer is what really happens when it runs', () => {
  const counts = { 'k5-predict-if': (r) => String(r.slack.length), 'k6-predict-switch': (r) => String(r.sheets.length), 'k7-predict-ai': (r) => r.ai[0].output };
  for (const level of LEVELS.filter((l) => l.puzzle === 'predict')) {
    const r = NQ.run(startWf(level), level.trigger.items);
    assert.equal(level.predict.options[level.predict.answer], counts[level.id](r), level.id);
    assert.ok(level.predict.explain.length > 40);
  }
});

/* ---------- AI Agents ---------- */
const aiRun = (system, prompt, items) => NQ.run({
  nodes: [{ id: 'trigger', type: 'trigger', params: {} }, { id: 'a', type: 'ai', params: { system, prompt } }],
  edges: [{ from: 'trigger', port: 'out', to: 'a' }],
}, items);

test('the AI only sees what is in the prompt', () => {
  const items = [{ id: 1, review: 'Terrible and cold' }, { id: 2, review: 'Loved it' }];
  const good = aiRun('Classify the review as positive or negative.', '{{review}}', items);
  assert.deepEqual(good.nodeIO.a.out.out.map((i) => i.output), ['negative', 'positive']);
  const blind = aiRun('Classify the review as positive or negative.', 'Classify this review', items);
  assert.equal(blind.ai.every((a) => a.blind), true);
  assert.match(aiRun('', '{{review}}', items).errors[0], /instructions/);
  assert.match(aiRun('Classify positive or negative', '', items).errors[0], /prompt/);
});

test('without a "not sure" rule the AI makes things up; with it, it stays honest', () => {
  const facts = 'Answer using only these facts. Cleaning costs 500.';
  const q = [{ id: 1, text: 'How much is cleaning?' }, { id: 2, text: 'Do you do braces?' }];
  const loose = aiRun(facts, '{{text}}', q);
  assert.match(loose.ai[0].output, /500/);
  assert.equal(loose.ai[1].madeUp, true);
  const honest = aiRun(facts + ' If it is not in the facts, say you are not sure.', '{{text}}', q);
  assert.equal(honest.ai[1].madeUp, false);
  assert.match(honest.ai[1].output, /not sure/);
});

test('AI review replies use the name from the prompt and the sign-off from the instructions', () => {
  const r = aiRun('Reply to this review. Sign as Team Cafe.', '{{name}} wrote: {{review}}', [{ id: 1, name: 'Ravi', review: 'Rude staff, dirty table' }]);
  assert.match(r.ai[0].output, /^Dear Ravi, .*sorry.* - Team Cafe$/);
  const noName = aiRun('Reply to this review.', '{{review}}', [{ id: 1, name: 'Ravi', review: 'Great food' }]);
  assert.doesNotMatch(noName.ai[0].output, /Ravi/);
});

/* ---------- Check my n8n workflow ---------- */
const W1 = () => LEVELS.find((l) => l.id === 'w6-lead-alert').workflow();
test('checker: bad JSON and empty input get a friendly answer', () => {
  assert.equal(NQ.checkN8n('').verdict, 'empty');
  assert.match(NQ.checkN8n('{nodes: oops').findings[0].text, /not valid workflow JSON/);
  assert.match(NQ.checkN8n('{"a":1}').findings[0].text, /no "nodes"/);
});

test('checker: a fresh download is flagged for placeholders and accounts, then passes once set up', () => {
  const raw = NQ.checkN8n(JSON.stringify(W1()));
  assert.equal(raw.verdict, 'bad');
  assert.equal(raw.build, 'w6-lead-alert');
  assert.ok(raw.findings.some((f) => f.level === 'bad' && /PASTE_THE_OWNER_EMAIL/.test(f.text)));
  assert.ok(raw.findings.some((f) => f.level === 'warn' && /needs an account/.test(f.text)));
  const wf = W1();
  for (const n of wf.nodes) {
    if (n.type.endsWith('googleSheets')) { n.parameters.documentId.value = 'https://docs.google.com/spreadsheets/d/abc'; n.credentials = { googleSheetsOAuth2Api: { id: '1', name: 'Sheets' } }; }
    if (n.type.endsWith('gmail')) { n.parameters.sendTo = 'owner@example.com'; n.credentials = { gmailOAuth2: { id: '2', name: 'Gmail' } }; }
  }
  const fixed = NQ.checkN8n(JSON.stringify(wf));
  assert.equal(fixed.verdict, 'good', JSON.stringify(fixed.findings.filter((f) => f.level !== 'good')));
});

test('checker: catches game shortcuts, fixed-mode braces, typed-in keys and loose nodes', () => {
  const wf = {
    nodes: [
      { name: 'Start', type: 'n8n-nodes-base.scheduleTrigger', parameters: {} },
      { name: 'Call API', type: 'n8n-nodes-base.httpRequest', parameters: { url: '=https://x.example/?q={{city}}', headerParameters: { parameters: [{ name: 'X-Goog-Api-Key', value: 'AIzaSyA1234567890abcdefghijklmnopqrstu' }] } } },
      { name: 'Say hi', type: 'n8n-nodes-base.slack', parameters: { text: 'Hi {{ $json.name }}' }, credentials: { slackApi: { id: '1', name: 'S' } } },
      { name: 'Lonely', type: 'n8n-nodes-base.set', parameters: {} },
    ],
    connections: { Start: { main: [[{ node: 'Call API', type: 'main', index: 0 }]] }, 'Call API': { main: [[{ node: 'Say hi', type: 'main', index: 0 }]] } },
  };
  const t = NQ.checkN8n(JSON.stringify(wf)).findings.map((f) => f.level + ': ' + f.text).join('\n');
  assert.match(t, /bad: .*game shortcut \{\{city\}\}.*\{\{ \$json\.city \}\}/);
  assert.match(t, /warn: .*Fixed mode/);
  assert.match(t, /bad: .*Google API key typed straight into/);
  assert.match(t, /warn: "Lonely" has nothing connected before it/);
});

test('checker: no Workshop build triggers false alarms about wiring, expressions or keys', () => {
  for (const w of LEVELS.filter((l) => l.kind === 'workshop')) {
    const f = NQ.checkN8n(JSON.stringify(w.workflow())).findings;
    assert.equal(NQ.checkN8n(JSON.stringify(w.workflow())).build, w.id, `${w.id} detected`);
    for (const x of f) assert.doesNotMatch(x.text, /connected before|Fixed mode|game shortcut|typed straight|does not exist|no trigger/i, `${w.id}: ${x.text}`);
  }
});
