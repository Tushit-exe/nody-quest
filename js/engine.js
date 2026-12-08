/* Nody Quest engine: runs a tiny workflow graph and checks the result. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const OPS = {
    '>': (a, b) => Number(a) > Number(b),
    '>=': (a, b) => Number(a) >= Number(b),
    '<': (a, b) => Number(a) < Number(b),
    '<=': (a, b) => Number(a) <= Number(b),
    '=': (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase(),
    '!=': (a, b) => String(a).trim().toLowerCase() !== String(b).trim().toLowerCase(),
    contains: (a, b) => String(a).toLowerCase().includes(String(b).toLowerCase()),
    'is empty': (a) => a === undefined || a === null || String(a).trim() === '',
    'is not empty': (a) => !(a === undefined || a === null || String(a).trim() === ''),
  };
  const NUMERIC = new Set(['>', '>=', '<', '<=']);
  const SWITCH_PORTS = ['r1', 'r2', 'r3', 'fallback'];
  NQ.SWITCH_PORTS = SWITCH_PORTS;
  const NO_VALUE = new Set(['is empty', 'is not empty']);
  NQ.NO_VALUE_OPS = NO_VALUE;
  NQ.OPERATORS = Object.keys(OPS);

  const edgeKey = (e) => `${e.from}:${e.port}>${e.to}`;
  NQ.edgeKey = edgeKey;

  // Expressions: the game's short {{name}} and real n8n's {{ $json.name }} or {{ $json["name"] }} both work.
  const EXPR = /\{\{\s*(?:\$json(?:\.([\w]+)|\[\s*["']([^"']+)["']\s*\])|([\w]+))\s*\}\}/g;
  function fill(tpl, item) {
    return String(tpl).replace(EXPR, (_, a, b, c) => {
      const k = a || b || c;
      return item[k] === undefined ? '' : String(item[k]);
    });
  }
  NQ.fill = fill;
  // write every expression the game's way ({{name}}) or the real n8n way ({{ $json.name }})
  NQ.toGame = (str) => String(str ?? '').replace(EXPR, (_, a, b, c) => `{{${a || b || c}}}`);
  NQ.toReal = (str) => String(str ?? '').replace(EXPR, (_, a, b, c) => `{{ $json.${a || b || c} }}`);

  function describe(item) {
    return Object.entries(item)
      .filter(([k]) => k !== 'id')
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
  }

  function exec(node, items, result) {
    const p = node.params || {};
    const fail = (msg) => {
      result.errors.push(msg);
      result.nodeErrors[node.id] = msg;
      return {};
    };
    switch (node.type) {
      case 'trigger':
        return { out: items };
      case 'if': {
        if (!p.field) return fail('The IF node needs a field to check. Pick one from the dropdown.');
        if (!NO_VALUE.has(p.op) && String(p.value ?? '').trim() === '') return fail('The IF node needs a value to compare with.');
        if (NUMERIC.has(p.op) && Number.isNaN(Number(p.value))) {
          return fail(`"${p.value}" is not a number, so the IF node can't use ${p.op}. Type a number, like 1000.`);
        }
        const test = OPS[p.op] || OPS['='];
        const t = [], f = [];
        for (const it of items) (test(it[p.field], p.value) ? t : f).push(it);
        return { true: t, false: f };
      }
      case 'set': {
        if (!p.field || !String(p.field).trim()) return fail('The Edit Fields node needs a field name.');
        return { out: items.map((it) => ({ ...it, [p.field.trim()]: fill(p.value ?? '', it) })) };
      }
      case 'slack':
        for (const it of items) {
          result.slack.push({ node: node.id, id: it.id, text: p.message && p.message.trim() ? fill(p.message, it) : describe(it) });
        }
        return {};
      case 'http': {
        const method = String(p.method || '').toUpperCase();
        if (!method) return fail('Pick a method in the HTTP Request node: GET to fetch data, POST to send it.');
        if (!String(p.url || '').trim()) return fail(`The HTTP Request node needs a URL (the address of the app), like ${NQ.MOCK_API ? NQ.MOCK_API.base : 'https://…'}/orders`);
        const out = [];
        for (const it of items) {
          const url = fill(p.url, it).trim();
          const res = NQ.mockApi(method, url, String(p.key || '').trim(), it);
          result.http.push({ node: node.id, method, url, status: res.status, statusText: res.statusText, count: res.items.length });
          if (!(res.status >= 200 && res.status < 300)) {
            return fail(`${res.status ? res.status + ' ' : ''}${res.statusText}: ${res.message}`);
          }
          for (const r of res.items) out.push({ ...r });
        }
        return { out };
      }
      case 'whatsapp': {
        if (!String(p.to || '').trim()) return fail('The WhatsApp node needs a phone number to send to. Use an expression like {{phone}} so each person gets their own message.');
        if (!String(p.message || '').trim()) return fail('The WhatsApp node needs a message to send.');
        for (const it of items) {
          result.whatsapp.push({ node: node.id, id: it.id, to: fill(p.to, it).trim(), text: fill(p.message, it).trim() });
        }
        return {};
      }
      case 'switch': {
        // like n8n's Switch in Rules mode: the first rule that matches wins, anything else goes to the fallback
        if (!p.field) return fail('The Switch node needs a field to look at. Pick one from the dropdown.');
        const rules = SWITCH_PORTS.slice(0, 3).map((port, i) => [port, String(p['v' + (i + 1)] ?? '').trim()]).filter(([, v]) => v !== '');
        if (!rules.length) return fail('The Switch node needs at least one rule value, like "high" in the first box.');
        const out = { r1: [], r2: [], r3: [], fallback: [] };
        for (const it of items) {
          const hit = rules.find(([, v]) => OPS['='](it[p.field], v));
          out[hit ? hit[0] : 'fallback'].push(it);
        }
        return out;
      }
      case 'merge':
        // every line coming in is already collected into one list, so Merge (Append) just passes them on together
        return { out: items };
      case 'ai': {
        if (!String(p.system || '').trim()) return fail('The AI Agent needs instructions (a system message) telling it what its job is.');
        if (!String(p.prompt || '').trim()) return fail('The AI Agent needs a prompt: the text it should work on. Use an expression like {{review}} so it sees each item.');
        const out = [];
        for (const it of items) {
          const prompt = fill(p.prompt, it).trim();
          const ans = NQ.mockAI(String(p.system), prompt);
          result.ai.push({ node: node.id, id: it.id, prompt, output: ans.output, mode: ans.mode, madeUp: !!ans.madeUp, blind: prompt === String(p.prompt).trim() });
          out.push({ ...it, output: ans.output });
        }
        return { out };
      }
      case 'sheets':
        for (const it of items) {
          const row = { ...it };
          Object.defineProperty(row, '__node', { value: node.id }); // hidden from Object.entries
          result.sheets.push(row);
        }
        return {};
      default:
        return fail(`Unknown node type "${node.type}".`);
    }
  }

  NQ.run = function run(workflow, inputItems) {
    const result = { slack: [], sheets: [], whatsapp: [], http: [], ai: [], edgeCounts: {}, nodeStats: {}, nodeIO: {}, nodeErrors: {}, errors: [], warnings: [] };
    const nodes = new Map(workflow.nodes.map((n) => [n.id, n]));
    const trigger = workflow.nodes.find((n) => n.type === 'trigger');
    if (!trigger) { result.errors.push('Your workflow has no trigger.'); return result; }

    const outEdges = new Map();
    for (const e of workflow.edges) {
      if (!nodes.has(e.from) || !nodes.has(e.to)) continue;
      if (!outEdges.has(e.from)) outEdges.set(e.from, []);
      outEdges.get(e.from).push(e);
    }

    const reach = new Set([trigger.id]);
    const stack = [trigger.id];
    while (stack.length) {
      const id = stack.pop();
      for (const e of outEdges.get(id) || []) if (!reach.has(e.to)) { reach.add(e.to); stack.push(e.to); }
    }
    for (const n of workflow.nodes) {
      if (!reach.has(n.id)) result.warnings.push(`A ${n.type} node isn't connected to the trigger, so it never runs.`);
    }

    const indeg = new Map([...reach].map((id) => [id, 0]));
    for (const id of reach) for (const e of outEdges.get(id) || []) indeg.set(e.to, indeg.get(e.to) + 1);

    const inbox = new Map([[trigger.id, inputItems.map((i) => ({ ...i }))]]);
    const queue = [...reach].filter((id) => indeg.get(id) === 0);
    let processed = 0;
    while (queue.length) {
      const id = queue.shift();
      processed++;
      const items = inbox.get(id) || [];
      const outs = exec(nodes.get(id), items, result);
      result.nodeStats[id] = { in: items.length };
      result.nodeIO[id] = { in: items.map((i) => ({ ...i })), out: outs };
      for (const e of outEdges.get(id) || []) {
        const arr = outs[e.port] || [];
        result.edgeCounts[edgeKey(e)] = arr.length;
        inbox.set(e.to, (inbox.get(e.to) || []).concat(arr.map((i) => ({ ...i }))));
        indeg.set(e.to, indeg.get(e.to) - 1);
        if (indeg.get(e.to) === 0) queue.push(e.to);
      }
    }
    if (processed < reach.size) result.errors.push('Your workflow loops back on itself. Workflows flow one way.');
    return result;
  };

  function diff(got, want) {
    const rest = [...got];
    const missing = [];
    for (const w of want) {
      const i = rest.findIndex((x) => x === w);
      if (i < 0) missing.push(w); else rest.splice(i, 1);
    }
    return { missing, extra: rest };
  }

  NQ.check = function check(level, result) {
    if (result.errors.length) return { ok: false, notes: result.errors.slice() };
    const notes = [];
    const ex = level.expect || {};
    const label = (id) => {
      const it = level.trigger.items.find((i) => i.id === id);
      return it ? it.name || it.customer || `#${id}` : `#${id}`;
    };
    const ids = (where, got, want) => {
      const d = diff(got, want);
      if (d.missing.length) notes.push(`${where} should have received ${d.missing.map(label).join(', ')} but didn't.`);
      if (d.extra.length) notes.push(`${where} received ${d.extra.map(label).join(', ')} but shouldn't have.`);
    };
    if (ex.slackIds) ids('Slack', result.slack.map((s) => s.id), ex.slackIds);
    if (ex.sheetsIds) ids('Google Sheets', result.sheets.map((r) => r.id), ex.sheetsIds);
    if (ex.sheetsFields) {
      for (const [k, v] of Object.entries(ex.sheetsFields)) {
        if (result.sheets.some((r) => String(r[k]) !== String(v))) {
          notes.push(`Every row in Google Sheets should have ${k} = "${v}".`);
        }
      }
    }
    if (ex.sheetsById) {
      for (const [id, fields] of Object.entries(ex.sheetsById)) {
        const row = result.sheets.find((r) => String(r.id) === String(id));
        if (!row) continue; // missing rows are reported by sheetsIds
        for (const [k, v] of Object.entries(fields)) {
          if (String(row[k]) !== String(v)) notes.push(`In Google Sheets, ${label(Number(id))} should have ${k} = "${v}" (found "${row[k] === undefined ? '' : row[k]}").`);
        }
      }
    }
    if (ex.sheetsIncludes) {
      // { id: { field: ['words', 'it', 'must', 'contain'] } }, case-insensitive
      for (const [id, fields] of Object.entries(ex.sheetsIncludes)) {
        const row = result.sheets.find((r) => String(r.id) === String(id));
        if (!row) continue;
        for (const [k, words] of Object.entries(fields)) {
          for (const w of words) {
            if (!String(row[k] ?? '').toLowerCase().includes(String(w).toLowerCase())) {
              notes.push(`In Google Sheets, ${label(Number(id))}'s ${k} should mention "${w}" but says: "${row[k] ?? ''}"`);
            }
          }
        }
      }
    }
    if (ex.whatsapp) {
      // each rule: these people must get a WhatsApp reply, to their own number, containing these words
      const to = (id) => {
        const it = level.trigger.items.find((i) => i.id === id);
        return it && (it.from || it.phone);
      };
      const got = result.whatsapp.map((m) => m.id);
      const want = ex.whatsapp.flatMap((r) => r.ids);
      ids('WhatsApp', got, want);
      for (const rule of ex.whatsapp) {
        for (const id of rule.ids) {
          const msg = result.whatsapp.find((m) => m.id === id);
          if (!msg) continue;
          if (to(id) && msg.to !== to(id)) notes.push(`The WhatsApp reply to ${label(id)} went to "${msg.to}" instead of their number ${to(id)}. Use {{from}} in the "To" box.`);
          for (const w of rule.mustInclude || []) {
            if (!msg.text.toLowerCase().includes(w.toLowerCase())) notes.push(`${label(id)}'s reply should mention "${w}" but said: "${msg.text}"`);
          }
          for (const w of rule.mustNotInclude || []) {
            if (msg.text.toLowerCase().includes(w.toLowerCase())) notes.push(`${label(id)}'s reply should NOT say "${w}", but it did: "${msg.text}"`);
          }
          if (rule.personal && !msg.text.includes(label(id))) notes.push(`${label(id)}'s reply should greet them by name. Use {{name}} in the message.`);
        }
      }
    }
    if (ex.slackMessages) {
      const d = diff(result.slack.map((s) => s.text.trim()), ex.slackMessages);
      for (const m of d.missing) notes.push(`Slack should have sent: "${m}"`);
      for (const m of d.extra) notes.push(`Slack sent an unexpected message: "${m}"`);
    }
    return { ok: notes.length === 0, notes };
  };

  /* ---------- lessons: is adding this node on the right path? ---------- */
  // Uses the lesson's own reference solution as the right path. Returns null when the
  // node is fine to add, or { reason: 'unused' | 'extra', have, need } when it isn't.
  NQ.nodeCheck = function nodeCheck(level, workflow, type) {
    if (!level || level.kind !== 'lesson') return null;
    const plan = level.solution || level.start;
    if (!plan) return null;
    const need = plan.nodes.filter((n) => n.type === type).length;
    const have = workflow.nodes.filter((n) => n.type === type).length;
    if (need === 0) return { reason: 'unused', have, need };
    if (have >= need) return { reason: 'extra', have, need };
    return null;
  };

  /* ---------- plain-language story of a run: everyday words, the technical term in (brackets) ---------- */
  const OP_WORDS = { 'is empty': 'empty', 'is not empty': 'filled in', '>': 'more than', '>=': 'at least', '<': 'less than', '<=': 'at most', '=': 'exactly', '!=': 'anything except', contains: 'containing' };
  const who = (it) => it.name || it.customer || it.title || `#${it.id}`;
  function list(items, max = 4) {
    const names = items.map(who);
    if (!names.length) return 'nobody';
    if (names.length > max) return `${names.slice(0, max - 1).join(', ')} and ${names.length - max + 1} more`;
    return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  const count = (n) => (n === 1 ? '1 entry' : `${n} entries`);
  const quote = (t) => `"${t}"` + (/[.!?]$/.test(t) ? '' : '.');

  // Each step says which part of the canvas it is about (`on`: a node id, 'edges' or 'end'),
  // so Nody can hover beside that part while explaining it.
  NQ.explainSteps = function explainSteps(workflow, result, level) {
    const steps = [];
    let at = null;
    const lines = { push: (text) => steps.push({ text, on: at }), get length() { return steps.length; } };
    const nodes = new Map(workflow.nodes.map((n) => [n.id, n]));
    const hasEdge = workflow.edges.length > 0;
    // nodeIO is filled in the order the nodes ran, so this reads like a story
    for (const [id, io] of Object.entries(result.nodeIO || {})) {
      const n = nodes.get(id);
      if (!n) continue;
      at = id;
      const p = n.params || {};
      const ins = io.in || [];
      switch (n.type) {
        case 'trigger':
          const facts = Object.keys(ins[0] || {}).filter((k) => k !== 'id').slice(0, 3);
          lines.push(`It all started when ${count(ins.length)} came in from "${level.trigger.label}" (the Trigger). ` +
            `That's the doorbell that wakes the whole thing up. Each entry (an item) is a little bundle of facts (fields)` +
            (facts.length ? `, here ${facts.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : '.'));
          if (hasEdge) steps.push({ on: 'edges', text: 'The lines you drew (connections) are the roads. Every entry travels along them from box to box (node to node).' });
          break;
        case 'if': {
          const t = io.out.true || [], f = io.out.false || [];
          const question = p.op === 'contains' ? `does the ${p.field} contain "${p.value}"`
            : `is the ${p.field} ${NO_VALUE.has(p.op) ? OP_WORDS[p.op] : `${OP_WORDS[p.op] || 'exactly'} ${NUMERIC.has(p.op) ? p.value : `"${p.value}"`}`}`;
          lines.push(`Then a yes/no question was asked about every entry: ${question}? (an IF node checking a condition) ` +
            `${t.length ? `${list(t)} said yes and took the green road (the true branch)` : 'Nobody said yes'}` +
            `${f.length ? `, while ${list(f)} said no and took the red road (the false branch).` : '.'}`);
          break;
        }
        case 'set': {
          const out = io.out.out || [];
          const dynamic = /\{\{.*\}\}/.test(String(p.value || ''));
          const sample = out[0] ? ` For ${who(out[0])} it became "${out[0][String(p.field).trim()]}".` : '';
          lines.push(`Next, ${list(out)} each got a sticky note added: a fact called "${p.field}" (Edit Fields, setting a field).` +
            (dynamic ? ` Because you wrote a {{placeholder}} (an expression), every entry got its own version.${sample}` : sample));
          break;
        }
        case 'slack': {
          const msgs = (result.slack || []).filter((m) => m.node === id);
          lines.push(`${list(ins)} ${ins.length === 1 ? 'was' : 'were'} announced in the team chat (the Slack node sent ${msgs.length === 1 ? 'a message' : `${msgs.length} messages`}).` +
            (/\{\{.*\}\}/.test(String(p.message || '')) ? ' Your {{placeholders}} (expressions) were swapped for each person\'s real details, so everyone got their own message.' : '') +
            (msgs[0] ? ` The first one said: ${quote(msgs[0].text)}` : ''));
          break;
        }
        case 'http': {
          const calls = (result.http || []).filter((h) => h.node === id);
          const out = io.out.out || [];
          const c = calls[0];
          if (!c) break;
          const verb = c.method === 'POST'
            ? `sent each entry's details to another app (a POST request, with the details as the request body)`
            : `asked another app for data (a GET request)`;
          lines.push(`Next, your workflow ${verb} at the address ${c.url.split('?')[0]} (the URL, which is the app's API).` +
            (c.url.includes('?') ? ` The part after the ? (query parameters) told the app exactly what to look for: ${c.url.split('?')[1].replace(/&/g, ', ')}.` : '') +
            (p.key ? ' Your secret pass (the API key) proved you were allowed in.' : '') +
            ` The app answered "${c.status} ${c.statusText}" (a status code) and sent back ${count(out.length)} (the response)` +
            (out[0] ? `, starting with ${who(out[0])}.` : '.'));
          break;
        }
        case 'whatsapp': {
          const msgs = (result.whatsapp || []).filter((m) => m.node === id);
          lines.push(`${list(ins)} ${ins.length === 1 ? 'got' : 'each got'} a WhatsApp reply on their own phone number (the WhatsApp node sent ${msgs.length === 1 ? 'a message' : `${msgs.length} messages`}).` +
            (msgs[0] ? ` The first one, to ${msgs[0].to}, said: ${quote(msgs[0].text)}` : ''));
          break;
        }
        case 'switch': {
          const names = ['r1', 'r2', 'r3'].map((port, i) => [port, p['v' + (i + 1)]]).filter(([, v]) => String(v ?? '').trim());
          const parts = names.map(([port, v]) => `"${v}": ${list(io.out[port] || [])}`);
          const fb = io.out.fallback || [];
          lines.push(`Then every entry was sorted by its ${p.field} into separate roads, like a post office sorting letters by city (a Switch node with rules). ` +
            parts.join('; ') + (fb.length ? `; anything else went to the leftovers road (the fallback output): ${list(fb)}.` : '.'));
          break;
        }
        case 'merge':
          lines.push(`The separate roads joined back into one (a Merge node, in Append mode): ${count(ins.length)} carried on together.`);
          break;
        case 'ai': {
          const calls = (result.ai || []).filter((a) => a.node === id);
          const c = calls[0];
          if (!c) break;
          lines.push(`Next, an AI read each entry (the AI Agent node, powered by a chat model). It followed your instructions (the system message) and only saw what you put in the prompt (the user message)` +
            (c.blind ? ', which was the same text for everyone, so it never saw the actual entry.' : `. For ${who(ins[0] || {})} it wrote: ${quote(String(c.output).slice(0, 140))}`) +
            ' Its answer was saved in a new field called output.');
          if (calls.some((a) => a.madeUp)) lines.push('Careful: for at least one question the AI did not have the facts, so it guessed with confidence (a hallucination). Real AI does this too.');
          break;
        }
        case 'sheets':
          lines.push(`${list(ins)} ${ins.length === 1 ? 'was' : 'were'} written down as new lines in a spreadsheet (the Google Sheets node added ${ins.length === 1 ? 'a row' : `${ins.length} rows`}).`);
          break;
      }
    }
    at = 'end';
    if (lines.length) lines.push("And nobody had to lift a finger. A chain of boxes that does a job on its own every time the doorbell rings is exactly what an automation is (a workflow).");
    return steps;
  };

  NQ.explain = (workflow, result, level) => NQ.explainSteps(workflow, result, level).map((s) => s.text);


  if (typeof module !== 'undefined' && module.exports) module.exports = NQ;
})();
