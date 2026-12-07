/* "Check my n8n workflow": reads a workflow copied or exported from real n8n and says, in plain
   words, what is ready and what still needs fixing. Runs entirely in the browser: nothing is uploaded. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const NAMES = {
    scheduleTrigger: 'Schedule Trigger', webhook: 'Webhook', manualTrigger: 'Manual Trigger', formTrigger: 'Form Trigger',
    chatTrigger: 'Chat Trigger', whatsAppTrigger: 'WhatsApp Trigger', httpRequest: 'HTTP Request', googleSheets: 'Google Sheets',
    gmail: 'Gmail', slack: 'Slack', whatsApp: 'WhatsApp', if: 'IF', switch: 'Switch', merge: 'Merge', set: 'Edit Fields (Set)',
    code: 'Code', filter: 'Filter', agent: 'AI Agent', lmChatGoogleGemini: 'Google Gemini Chat Model', lmChatOpenAi: 'OpenAI Chat Model',
    memoryBufferWindow: 'Simple Memory', respondToWebhook: 'Respond to Webhook', googleCalendar: 'Google Calendar', stickyNote: 'Sticky Note',
  };
  const short = (type) => String(type || '').replace(/^.*\./, '');
  const friendly = (type) => NAMES[short(type)] || short(type).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
  const NEEDS_ACCOUNT = new Set(['googleSheets', 'gmail', 'slack', 'whatsApp', 'whatsAppTrigger', 'googleCalendar', 'telegram', 'telegramTrigger',
    'airtable', 'notion', 'hubspot', 'googleDrive', 'discord', 'lmChatGoogleGemini', 'lmChatOpenAi', 'lmChatAnthropic', 'microsoftOutlook']);
  const SECRET = [
    [/AIza[0-9A-Za-z_-]{30,}/, 'a Google API key'], [/\bsk-[A-Za-z0-9_-]{20,}/, 'an OpenAI-style secret key'],
    [/\bEAA[A-Za-z0-9]{40,}/, 'a Meta (WhatsApp/Facebook) access token'], [/\bxox[abposr]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
    [/\bghp_[A-Za-z0-9]{30,}/, 'a GitHub token'], [/Bearer\s+[A-Za-z0-9._-]{20,}/, 'a Bearer token'], [/\bnqk_live_\w+/, 'the Node Quest practice key'],
  ];
  const isTrigger = (n) => /trigger$/i.test(short(n.type)) || short(n.type) === 'webhook';

  // every string inside a node's parameters, with a readable path like "Prompt" or "url"
  function strings(obj, path, out) {
    if (typeof obj === 'string') out.push([path, obj]);
    else if (Array.isArray(obj)) obj.forEach((v, i) => strings(v, path, out));
    else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) strings(v, k === 'value' || k === 'values' || k === 'parameters' || k === 'assignments' ? path : k, out);
    return out;
  }

  function typeCounts(nodes) {
    const m = new Map();
    for (const n of nodes) if (short(n.type) !== 'stickyNote') m.set(short(n.type), (m.get(short(n.type)) || 0) + 1);
    return m;
  }
  function similarity(a, b) {
    const keys = new Set([...a.keys(), ...b.keys()]);
    let inter = 0, union = 0;
    for (const k of keys) { inter += Math.min(a.get(k) || 0, b.get(k) || 0); union += Math.max(a.get(k) || 0, b.get(k) || 0); }
    return union ? inter / union : 0;
  }

  NQ.checkN8n = function checkN8n(text, buildId) {
    const F = [];
    const add = (level, msg) => F.push({ level, text: msg });
    const raw = String(text || '').trim();
    if (!raw) return { verdict: 'empty', findings: [{ level: 'bad', text: 'Paste a workflow first. In n8n: click the canvas, press Ctrl+A (⌘+A on Mac), then Ctrl+C (⌘+C), and paste it here.' }] };
    let wf;
    try { wf = JSON.parse(raw); } catch (e) {
      return { verdict: 'bad', findings: [{ level: 'bad', text: `That is not valid workflow JSON (${e.message}). Copy it again: select all nodes in n8n and copy, or open the downloaded .json file and copy everything, from the first { to the last }.` }] };
    }
    if (wf && wf.workflow && wf.workflow.nodes) wf = wf.workflow;
    if (!wf || !Array.isArray(wf.nodes)) return { verdict: 'bad', findings: [{ level: 'bad', text: 'This JSON has no "nodes" list, so it is not an n8n workflow. Copy the nodes from the n8n canvas, or use the downloaded workflow file.' }] };
    const nodes = wf.nodes.filter((n) => n && n.type && short(n.type) !== 'stickyNote');
    if (!nodes.length) return { verdict: 'bad', findings: [{ level: 'bad', text: 'There are no nodes in this workflow yet.' }] };
    const byName = new Map(nodes.map((n) => [n.name, n]));
    const conns = wf.connections || {};

    // which build is it?
    const builds = (NQ.WORKSHOPS || []).map((W) => ({ W, wf: W.workflow() }));
    let match = buildId ? builds.find((b) => b.W.id === buildId) : builds.find((b) => wf.name && b.wf.name === wf.name);
    if (!match) {
      let best = 0;
      for (const b of builds) { const s = similarity(typeCounts(nodes), typeCounts(b.wf.nodes)); if (s > best) { best = s; match = s >= 0.6 ? b : match; } }
    }
    add('info', `Found ${nodes.length} node${nodes.length === 1 ? '' : 's'}: ${nodes.map((n) => `${n.name} (${friendly(n.type)})`).join(', ')}.`);
    if (match) {
      const have = typeCounts(nodes);
      const missing = [...typeCounts(match.wf.nodes)].filter(([t, c]) => (have.get(t) || 0) < c).map(([t]) => friendly(t));
      if (missing.length) add('bad', `Compared with the ${match.W.title} build, this is missing: ${missing.join(', ')}.`);
      else add('good', `It has every node the ${match.W.title} build needs.`);
    }

    // trigger
    const triggers = nodes.filter(isTrigger);
    if (!triggers.length) add('bad', 'There is no trigger, so nothing will ever start this workflow. Add one first, like Schedule Trigger, Webhook or Form Trigger.');
    else if (triggers.every((n) => short(n.type) === 'manualTrigger')) add('warn', 'It only has a Manual Trigger, so it runs only when you click the button. To run on its own, use a Schedule, Webhook or app trigger instead.');
    else add('good', `It starts with ${triggers.map((n) => `"${n.name}"`).join(' and ')}.`);

    // connections
    const gets = new Set(), sends = new Set();
    for (const [from, kinds] of Object.entries(conns)) {
      if (!byName.has(from)) { add('bad', `A connection starts from "${from}", but there is no node with that name. Was it renamed or deleted? Re-draw that line.`); continue; }
      for (const [kind, outs] of Object.entries(kinds || {})) {
        for (const list of outs || []) for (const c of list || []) {
          if (!c || !c.node) continue;
          if (!byName.has(c.node)) { add('bad', `"${from}" is connected to "${c.node}", which does not exist. Re-draw that line.`); continue; }
          sends.add(from); gets.add(c.node);
          if (/^ai_/.test(kind)) { /* a sub-node plugged into an agent */ }
        }
      }
    }
    const subNode = (n) => /^(lmChat|memory|tool|embeddings|vectorStore|outputParser)/.test(short(n.type));
    let loose = 0;
    for (const n of nodes) {
      if (isTrigger(n)) { if (!sends.has(n.name) && nodes.length > 1) { add('warn', `The trigger "${n.name}" is not connected to anything.`); loose++; } continue; }
      if (subNode(n)) { if (!sends.has(n.name)) { add('warn', `"${n.name}" (${friendly(n.type)}) is not plugged into an AI Agent. Drag its dot onto the agent's matching slot.`); loose++; } continue; }
      if (!gets.has(n.name)) { add('warn', `"${n.name}" has nothing connected before it, so it will never run. Connect a line into it.`); loose++; }
    }
    if (!loose && nodes.length > 1) add('good', 'Every node is connected.');

    // disabled nodes
    for (const n of nodes) if (n.disabled) add('warn', `"${n.name}" is switched off (deactivated), so it is skipped. Right-click it and choose Activate if it should run.`);

    // placeholders, secrets, expressions
    let placeholders = 0, secrets = 0, gameExpr = 0, notExpr = 0;
    for (const n of nodes) {
      for (const [path, str] of strings(n.parameters || {}, 'settings', [])) {
        if (/PASTE[_ A-Z]/.test(str)) { placeholders++; add('bad', `"${n.name}" still has a placeholder in ${path}: "${str.slice(0, 60)}${str.length > 60 ? '…' : ''}". Replace it with your real value.`); }
        for (const [re, what] of SECRET) if (re.test(str)) { secrets++; add('bad', `"${n.name}" has ${what} typed straight into ${path}. Move it into a credential (Authentication > Header Auth or the app's own login), and delete it from the field before sharing.`); break; }
        if (str.includes('{{')) {
          if (!str.startsWith('=')) { notExpr++; if (notExpr <= 3) add('warn', `In "${n.name}", ${path} contains {{ }} but is in Fixed mode, so n8n will send the braces as plain text. Switch that field to Expression.`); }
          const bare = str.match(/\{\{\s*([A-Za-z_][\w]*)\s*\}\}/g);
          if (bare && str.startsWith('=')) { gameExpr++; add('bad', `In "${n.name}", ${path} uses the game shortcut ${bare[0]}. In real n8n write {{ $json.${/\{\{\s*([A-Za-z_]\w*)/.exec(bare[0])[1]} }}.`); }
        }
      }
    }
    if (!placeholders) add('good', 'No PASTE_ placeholders left.');
    if (!secrets) add('good', 'No passwords or API keys typed into fields. Safe to share.');

    // accounts
    let noAccount = 0;
    for (const n of nodes) {
      const t = short(n.type);
      const p = n.parameters || {};
      const httpAuth = t === 'httpRequest' && p.authentication && p.authentication !== 'none';
      if ((NEEDS_ACCOUNT.has(t) || httpAuth) && !(n.credentials && Object.keys(n.credentials).length)) {
        noAccount++;
        add('warn', `"${n.name}" needs an account connected. Open it and choose Credential to connect with > Create new credential.`);
      }
    }
    if (!noAccount && nodes.some((n) => n.credentials)) add('good', 'Accounts are connected where needed (the passwords themselves stay safe in your n8n).');

    // extras
    if (wf.pinData && Object.keys(wf.pinData).length) add('warn', 'Some nodes have pinned test data. Pinned data replaces real data when you test, so unpin it before relying on the results.');
    if (wf.active === false && !F.some((f) => f.level === 'bad')) add('info', 'Last step: switch it on with the Active toggle (newer n8n: Publish), so it runs by itself.');

    const bad = F.filter((f) => f.level === 'bad').length, warn = F.filter((f) => f.level === 'warn').length;
    return {
      verdict: bad ? 'bad' : warn ? 'warn' : 'good',
      build: match ? match.W.id : null,
      counts: { bad, warn, good: F.filter((f) => f.level === 'good').length },
      findings: F,
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NQ.checkN8n;
})();
