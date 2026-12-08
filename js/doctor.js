/* Nody Quest Workflow Doctor: reads a workflow built in real n8n (copied from the canvas or
   exported as .json), scores it, explains what to fix, and can repair the safe things itself.
   Pure functions, no network: nothing is uploaded. It reads the JSON only, so it cannot run the
   workflow or find logic bugs; the score is a health check, not a guarantee. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  /* ---------- node types ---------- */
  const NAMES = {
    scheduleTrigger: 'Schedule Trigger', webhook: 'Webhook', manualTrigger: 'Manual Trigger', formTrigger: 'Form Trigger',
    chatTrigger: 'Chat Trigger', whatsAppTrigger: 'WhatsApp Trigger', httpRequest: 'HTTP Request', googleSheets: 'Google Sheets',
    gmail: 'Gmail', slack: 'Slack', whatsApp: 'WhatsApp', if: 'IF', switch: 'Switch', merge: 'Merge', set: 'Edit Fields (Set)',
    code: 'Code', filter: 'Filter', agent: 'AI Agent', lmChatGoogleGemini: 'Google Gemini Chat Model', lmChatOpenAi: 'OpenAI Chat Model',
    memoryBufferWindow: 'Simple Memory', respondToWebhook: 'Respond to Webhook', googleCalendar: 'Google Calendar', stickyNote: 'Sticky Note',
  };
  const short = (type) => String(type || '').replace(/^.*\./, '');
  const friendly = (type) => NAMES[short(type)] || short(type).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
  const isNote = (n) => short(n.type) === 'stickyNote';
  const isTrigger = (n) => /trigger$/i.test(short(n.type)) || short(n.type) === 'webhook' || /\.start$/.test(n.type || '');
  const isSubNode = (n) => /^(lmChat|lm[A-Z]|memory|tool|embeddings|vectorStore|outputParser|textSplitter|documentLoader)/.test(short(n.type));
  const NEEDS_ACCOUNT = new Set(['googleSheets', 'gmail', 'slack', 'whatsApp', 'whatsAppTrigger', 'googleCalendar', 'telegram', 'telegramTrigger',
    'airtable', 'notion', 'hubspot', 'googleDrive', 'discord', 'lmChatGoogleGemini', 'lmChatOpenAi', 'lmChatAnthropic', 'microsoftOutlook']);

  /* ---------- text patterns ---------- */
  const SECRETS = [
    [/^Bearer\s+[A-Za-z0-9._~+/=-]{16,}/, 'a Bearer token'],
    [/AIza[0-9A-Za-z_-]{30,}/, 'a Google API key'],
    [/\bsk-[A-Za-z0-9_-]{20,}/, 'an OpenAI-style secret key'],
    [/\bEAA[A-Za-z0-9]{40,}/, 'a Meta (WhatsApp/Facebook) access token'],
    [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
    [/\bxox[abposr]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
    [/\b\d{8,10}:[A-Za-z0-9_-]{35}\b/, 'a Telegram bot token'],
    [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
    [/\bnqk_live_\w+/, 'the Nody Quest practice key'],
  ];
  const KEY_NAME_RE = /(api[-_ ]?key|secret|password|passwd|token|authorization)$/i;
  const PLACEHOLDER_RE = /\bPASTE[_ ]|\bYOUR_[A-Z_]{3,}|\bREPLACE_ME\b|<your[ _-]/;
  const GAME_EXPR_RE = /\{\{\s*([A-Za-z_]\w*)\s*\}\}/g; // {{name}}: the game's shortcut, not valid n8n
  const NOT_FIELDS = new Set(['true', 'false', 'null', 'undefined']);
  const DEFAULT_NAME_RE = /^(HTTP Request|Set|Edit Fields|Code|IF|If|Merge|Switch|Google Sheets|Slack|Gmail|Webhook|Wait|Function|Respond to Webhook|Filter)\d*$/;
  const SECRET_STAND_IN = 'PASTE_YOUR_KEY_INTO_A_CREDENTIAL';
  const mask = (s) => `"${String(s).slice(0, 4)}…", ${String(s).length} characters long`;
  const clip = (s) => (s.length > 60 ? s.slice(0, 60) + '…' : s);

  // every string in a node's parameters, with a readable label (the nearest field name) and the
  // name of a name/value pair it belongs to (so a header called "Authorization" counts as a secret field)
  function strings(value, label, out, pairName) {
    if (typeof value === 'string') { out.push({ label, str: value, key: pairName || label }); return out; }
    if (Array.isArray(value)) { value.forEach((v) => strings(v, label, out)); return out; }
    if (value && typeof value === 'object') {
      const pair = typeof value.name === 'string' && typeof value.value === 'string' ? value.name : null;
      for (const [k, v] of Object.entries(value)) {
        if (pair && k === 'name') continue;
        const passThrough = ['value', 'values', 'parameters', 'assignments', '__rl'].includes(k);
        strings(v, passThrough ? (pair || label) : k, out, pair && k === 'value' ? pair : null);
      }
    }
    return out;
  }
  // the same walk, but returning a copy with each string replaced by fix(str, key)
  function mapStrings(value, fix, key, pairName) {
    if (typeof value === 'string') return fix(value, pairName || key);
    if (Array.isArray(value)) return value.map((v) => mapStrings(v, fix, key));
    if (value && typeof value === 'object') {
      const pair = typeof value.name === 'string' && typeof value.value === 'string' ? value.name : null;
      const o = {};
      for (const [k, v] of Object.entries(value)) o[k] = pair && k === 'name' ? v : mapStrings(v, fix, k, pair && k === 'value' ? pair : null);
      return o;
    }
    return value;
  }
  const secretIn = (str, key) => {
    const hit = SECRETS.find(([re]) => re.test(str));
    if (hit) return hit[1];
    const literal = !str.startsWith('=');
    if (key && KEY_NAME_RE.test(key) && literal && str.length >= 8 && !PLACEHOLDER_RE.test(str) && !/\s/.test(str.replace(/^Bearer /, ''))) return 'a secret';
    return null;
  };
  const gameShortcuts = (str) => (str.match(GAME_EXPR_RE) || []).filter((m) => !NOT_FIELDS.has(/\{\{\s*(\w+)/.exec(m)[1]));

  /* ---------- reading the input ---------- */
  function parse(input) {
    let wf = input;
    if (typeof input === 'string') {
      const raw = input.trim();
      if (!raw) return { error: 'Paste a workflow first. In n8n: click the canvas, press Ctrl+A (⌘+A on Mac), then Ctrl+C (⌘+C), and paste it here.' };
      try { wf = JSON.parse(raw); } catch (e) {
        return { error: 'That is not valid workflow JSON. Copy it again: select all nodes in n8n (Ctrl/⌘+A) and copy (Ctrl/⌘+C), or open the downloaded .json file and copy everything, from the first { to the last }.' };
      }
    }
    if (Array.isArray(wf) && wf.length === 1) wf = wf[0]; // some exports wrap the workflow in a list
    if (wf && wf.workflow && Array.isArray(wf.workflow.nodes)) wf = wf.workflow;
    if (!wf || typeof wf !== 'object' || !Array.isArray(wf.nodes)) {
      return { error: 'This does not look like an n8n workflow: it has no "nodes" list. Copy the nodes from the n8n canvas, or use the downloaded workflow file.' };
    }
    if (!wf.nodes.some((n) => n && n.type && !isNote(n))) return { error: 'There are no nodes in this workflow yet. Add some in n8n first.' };
    return { wf };
  }

  /* ---------- which Workshop build is it? ---------- */
  function typeCounts(nodes) {
    const m = new Map();
    for (const n of nodes) if (!isNote(n)) m.set(short(n.type), (m.get(short(n.type)) || 0) + 1);
    return m;
  }
  function similarity(a, b) {
    let inter = 0, union = 0;
    for (const k of new Set([...a.keys(), ...b.keys()])) { inter += Math.min(a.get(k) || 0, b.get(k) || 0); union += Math.max(a.get(k) || 0, b.get(k) || 0); }
    return union ? inter / union : 0;
  }
  function matchBuild(wf, nodes, buildId) {
    const builds = (NQ.WORKSHOPS || []).map((W) => ({ W, wf: W.workflow() }));
    if (buildId) return builds.find((b) => b.W.id === buildId) || null;
    const byName = builds.find((b) => wf.name && b.wf.name === wf.name);
    if (byName) return byName;
    let best = 0, match = null;
    for (const b of builds) { const s = similarity(typeCounts(nodes), typeCounts(b.wf.nodes)); if (s > best) { best = s; match = s >= 0.6 ? b : match; } }
    return match;
  }

  /* ---------- the check-up ---------- */
  // severity: error (fix first), warning (should fix), info (nice to have), todo (setup to finish, no points off)
  const WEIGHT = { error: 20, warning: 8, info: 2, todo: 0 };
  const SECRET_CAP = 45; // a workflow with a key typed into it is never better than "Risky"

  NQ.diagnose = function diagnose(input, opts) {
    const p = parse(input);
    if (p.error) return { ok: false, error: p.error };
    const wf = p.wf;
    const buildId = opts && opts.buildId;
    const findings = [];
    const passes = [];
    const add = (severity, id, node, title, why, fix, extra) => findings.push(Object.assign({ severity, id, node: node || null, title, why, fix, lesson: null, autofix: null }, extra));

    const all = wf.nodes.filter((n) => n && typeof n === 'object' && n.type);
    const real = all.filter((n) => !isNote(n));
    const active = real.filter((n) => !n.disabled);
    const names = new Set(all.map((n) => n.name));
    const conns = wf.connections && typeof wf.connections === 'object' ? wf.connections : {};
    const match = matchBuild(wf, real, buildId);

    /* compared with a Workshop build */
    if (match) {
      const have = typeCounts(real);
      const missing = [...typeCounts(match.wf.nodes)].filter(([t, c]) => (have.get(t) || 0) < c).map(([t]) => friendly(t));
      if (missing.length) add('error', 'build-missing', null, `Missing nodes from the ${match.W.title} build`,
        `Compared with the Workshop build, this has no ${missing.join(', ')}.`, 'Download the build again from its Workshop page, or add the missing nodes.');
      else passes.push(`Has every node the ${match.W.title} build needs`);
    }

    /* 1. a trigger */
    const triggers = active.filter(isTrigger);
    if (!triggers.length) {
      add('error', 'no-trigger', null, 'No trigger node',
        'Every workflow needs something that starts it. Without one, nothing ever runs it.',
        'Add a Schedule, Webhook, Form or app trigger as the first node.', { lesson: 'l1-triggers' });
    } else if (triggers.every((n) => short(n.type) === 'manualTrigger')) {
      add('info', 'manual-only', null, 'Only runs when you click the button',
        'A Manual Trigger is great for testing, but the workflow will never run on its own.', 'Swap it for a Schedule, Webhook or app trigger when it is ready.', { lesson: 'l1-triggers' });
    } else passes.push(`Starts with ${triggers.map((n) => `"${n.name}"`).join(' and ')}`);

    /* 2. wiring: lines to nodes that do not exist, and nodes nothing leads to */
    const next = new Map();
    const plugged = new Set(); // sub-nodes (AI models, tools, memory) plug INTO another node
    let dangling = 0;
    for (const [from, kinds] of Object.entries(conns)) {
      for (const [kind, outs] of Object.entries(kinds || {})) {
        for (const arr of outs || []) for (const t of arr || []) {
          if (!t || !t.node) continue;
          if (!names.has(from) || !names.has(t.node)) {
            dangling++;
            add('error', 'dangling', !names.has(from) ? from : t.node, 'A line points to a node that does not exist',
              `"${from}" is connected to "${t.node}", but one of them is not in this workflow. Was it renamed or deleted?`,
              'Re-draw that line in n8n.', { autofix: 'dangling' });
            continue;
          }
          if (/^ai_/.test(kind)) plugged.add(from);
          if (!next.has(from)) next.set(from, []);
          next.get(from).push(t.node);
        }
      }
    }
    const reached = new Set(triggers.map((n) => n.name));
    const stack = [...reached];
    while (stack.length) for (const t of next.get(stack.pop()) || []) if (!reached.has(t)) { reached.add(t); stack.push(t); }
    let loose = 0;
    for (const n of active) {
      if (isSubNode(n)) {
        if (!plugged.has(n.name)) { loose++; add('warning', 'unplugged', n.name, 'Not plugged into an AI Agent', `${friendly(n.type)} only works when it is plugged into an agent's slot.`, "Drag its dot onto the AI Agent's matching slot."); }
      } else if (isTrigger(n)) {
        if (!next.has(n.name) && real.length > 1) { loose++; add('warning', 'orphan', n.name, 'The trigger is not connected to anything', 'It starts the workflow, but no line leads on from it, so nothing else runs.', 'Draw a line from the trigger to the first step.', { lesson: 'l1-triggers' }); }
      } else if (triggers.length && !reached.has(n.name)) {
        loose++;
        add('warning', 'orphan', n.name, 'Node is not connected to the flow', 'No line leads to this node from the trigger, so it never runs.', 'Connect it, or delete it if you do not need it.');
      }
    }
    if (!loose && !dangling && triggers.length && real.length > 1) passes.push('Every node is connected');

    /* 3. what is typed into the fields */
    let secretCount = 0, fixedMode = 0, gameExpr = 0;
    for (const n of active) {
      const found = { secret: false, placeholder: [], fixed: [], game: [] };
      for (const { label, str, key } of strings(n.parameters || {}, 'settings', [])) {
        const what = secretIn(str, key);
        if (what && !found.secret) {
          found.secret = true; secretCount++;
          add('error', 'secret', n.name, `${what[0].toUpperCase() + what.slice(1)} is typed straight into ${label}`,
            `Anyone who sees or shares this workflow can read it (it starts ${mask(str)}). Exported workflows get posted in forums and committed to GitHub by accident all the time.`,
            'Create an n8n Credential for it (Authentication > Header Auth, or the app\'s own login) and pick that in the node instead. Then make a new key, because this one has been exposed.', { autofix: 'secret' });
        }
        if (PLACEHOLDER_RE.test(str)) found.placeholder.push(`${label}: "${clip(str)}"`);
        if (str.includes('{{') && !str.startsWith('=')) found.fixed.push(label);
        if (str.startsWith('=') && gameShortcuts(str).length) found.game.push([label, gameShortcuts(str)[0]]);
      }
      if (found.placeholder.length) add('todo', 'placeholder', n.name, 'Fill in your own details',
        `Still has a placeholder in ${found.placeholder.join('; ')}.`, 'Replace each PASTE_… value with your real one.');
      if (found.fixed.length) {
        fixedMode++;
        add('warning', 'fixed-mode', n.name, '{{ }} in a Fixed field',
          `${found.fixed.join(', ')} contains {{ }} but is set to Fixed, so n8n sends the braces as plain text instead of filling them in.`,
          'Hover the field and switch it from Fixed to Expression.', { lesson: 'l7-expressions', autofix: 'fixed-mode' });
      }
      if (found.game.length) {
        gameExpr++;
        const [label, ex] = found.game[0];
        const field = /\{\{\s*(\w+)/.exec(ex)[1];
        add('error', 'game-expr', n.name, `Uses the game shortcut ${ex}`,
          `${label} uses ${ex}, which only works in Nody Quest. Real n8n does not understand it and stops with an error.`,
          `Write {{ $json.${field} }} instead.`, { lesson: 'l7-expressions', autofix: 'game-expr' });
      }
    }
    if (!secretCount) passes.push('No secrets typed into nodes. Safe to share');
    if (!fixedMode && !gameExpr && real.some((n) => strings(n.parameters || {}, '', []).some((s) => s.str.includes('{{')))) passes.push('Expressions are written the real n8n way');

    /* 4. accounts */
    let noAccount = 0;
    for (const n of active) {
      const t = short(n.type);
      const prm = n.parameters || {};
      const httpAuth = t === 'httpRequest' && prm.authentication && prm.authentication !== 'none';
      if ((NEEDS_ACCOUNT.has(t) || httpAuth) && !(n.credentials && Object.keys(n.credentials).length)) {
        noAccount++;
        add('todo', 'no-account', n.name, 'Connect an account', `${friendly(n.type)} needs a login before it can run.`,
          'Open the node, then Credential to connect with > Create new credential.');
      }
    }
    if (!noAccount && real.some((n) => n.credentials)) passes.push('Accounts are connected (the passwords stay safe in your n8n)');

    /* 5. flaky web requests */
    const http = active.filter((n) => short(n.type) === 'httpRequest');
    const noRetry = http.filter((n) => !n.retryOnFail);
    for (const n of noRetry) add('warning', 'no-retry', n.name, 'Web request has no retry',
      'Other websites fail for a second now and then. With no retry, one blip fails the whole run.',
      'Open the node, go to Settings, and turn on Retry On Fail (3 tries is a good start).', { autofix: 'retry' });
    if (http.length && !noRetry.length) passes.push('Web requests retry when they fail');

    /* 6. error alerts */
    const hasErrWf = !!(wf.settings && wf.settings.errorWorkflow);
    const hasErrTrig = all.some((n) => short(n.type) === 'errorTrigger');
    const hasContinue = all.some((n) => /^continue/.test(n.onError || ''));
    if (!hasErrWf && !hasErrTrig && !hasContinue) {
      add('info', 'no-error-handling', null, 'Nobody gets told when this fails',
        'If it breaks at 3am, you find out days later when someone asks where their leads went.',
        'Make a small "Error Workflow" (Error Trigger → Telegram or Gmail), then pick it under Workflow Settings > Error Workflow. One error workflow can watch all your workflows.');
    } else passes.push('Has a way to report errors');

    /* 7. open webhooks */
    const hooks = active.filter((n) => short(n.type) === 'webhook');
    const open = hooks.filter((n) => { const a = (n.parameters || {}).authentication; return !a || a === 'none'; });
    for (const n of open) add('warning', 'open-webhook', n.name, 'Anyone who finds the URL can trigger this',
      'A webhook with no authentication accepts requests from anywhere, including bots and spam.',
      'Set Authentication to Header Auth and keep the secret in a Credential. Send the same header from your website form.');
    if (hooks.length && !open.length) passes.push('Webhooks require authentication');

    /* 8. IF branches that go nowhere */
    for (const n of active.filter((x) => short(x.type) === 'if')) {
      const m = ((conns[n.name] || {}).main) || [];
      const t = (m[0] || []).length, f = (m[1] || []).length;
      if (t && !f) add('info', 'if-false-dropped', n.name, 'The false branch goes nowhere',
        'Items that fail the test are silently dropped. Sometimes that is intended, but often it hides lost data.',
        'Connect the false output to something (a log, a sheet), or add a sticky note saying the drop is on purpose.', { lesson: 'l5-branches' });
      else if (f && !t) add('info', 'if-true-dropped', n.name, 'The true branch goes nowhere', 'Items that pass the test are dropped.', 'Connect the true output, or flip the condition.', { lesson: 'l5-branches' });
    }

    /* 9. leftovers and readability */
    const off = real.filter((n) => n.disabled);
    if (off.length) add('info', 'disabled', null, `${off.length} switched-off node${off.length > 1 ? 's' : ''} left in`,
      `${off.map((n) => `"${n.name}"`).join(', ')} ${off.length > 1 ? 'are' : 'is'} skipped when it runs, which confuses anyone reading it.`, 'Delete it, or right-click and Activate it if it should run.', { autofix: 'disabled' });
    if (wf.pinData && Object.keys(wf.pinData).length) add('warning', 'pinned', null, 'Pinned test data is still in',
      'Pinned data replaces the real data while you test, so test runs can look fine when they are not.', 'Unpin it on each node before relying on the results.', { autofix: 'unpin' });
    const defaults = real.filter((n) => DEFAULT_NAME_RE.test(n.name || ''));
    if (defaults.length >= 3) add('info', 'default-names', null, `${defaults.length} nodes still have their default names`,
      'Names like "HTTP Request1" and "Set2" make a workflow hard to read, for you in three months and for anyone you hand it to.', 'Rename each node to say what it does, like "Fetch leads" or "Mark as hot".');
    else if (real.length >= 4) passes.push('Nodes have readable names');
    if (real.length >= 6 && !all.some(isNote)) add('info', 'no-notes', null, 'No sticky note explaining it',
      'Bigger workflows need a short note: what it does, what it needs, who owns it.', 'Add a Sticky Note with 2 or 3 lines.');
    if (typeof wf.name === 'string' && /^My workflow\s*\d*$/i.test(wf.name.trim())) add('info', 'default-title', null, 'It still has the default title',
      'You will not find it later in a list of "My workflow 7".', 'Give it a clear name.');

    /* score */
    let score = Math.max(0, 100 - findings.reduce((s, f) => s + WEIGHT[f.severity], 0));
    if (secretCount) score = Math.min(score, SECRET_CAP);
    const grade = score >= 90 ? 'Healthy' : score >= 70 ? 'Needs polish' : score >= 40 ? 'Risky' : 'Needs surgery';
    const order = { error: 0, warning: 1, todo: 2, info: 3 };
    findings.sort((a, b) => order[a.severity] - order[b.severity]);
    const count = (s) => findings.filter((f) => f.severity === s).length;
    return {
      ok: true, score, grade, findings, passes,
      build: match ? match.W.id : null,
      fixable: findings.filter((f) => f.autofix).length,
      counts: { error: count('error'), warning: count('warning'), info: count('info'), todo: count('todo') },
      stats: { nodes: real.length, triggers: triggers.length },
      readyToSwitchOn: !count('error') && !count('todo') && wf.active === false,
    };
  };

  /* ---------- Fix it for me: only the repairs that cannot change what the workflow means ---------- */
  NQ.doctorFix = function doctorFix(input) {
    const p = parse(input);
    if (p.error) return { ok: false, error: p.error };
    const wf = JSON.parse(JSON.stringify(p.wf));
    const changes = [];
    const note = (msg) => changes.push(msg);

    // switched-off nodes go, with their lines
    const off = wf.nodes.filter((n) => n && n.disabled && !isNote(n));
    if (off.length) {
      const gone = new Set(off.map((n) => n.name));
      wf.nodes = wf.nodes.filter((n) => !gone.has(n.name));
      for (const name of gone) delete (wf.connections || {})[name];
      note(`Removed ${off.length} switched-off node${off.length > 1 ? 's' : ''}: ${[...gone].map((x) => `"${x}"`).join(', ')}.`);
    }
    // lines to nodes that do not exist
    const names = new Set(wf.nodes.map((n) => n && n.name));
    let cut = 0;
    for (const [from, kinds] of Object.entries(wf.connections || {})) {
      if (!names.has(from)) { delete wf.connections[from]; cut++; continue; }
      for (const outs of Object.values(kinds || {})) {
        (outs || []).forEach((arr, i) => { if (!Array.isArray(arr)) return; const keep = arr.filter((t) => t && names.has(t.node)); cut += arr.length - keep.length; outs[i] = keep; });
      }
    }
    if (cut) note(`Removed ${cut} line${cut > 1 ? 's' : ''} that pointed to missing nodes.`);

    for (const n of wf.nodes) {
      if (!n || !n.type || isNote(n)) continue;
      const did = new Set();
      n.parameters = mapStrings(n.parameters || {}, (str, key) => {
        let s = str;
        if (secretIn(s, key)) { did.add('secret'); return SECRET_STAND_IN; }
        if (s.includes('{{') && !s.startsWith('=')) { s = '=' + s; did.add('fixed'); }
        if (s.startsWith('=') && gameShortcuts(s).length) {
          s = s.replace(GAME_EXPR_RE, (m, f) => (NOT_FIELDS.has(f) ? m : `{{ $json.${f} }}`)); did.add('game');
        }
        return s;
      }, 'settings');
      if (did.has('secret')) note(`"${n.name}": took out a key that was typed in and left ${SECRET_STAND_IN}. Put the key in an n8n Credential.`);
      if (did.has('fixed')) note(`"${n.name}": switched fields with {{ }} from Fixed to Expression.`);
      if (did.has('game')) note(`"${n.name}": rewrote game shortcuts like {{name}} as {{ $json.name }}.`);
      if (short(n.type) === 'httpRequest' && !n.disabled && !n.retryOnFail) {
        n.retryOnFail = true; n.maxTries = n.maxTries || 3; n.waitBetweenTries = n.waitBetweenTries || 1000;
        note(`"${n.name}": turned on Retry On Fail (3 tries, 1 second apart).`);
      }
    }
    if (wf.pinData && Object.keys(wf.pinData).length) { delete wf.pinData; note('Unpinned the test data.'); }
    return { ok: true, wf, changes };
  };

  /* A deliberately messy workflow to try the Doctor on. The keys below are made up. */
  NQ.DOCTOR_SAMPLE = {
    name: 'My workflow 3',
    nodes: [
      { id: '1', name: 'Webhook', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], parameters: { httpMethod: 'POST', path: 'orders' } },
      { id: '2', name: 'HTTP Request', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [220, 0],
        parameters: { url: 'https://api.example.com/orders', sendHeaders: true,
          headerParameters: { parameters: [{ name: 'Authorization', value: 'Bearer sk-demo1234567890abcdefghijklmnop' }] } } },
      { id: '3', name: 'IF', type: 'n8n-nodes-base.if', typeVersion: 2, position: [440, 0], parameters: {} },
      { id: '4', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3.4, position: [660, 0], parameters: { text: 'New order from {{ $json.name }}' } },
      { id: '5', name: 'Slack', type: 'n8n-nodes-base.slack', typeVersion: 2.2, position: [880, 0], parameters: { channel: 'PASTE_CHANNEL_HERE', text: '={{city}} order' } },
      { id: '6', name: 'Code', type: 'n8n-nodes-base.code', typeVersion: 2, position: [440, 200], parameters: { jsCode: 'return items;' } },
    ],
    connections: {
      Webhook: { main: [[{ node: 'HTTP Request', type: 'main', index: 0 }]] },
      'HTTP Request': { main: [[{ node: 'IF', type: 'main', index: 0 }]] },
      IF: { main: [[{ node: 'Set', type: 'main', index: 0 }], []] },
      Set: { main: [[{ node: 'Slack', type: 'main', index: 0 }]] },
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NQ;
})();
