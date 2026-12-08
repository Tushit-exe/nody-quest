/* Picture guide: how to import a Node Quest workflow into n8n, and how to export or share one.
   The pictures are simplified drawings of the n8n editor (inline SVG, no image files). */
(function () {
  'use strict';
  const NQ = (window.NQ = window.NQ || {});

  /* ---------- tiny drawing kit (all text here is our own, so innerHTML is safe) ---------- */
  const W = 560, HH = 300;
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fill}" ${extra}/>`;
  const text = (x, y, t, size = 12, fill = '#e8ebf2', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-family="system-ui, sans-serif" ${extra}>${esc(t)}</text>`;
  const btn = (x, y, w, label, primary) => rect(x, y, w, 26, primary ? '#ff6d5a' : '#2d3345') + text(x + w / 2, y + 17, label, 12, '#fff', 'text-anchor="middle" font-weight="600"');
  const ring = (x, y, w, h, n) => `<rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" rx="10" fill="none" stroke="#ffd27a" stroke-width="3" stroke-dasharray="6 4"/>` +
    `<circle cx="${x + w + 8}" cy="${y - 6}" r="12" fill="#ffd27a"/>` + text(x + w + 8, y - 2, String(n), 13, '#1a1d26', 'text-anchor="middle" font-weight="800"');
  const arrow = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffd27a" stroke-width="2.5" marker-end="url(#arr)"/>`;
  const nodeBox = (x, y, label, opts = {}) => rect(x, y, 108, 46, '#262b3a', `stroke="${opts.warn ? '#ffb347' : opts.ok ? '#3ddc97' : '#3a4157'}" stroke-width="1.5"`) +
    text(x + 54, y + 27, label, 11, '#e8ebf2', 'text-anchor="middle"') +
    (opts.warn ? text(x + 96, y + 15, '⚠', 12, '#ffb347') : '') +
    (opts.ok ? text(x + 96, y + 15, '✓', 12, '#3ddc97') : '') +
    (opts.items ? text(x + 54, y + 62, opts.items, 10, '#8b93a7', 'text-anchor="middle"') : '');
  const wire = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} C ${x1 + 25} ${y1}, ${x2 - 25} ${y2}, ${x2} ${y2}" stroke="#8b93a7" stroke-width="2" fill="none"/>`;
  function editor(inner, opts = {}) {
    return `<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="${esc(opts.label || 'n8n editor drawing')}">
      <defs><marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#ffd27a"/></marker>
      <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#2d3345"/></pattern></defs>
      ${rect(0, 0, W, HH, '#171a22')}
      ${rect(0, 0, 44, HH, '#1d2130')}${[60, 96, 132, 168].map((y) => `<circle cx="22" cy="${y}" r="8" fill="#2d3345"/>`).join('')}
      <circle cx="22" cy="22" r="10" fill="#ff6d5a"/>
      ${rect(44, 0, W - 44, 40, '#1d2130')}
      ${text(60, 25, opts.title || 'My workflow', 13, '#e8ebf2', 'font-weight="600"')}
      ${opts.overview ? '' : `${text(W - 172, 25, opts.active ? 'Active' : 'Inactive', 11, opts.active ? '#3ddc97' : '#8b93a7')}
      ${rect(W - 122, 14, 30, 14, opts.active ? '#3ddc97' : '#3a4157')}<circle cx="${opts.active ? W - 100 : W - 114}" cy="21" r="6" fill="#fff"/>
      ${rect(W - 82, 9, 34, 22, '#2d3345')}${text(W - 65, 25, 'Save', 10, '#e8ebf2', 'text-anchor="middle"')}
      ${rect(W - 42, 9, 30, 22, '#2d3345')}${text(W - 27, 25, '⋯', 15, '#e8ebf2', 'text-anchor="middle"')}`}
      <rect x="44" y="40" width="${W - 44}" height="${HH - 40}" fill="url(#dots)"/>
      ${inner}</svg>`;
  }
  const menu = (items, hi) => rect(W - 190, 36, 178, 22 * items.length + 10, '#262b3a', 'stroke="#3a4157"') +
    items.map((it, i) => (i === hi ? rect(W - 186, 41 + i * 22, 170, 20, '#3a2a27') : '') + text(W - 176, 55 + i * 22, it, 11, i === hi ? '#ffd27a' : '#e8ebf2')).join('');
  const keys = (x, y, list) => list.map((k, i) => rect(x + i * 58, y, 50, 34, '#e8ebf2') + text(x + i * 58 + 25, y + 22, k, 13, '#1a1d26', 'text-anchor="middle" font-weight="700"')).join('');
  const flow3 = (y, o = {}) => nodeBox(110, y, 'Schedule', o) + wire(218, y + 23, 250, y + 23) + nodeBox(250, y, 'HTTP Request', o) + wire(358, y + 23, 390, y + 23) + nodeBox(390, y, 'Google Sheets', o.last || o);

  /* ---------- the pictures ---------- */
  const IMPORT = [
    {
      title: 'Get the workflow file',
      text: 'In a Node Quest Workshop build, click **⬇ Download n8n workflow (.json)**. Or click **Copy JSON** to copy the whole workflow as text, which is the fastest way in.',
      svg: () => `<svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="Node Quest download buttons">${rect(0, 0, W, HH, '#171a22')}
        ${rect(30, 24, 500, 252, '#1a1d26', 'stroke="#2d3345"')}${text(54, 60, '🔎 Lead Finder', 18, '#e8ebf2', 'font-weight="700"')}
        ${text(54, 86, 'Finds local businesses with no website…', 12, '#8b93a7')}
        ${btn(54, 120, 250, '⬇ Download n8n workflow (.json)', true)}${btn(316, 120, 110, 'Copy JSON')}
        ${ring(54, 120, 250, 26, 1)}${ring(316, 120, 110, 26, 1)}
        ${text(54, 190, 'Real setup checklist', 12, '#8b93a7', 'font-weight="700"')}
        ${[0, 1, 2].map((i) => rect(54, 202 + i * 22, 14, 14, '#2d3345') + rect(76, 205 + i * 22, 260 - i * 50, 8, '#2d3345')).join('')}</svg>`,
    },
    {
      title: 'Open n8n and start a new workflow',
      text: 'Open your n8n (n8n Cloud, or self-hosted on your computer). On the **Overview** page, click **Create workflow**. You get an empty canvas.',
      svg: () => editor(`${rect(44, 40, W - 44, HH - 40, '#171a22')}${text(64, 74, 'Overview', 16, '#e8ebf2', 'font-weight="700"')}
        ${btn(W - 150, 56, 130, 'Create workflow', true)}${ring(W - 150, 56, 130, 26, 2)}
        ${[0, 1, 2].map((i) => rect(64, 104 + i * 44, W - 128, 34, '#1d2130') + rect(78, 117 + i * 44, 160, 8, '#3a4157')).join('')}`, { title: 'n8n', label: 'n8n overview page', overview: true }),
    },
    {
      title: 'Paste it onto the canvas',
      text: 'Click the empty canvas, then press **Ctrl + V** (Windows) or **⌘ + V** (Mac). The nodes appear, already wired. If you downloaded the file instead, use the next picture.',
      svg: () => editor(`${keys(70, 70, ['Ctrl', 'V'])}${text(190, 92, 'or', 12, '#8b93a7')}${keys(214, 70, ['⌘', 'V'])}
        ${ring(70, 70, 108, 34, 3)}${arrow(140, 120, 160, 150)}${flow3(160)}`, { label: 'Pasting a workflow with Ctrl V' }),
    },
    {
      title: 'Or import the downloaded file',
      text: 'Click the **⋯** menu at the top right, then **Import from File…**, and pick the .json file you downloaded.',
      svg: () => editor(`${menu(['Download', 'Duplicate', 'Import from URL…', 'Import from File…', 'Settings'], 3)}${ring(W - 186, 107, 170, 20, 4)}
        ${text(110, 86, 'Click ⋯ (top right), then Import from File…', 13, '#ffd27a')}${arrow(330, 72, W - 50, 24)}`, { label: 'n8n menu with Import from File' }),
    },
    {
      title: 'Connect your accounts (credentials)',
      text: 'Nodes that need a login show a **⚠** warning. Double-click one, open **Credential to connect with**, choose **Create new credential**, and sign in or paste the API key. Do this once per account.',
      svg: () => editor(`${nodeBox(70, 80, 'Schedule', { ok: true })}${wire(178, 103, 206, 103)}${nodeBox(206, 80, 'Google Sheets', { warn: true })}
        ${rect(340, 52, 206, 236, '#1d2130', 'stroke="#3a4157"')}${text(354, 76, 'Google Sheets', 13, '#e8ebf2', 'font-weight="700"')}
        ${text(354, 104, 'Credential to connect with', 11, '#8b93a7')}${rect(354, 112, 178, 26, '#262b3a', 'stroke="#ffb347"')}${text(364, 129, 'Select credential…', 11, '#e8ebf2')}
        ${rect(354, 142, 178, 24, '#262b3a')}${text(364, 158, '+ Create new credential', 11, '#ffd27a')}${ring(354, 142, 178, 24, 5)}
        ${text(354, 194, 'Operation', 11, '#8b93a7')}${rect(354, 202, 178, 24, '#262b3a')}${text(364, 218, 'Append Row', 11, '#e8ebf2')}`, { label: 'Creating a credential in a node' }),
    },
    {
      title: 'Fill in the placeholders',
      text: 'Node Quest workflows mark everything you must change with **PASTE_…**: your sheet URL, phone number ID, email address. Open each node and replace them with your real values.',
      svg: () => editor(`${rect(70, 70, 420, 70, '#1d2130', 'stroke="#3a4157"')}${text(86, 94, 'Document (By URL)', 11, '#8b93a7')}
        ${rect(86, 102, 388, 26, '#262b3a', 'stroke="#ff6b6b"')}${text(96, 119, 'PASTE_YOUR_GOOGLE_SHEET_URL_HERE', 11, '#ff9a8c')}${ring(86, 102, 388, 26, 6)}
        ${arrow(280, 150, 280, 180)}${rect(86, 190, 388, 26, '#262b3a', 'stroke="#3ddc97"')}${text(96, 207, 'https://docs.google.com/spreadsheets/d/1AbC…', 11, '#3ddc97')}`, { label: 'Replacing a placeholder' }),
    },
    {
      title: 'Test it once',
      text: 'Click **Execute workflow** at the bottom. Each node gets a green **✓** and a count of items. Click any node to see the data that went in and out, just like the inspector in Node Quest.',
      svg: () => editor(`${flow3(90, { ok: true, items: '1 item', last: { ok: true, items: '3 items' } })}
        ${btn(W / 2 - 50, HH - 50, 140, '▶ Execute workflow', true)}${ring(W / 2 - 50, HH - 50, 140, 26, 7)}`, { label: 'Executing the workflow' }),
    },
    {
      title: 'Switch it on',
      text: 'When the test works, flip the switch at the top to **Active**. Newer n8n versions call this **Publish**. Now it runs by itself: on its schedule, or whenever its trigger fires.',
      svg: () => editor(`${flow3(120, { ok: true })}${ring(W - 172, 12, 80, 18, 8)}`, { active: true, label: 'Activating the workflow' }),
    },
  ];

  const EXPORT = [
    {
      title: 'Download the whole workflow',
      text: 'Open the workflow, click **⋯** at the top right, then **Download**. You get a .json file you can keep as a backup, send to a client, or import on another n8n.',
      svg: () => editor(`${flow3(170, { ok: true })}${menu(['Download', 'Duplicate', 'Import from URL…', 'Import from File…', 'Settings'], 0)}${ring(W - 186, 41, 170, 20, 1)}`, { label: 'Download from the menu' }),
    },
    {
      title: 'Copy just some nodes',
      text: 'Select nodes (drag a box around them, or **Ctrl + A** for all), then **Ctrl + C**. That copies them as JSON text. Paste them into another workflow with **Ctrl + V**, or into a message to share.',
      svg: () => editor(`<rect x="96" y="92" width="290" height="80" rx="10" fill="rgba(255,109,90,.08)" stroke="#ff6d5a" stroke-dasharray="5 4"/>
        ${nodeBox(110, 110, 'Schedule')}${wire(218, 133, 250, 133)}${nodeBox(250, 110, 'HTTP Request')}
        ${keys(110, 210, ['Ctrl', 'C'])}${text(230, 232, 'or', 12, '#8b93a7')}${keys(254, 210, ['⌘', 'C'])}${ring(96, 92, 290, 80, 2)}`, { label: 'Copying selected nodes' }),
    },
    {
      title: 'What is NOT in the file',
      text: 'Your passwords and API keys stay in your n8n. The file only says which credential a node uses. Whoever imports it connects their own accounts. Still, check node fields for anything private, like a key typed straight into a field, before sharing.',
      svg: () => editor(`${rect(80, 70, 190, 150, '#1d2130', 'stroke="#3a4157"')}${text(96, 96, 'workflow.json', 13, '#e8ebf2', 'font-weight="700"')}
        ${['nodes ✓', 'connections ✓', 'settings ✓', 'credential name ✓'].map((t, i) => text(96, 124 + i * 22, t, 12, '#3ddc97')).join('')}
        ${rect(300, 70, 210, 150, '#2a1a1d', 'stroke="#ff6b6b"')}${text(316, 96, 'Stays in your n8n 🔒', 13, '#e8ebf2', 'font-weight="700"')}
        ${['passwords ✗', 'API keys ✗', 'access tokens ✗'].map((t, i) => text(316, 124 + i * 22, t, 12, '#ff9a8c')).join('')}${ring(300, 70, 210, 150, 3)}`, { label: 'What an export contains' }),
    },
  ];

  /* ---------- the dialog ---------- */
  let dlg = null;
  const rich = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  function card(step, i, tab) {
    const c = document.createElement('article');
    c.className = 'guide-card';
    c.innerHTML = `<div class="guide-pic">${step.svg()}</div>
      <div class="guide-text"><span class="guide-no">${tab === 'export' ? 'Export' : 'Step'} ${i + 1}</span><h4>${esc(step.title)}</h4><p>${rich(step.text)}</p></div>`;
    const ask = document.createElement('button');
    ask.type = 'button';
    ask.className = 'ghost guide-ask';
    ask.textContent = '❓ Ask Master about this step';
    ask.addEventListener('click', () => {
      dlg.close();
      if (NQ.askMaster) NQ.askMaster(`In n8n, I'm on "${step.title}" (${tab === 'export' ? 'exporting' : 'importing'} a workflow). Can you explain this step and what to do if my screen looks different?`);
    });
    c.querySelector('.guide-text').append(ask);
    return c;
  }
  /* ---------- what to do after the game ---------- */
  const NEXT = [
    ['1. Get your own n8n', 'Easiest: an **n8n Cloud** free trial at n8n.io (nothing to install). Free forever: run it on your computer with `npx n8n` (needs Node.js) or Docker, then open http://localhost:5678. For clients, host it on a small cloud server or use n8n Cloud.'],
    ['2. Rebuild one Workshop build for real', 'Pick the one closest to a business you know. Import it with the picture guide, connect the accounts, and run it with real data. Then paste it into the **✅ Check my workflow** tab here.'],
    ['3. Build one from scratch', 'Take a Node Quest lesson you liked and build it in n8n without importing anything. Remember the real expression form: `{{ $json.name }}`. Getting stuck here is where the real learning happens.'],
    ['4. Steal like a pro', 'Browse the free template library at **n8n.io/workflows**. Import a template, run it, and read every node to see how it works.'],
    ['5. Learn to debug', 'In n8n, open **Executions** to see every past run, node by node, just like the inspector here. When something fails, read the error, fix one thing, run again.'],
    ['6. Ask for help', 'The **n8n community forum** (community.n8n.io) and the official docs (docs.n8n.io) answer almost everything. Master can help too.'],
    ['7. Your first client', 'Offer one Workshop build to one local business, free or cheap, in exchange for a testimonial. Do it well, then raise your price for the next one.'],
  ];

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  /* ---------- Workflow Doctor tab: check a workflow built in real n8n, and fix the safe things ---------- */
  const tx = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btnEl = (cls, label, onclick) => { const b = tx('button', cls, label); b.type = 'button'; b.addEventListener('click', onclick); return b; };
  const SEV = {
    error: ['🔴', 'Fix first'], warning: ['🟠', 'Should fix'], todo: ['📝', 'Finish setting up'], info: ['🔵', 'Nice to have'],
  };
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function doctorTab(buildId) {
    const wrap = el('div', 'checker doctor');
    wrap.append(el('p', 'muted', 'Built it in real n8n? Copy it (click the canvas, <strong>Ctrl+A</strong> then <strong>Ctrl+C</strong>, or ⌘ on Mac), or open the downloaded .json, and paste it below. The Doctor checks the wiring, keys, expressions, accounts and error handling, gives it a score, and can fix the safe things for you. <strong>It all happens in your browser: nothing is uploaded.</strong>'));
    const pick = el('select', 'checker-pick');
    pick.append(new Option('Which Workshop build is it? (auto-detect, or none)', ''));
    for (const W of NQ.WORKSHOPS || []) pick.append(new Option(`${W.icon} ${W.title}`, W.id));
    pick.value = buildId || '';
    const box = el('textarea', 'checker-box');
    box.rows = 8;
    box.placeholder = '{ "nodes": [ … ], "connections": { … } }';
    box.spellcheck = false;
    const file = tx('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
    file.addEventListener('change', () => {
      const f = file.files && file.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => { box.value = String(r.result); run(); }; r.readAsText(f);
    });
    const load = (wf, id) => { if (id !== undefined) pick.value = id; box.value = JSON.stringify(wf, null, 2); run(); };
    const out = el('div', 'doctor-out');

    function card(f) {
      const c = tx('div', 'doctor-card ' + f.severity);
      const head = tx('div', 'doctor-title', `${SEV[f.severity][0]} ${f.title}`);
      if (f.node) head.append(tx('span', 'muted', ` · ${f.node}`));
      if (f.autofix) head.append(tx('span', 'doctor-tag', '🪄 auto-fix'));
      c.append(head, tx('p', '', f.why));
      const fix = tx('p', ''); fix.append(tx('strong', '', 'Fix: '), f.fix); c.append(fix);
      if (f.lesson && NQ.openLevel) c.append(btnEl('ghost small', 'Practice this in the game →', () => { dlg.close(); NQ.openLevel(f.lesson); }));
      return c;
    }
    function run() {
      const r = NQ.diagnose(box.value, { buildId: pick.value || null });
      out.replaceChildren();
      if (!r.ok) { out.append(tx('p', 'checker-head bad', r.error)); return; }
      if (r.build && !pick.value) pick.value = r.build;
      const cls = r.score >= 90 ? 'good' : r.score >= 70 ? 'warn' : 'bad';
      const score = tx('div', 'doctor-score ' + cls);
      score.append(tx('span', 'doctor-num', String(r.score)), tx('span', '', r.grade));
      const bits = [`${r.stats.nodes} nodes`];
      if (r.counts.error) bits.push(`${r.counts.error} to fix first`);
      if (r.counts.warning) bits.push(`${r.counts.warning} should fix`);
      if (r.counts.todo) bits.push(`${r.counts.todo} setup step${r.counts.todo > 1 ? 's' : ''} left`);
      score.append(tx('span', 'muted', bits.join(' · ')));
      out.append(score);

      const actions = tx('div', 'dl-row');
      if (r.fixable) {
        actions.append(btnEl('run', `🪄 Fix it for me (${r.fixable} fix${r.fixable > 1 ? 'es' : ''})`, () => {
          const fx = NQ.doctorFix(box.value);
          if (!fx.ok) return;
          const name = ((fx.wf.name || 'workflow').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'workflow') + '-fixed.json';
          const json = JSON.stringify(fx.wf, null, 2);
          load(fx.wf);
          const done = tx('div', 'doctor-fixed');
          done.append(tx('h3', '', '🪄 Fixed. Here is what changed:'));
          const ul = tx('ul', 'checker-list'); fx.changes.forEach((c) => ul.append(tx('li', 'good', '✅ ' + c))); done.append(ul);
          done.append(tx('p', 'muted', 'Download it and import it into n8n (⋯ menu > Import from File), or copy it and paste it onto an empty canvas. The score above is for the fixed version.'));
          const row = tx('div', 'dl-row');
          row.append(btnEl('run', '⬇ Download fixed .json', () => download(name, json)),
            btnEl('ghost', '📋 Copy fixed JSON', (e) => { navigator.clipboard.writeText(json).then(() => { e.target.textContent = '✅ Copied'; }, () => {}); }));
          done.append(row);
          out.prepend(done);
        }));
      }
      const asks = r.findings.filter((f) => f.severity === 'error' || f.severity === 'warning');
      if (asks.length && NQ.askMaster) {
        actions.append(btnEl('ghost', '❓ Ask Master how to fix these', () => {
          dlg.close();
          NQ.askMaster(`The Workflow Doctor checked my n8n workflow and found:\n${asks.slice(0, 6).map((f) => `- ${f.title}${f.node ? ` (${f.node})` : ''}: ${f.why}`).join('\n')}\nHow do I fix them in n8n, step by step?`);
        }));
      }
      if (actions.childNodes.length) out.append(actions);

      if (!r.findings.length) out.append(tx('p', 'checker-head good', '🎉 Clean bill of health. Nothing to fix.'));
      const groups = [['error', 'warning'], ['todo'], ['info']];
      const titles = ['Problems', '📝 Before you switch it on', 'Nice to have'];
      groups.forEach((sevs, i) => {
        const list = r.findings.filter((f) => sevs.includes(f.severity));
        if (!list.length) return;
        out.append(tx('h3', '', titles[i]), ...list.map(card));
      });
      if (r.readyToSwitchOn) out.append(tx('p', 'checker-head good', 'Last step: test it once with Execute workflow, then switch it on with the Active toggle (newer n8n: Publish).'));
      if (r.passes.length) {
        out.append(tx('h3', '', "What's good"));
        const ul = tx('ul', 'checker-list'); r.passes.forEach((p) => ul.append(tx('li', 'good', '✅ ' + p))); out.append(ul);
      }
      out.append(tx('p', 'muted small', 'A quick automated review of the JSON, not a guarantee: it cannot run the workflow or spot logic mistakes. Secrets are masked and nothing leaves your browser.'));
    }

    const row = el('div', 'checker-row');
    row.append(pick,
      btnEl('ghost', '📂 Open .json file', () => file.click()),
      btnEl('ghost', 'Try a Workshop build', () => { const W = (NQ.WORKSHOPS || []).find((w) => w.id === pick.value) || (NQ.WORKSHOPS || [])[0]; if (W) load(W.workflow(), W.id); }),
      btnEl('ghost', 'Try a messy one', () => load(NQ.DOCTOR_SAMPLE, '')), file);
    const go = btnEl('run', '🩺 Check it', run);
    const goRow = el('div', 'dl-row'); goRow.append(go);
    wrap.append(row, box, goRow, out);
    return wrap;
  }

  function nextTab() {
    const wrap = el('div', 'next-steps');
    wrap.append(el('p', 'muted', 'Finished the game, or just curious? This is the path from Node Quest to building automations for real, and for money.'));
    for (const [t, body] of NEXT) {
      const c = el('article', 'guide-card next-card', `<div class="guide-text"><h4>${esc(t)}</h4><p>${rich(body).replace(/`([^`]+)`/g, '<code>$1</code>')}</p></div>`);
      wrap.append(c);
    }
    const ask = el('button', 'ghost', '❓ Ask Master what to learn next');
    ask.type = 'button';
    ask.addEventListener('click', () => { dlg.close(); if (NQ.askMaster) NQ.askMaster('I have been learning with Node Quest. What should I build next in real n8n, and how do I find my first client?'); });
    wrap.append(ask);
    return wrap;
  }

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'glossary guide-dlg';
    dlg.innerHTML = `<div class="guide-top"><h2>📸 n8n guide</h2><button type="button" class="ask-close guide-close" title="Close">×</button></div>
      <div class="guide-tabs" role="tablist">
        <button type="button" class="pill" data-tab="import">⬇ Import into n8n</button>
        <button type="button" class="pill" data-tab="export">⬆ Export or share</button>
        <button type="button" class="pill" data-tab="check">🩺 Workflow Doctor</button>
        <button type="button" class="pill" data-tab="next">🚀 Next steps</button></div>
      <p class="muted guide-note">Simplified drawings of the n8n editor. Button names can shift a little between n8n versions. If yours looks different, ask Master.</p>
      <div class="guide-list"></div>`;
    document.body.append(dlg);
    dlg.querySelector('.guide-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  }
  function show(tab, buildId) {
    dlg.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('current', b.dataset.tab === tab));
    dlg.querySelector('.guide-top h2').textContent = tab === 'check' ? '🩺 Workflow Doctor' : '📸 n8n guide';
    dlg.querySelector('.guide-note').hidden = tab === 'check' || tab === 'next';
    const list = dlg.querySelector('.guide-list');
    if (tab === 'check') list.replaceChildren(doctorTab(buildId));
    else if (tab === 'next') list.replaceChildren(nextTab());
    else list.replaceChildren(...(tab === 'export' ? EXPORT : IMPORT).map((s, i) => card(s, i, tab)));
    list.scrollTop = 0;
  }
  NQ.openN8nGuide = function (tab, buildId) {
    if (!dlg) build();
    show(['export', 'check', 'next'].includes(tab) ? tab : 'import', buildId);
    if (!dlg.open) dlg.showModal();
  };
  NQ.N8N_GUIDE = { IMPORT, EXPORT };

  const headerBtn = document.getElementById('guideBtn');
  if (headerBtn) headerBtn.addEventListener('click', () => NQ.openN8nGuide());
  const doctorBtn = document.getElementById('doctorBtn');
  if (doctorBtn) doctorBtn.addEventListener('click', () => NQ.openN8nGuide('check'));
})();
