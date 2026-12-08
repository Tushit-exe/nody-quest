const { test } = require('node:test');
const assert = require('node:assert/strict');
const NQ = require('../js/engine.js');
require('../js/mockapi.js'); require('../js/mockai.js'); require('../js/info.js'); require('../js/lessons.js');
require('../js/levels.js');
const WORKSHOPS = require('../js/workshop.js');
require('../js/doctor.js');

const ids = (r) => r.findings.map((f) => f.id);
const byId = (r, id) => r.findings.filter((f) => f.id === id);
const LEAD_ALERT = () => WORKSHOPS.find((w) => w.id === 'w6-lead-alert').workflow();

test('bad JSON, empty input and non-workflows get a friendly answer, not a crash', () => {
  assert.match(NQ.diagnose('').error, /Paste a workflow first/);
  assert.match(NQ.diagnose('{nodes: oops').error, /not valid workflow JSON/);
  assert.match(NQ.diagnose('{"a":1}').error, /no "nodes" list/);
  assert.equal(NQ.doctorFix('{nope').ok, false);
});

test('every Workshop build is recognised and scores Healthy, with no false alarms', () => {
  for (const w of WORKSHOPS) {
    const r = NQ.diagnose(w.workflow());
    assert.ok(r.ok, w.id);
    assert.equal(r.build, w.id, `${w.id} detected`);
    assert.equal(r.grade, 'Healthy', `${w.id} scored ${r.score}: ${ids(r)}`);
    assert.equal(r.counts.error, 0, `${w.id}: ${ids(r)}`);
    for (const id of ['orphan', 'dangling', 'fixed-mode', 'game-expr', 'secret', 'no-trigger', 'no-retry']) assert.ok(!ids(r).includes(id), `${w.id}: ${id}`);
  }
});

test('a fresh download lists its setup steps, and they clear once it is set up', () => {
  const raw = NQ.diagnose(LEAD_ALERT());
  assert.ok(byId(raw, 'placeholder').some((f) => /PASTE_THE_OWNER_EMAIL/.test(f.why)));
  assert.ok(byId(raw, 'no-account').length >= 1);
  assert.ok(raw.findings.filter((f) => f.severity === 'todo').length >= 2);
  const wf = LEAD_ALERT();
  for (const n of wf.nodes) {
    if (n.type.endsWith('googleSheets')) { n.parameters.documentId.value = 'https://docs.google.com/spreadsheets/d/abc'; n.credentials = { googleSheetsOAuth2Api: { id: '1', name: 'Sheets' } }; }
    if (n.type.endsWith('gmail')) { n.parameters.sendTo = 'owner@example.com'; n.credentials = { gmailOAuth2: { id: '2', name: 'Gmail' } }; }
  }
  const set = NQ.diagnose(wf);
  assert.equal(set.counts.todo, 0, JSON.stringify(set.findings.filter((f) => f.severity === 'todo')));
  assert.equal(set.counts.error, 0);
});

const MESSY = () => ({
  nodes: [
    { name: 'Start', type: 'n8n-nodes-base.scheduleTrigger', parameters: {} },
    { name: 'Call API', type: 'n8n-nodes-base.httpRequest', parameters: { url: '=https://x.example/?q={{city}}', headerParameters: { parameters: [{ name: 'X-Goog-Api-Key', value: 'AIzaSyA1234567890abcdefghijklmnopqrstu' }] } } },
    { name: 'Say hi', type: 'n8n-nodes-base.slack', parameters: { text: 'Hi {{ $json.name }}' }, credentials: { slackApi: { id: '1', name: 'S' } } },
    { name: 'Lonely', type: 'n8n-nodes-base.set', parameters: {} },
    { name: 'Old step', type: 'n8n-nodes-base.set', parameters: {}, disabled: true },
  ],
  connections: {
    Start: { main: [[{ node: 'Call API', type: 'main', index: 0 }]] },
    'Call API': { main: [[{ node: 'Say hi', type: 'main', index: 0 }, { node: 'Gone', type: 'main', index: 0 }]] },
  },
  pinData: { Start: [{ json: {} }] },
});

test('catches game shortcuts, fixed-mode braces, typed-in keys, loose nodes and broken lines', () => {
  const r = NQ.diagnose(MESSY());
  assert.match(byId(r, 'game-expr')[0].fix, /\{\{ \$json\.city \}\}/);
  assert.equal(byId(r, 'fixed-mode')[0].node, 'Say hi');
  assert.match(byId(r, 'secret')[0].title, /Google API key/);
  assert.ok(byId(r, 'orphan').some((f) => f.node === 'Lonely'));
  assert.ok(byId(r, 'dangling').some((f) => f.node === 'Gone'));
  for (const id of ['no-retry', 'pinned', 'disabled']) assert.ok(ids(r).includes(id), id);
});

test('a typed-in secret caps the score at Risky or worse, and is never echoed in full', () => {
  const token = 'Bearer abcdefghijklmnopqrstuvwxyz123456';
  const wf = { nodes: [{ name: 'Hook', type: 'n8n-nodes-base.webhook', parameters: { authentication: 'headerAuth' } },
    { name: 'Call', type: 'n8n-nodes-base.httpRequest', retryOnFail: true, parameters: { headerParameters: { parameters: [{ name: 'Authorization', value: token }] } } }],
    connections: { Hook: { main: [[{ node: 'Call', type: 'main', index: 0 }]] } }, settings: { errorWorkflow: 'x' } };
  const r = NQ.diagnose(wf);
  assert.ok(r.score <= 45, String(r.score));
  assert.ok(['Risky', 'Needs surgery'].includes(r.grade));
  assert.ok(!JSON.stringify(r).includes('abcdefghijklmnopqrstuvwxyz'));
});

test('Fix it for me repairs the safe things and leaves the rest as advice', () => {
  const fx = NQ.doctorFix(MESSY());
  assert.ok(fx.ok);
  const wf = fx.wf;
  const node = (name) => wf.nodes.find((n) => n.name === name);
  assert.equal(node('Old step'), undefined, 'disabled node removed');
  assert.equal(node('Call API').retryOnFail, true);
  assert.equal(node('Call API').parameters.url, '=https://x.example/?q={{ $json.city }}');
  assert.equal(node('Say hi').parameters.text, '=Hi {{ $json.name }}');
  assert.doesNotMatch(JSON.stringify(wf), /AIzaSy/);
  assert.equal(wf.pinData, undefined);
  assert.deepEqual(wf.connections['Call API'].main[0].map((t) => t.node), ['Say hi']);
  assert.ok(fx.changes.length >= 5);
  const after = NQ.diagnose(wf);
  for (const id of ['game-expr', 'fixed-mode', 'secret', 'no-retry', 'pinned', 'disabled', 'dangling']) assert.ok(!ids(after).includes(id), id);
  assert.ok(ids(after).includes('orphan'), 'wiring is left for a person to decide');
  assert.ok(after.score > NQ.diagnose(MESSY()).score);
});

test('fixing does not touch the original, and a clean build needs no fixes', () => {
  const orig = MESSY();
  const copy = JSON.stringify(orig);
  NQ.doctorFix(orig);
  assert.equal(JSON.stringify(orig), copy);
  for (const w of WORKSHOPS) assert.equal(NQ.diagnose(w.workflow()).fixable, 0, w.id);
});

test('the messy sample needs surgery, and its IF finding links to the lesson', () => {
  const r = NQ.diagnose(NQ.DOCTOR_SAMPLE);
  assert.equal(r.grade, 'Needs surgery');
  for (const id of ['secret', 'placeholder', 'orphan', 'game-expr']) assert.ok(ids(r).includes(id), id);
  assert.ok(r.findings.some((f) => f.lesson === 'l5-branches'));
});
