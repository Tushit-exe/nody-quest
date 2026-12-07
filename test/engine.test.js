const { test } = require('node:test');
const assert = require('node:assert/strict');
const NQ = require('../js/engine.js');
require('../js/info.js');
require('../js/lessons.js');
const LEVELS = require('../js/levels.js');
require('../js/master.js');
require('../js/arena.js');
require('../js/workshop.js');

const build = (level) => {
  const src = level.solution || level.start;
  return {
    nodes: src.nodes.map((n) => ({ params: {}, x: 0, y: 0, ...n })),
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

test('there are 8 lessons followed by the practice levels', () => {
  assert.equal(LEVELS.filter((l) => l.kind === 'lesson').length, 8);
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
