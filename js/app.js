/* Nody Quest UI: guided coach, canvas, data inspector, run and check. */
(function () {
  'use strict';
  const NQ = window.NQ;
  const LEVELS = NQ.LEVELS;
  const INFO = NQ.NODE_INFO;
  const STORE_KEY = 'nodequest-solved-v2';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const DEFAULT_PARAMS = {
    trigger: {},
    if: { field: '', op: '=', value: '' },
    set: { field: '', value: '' },
    slack: { message: '' },
    sheets: {},
    http: { method: '', url: '', key: '' },
    whatsapp: { to: '', message: '' },
    switch: { field: '', v1: '', v2: '', v3: '' },
    merge: {},
    ai: { system: '', prompt: '' },
  };
  const OUT_PORTS = { trigger: ['out'], if: ['true', 'false'], set: ['out'], slack: [], sheets: [], http: ['out'], whatsapp: [], switch: NQ.SWITCH_PORTS, merge: ['out'], ai: ['out'] };
  const EXTRA_TIERS = ['pro', 'ai', 'skills'];

  const canvas = document.getElementById('canvas');
  const resultsBox = document.getElementById('results');
  const inspectorBox = document.getElementById('inspector');
  const boardEl = document.querySelector('.board');
  const topBarEl = document.querySelector('.top');
  const layoutEl = document.querySelector('.layout');
  let svg = null;

  const state = {
    index: 0, wf: null, seq: 1, result: null, verdict: null, selectedId: null,
    inspected: new Set(), acked: new Set(), quiz: { i: 0, feedback: null },
    solved: loadSolved(), mode: null, events: new Set(),
  };
  const level = () => LEVELS[state.index];
  const node = (id) => state.wf.nodes.find((n) => n.id === id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function loadSolved() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY));
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }
  function saveSolved() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.solved)); } catch (e) { /* storage unavailable */ }
  }

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return e;
  }
  function svgEl(tag, attrs) {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    return e;
  }
  // **bold** and `code` inside lesson text
  function rich(str) {
    return sx(str).split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((part) => {
      if (part.startsWith('**')) return h('strong', {}, part.slice(2, -2));
      if (part.startsWith('`')) return h('code', {}, part.slice(1, -1));
      return part;
    });
  }

  /* ---------- expressions: the game's {{name}} or real n8n's {{ $json.name }} ---------- */
  const SYNTAX_KEY = 'nodequest-syntax';
  const savedSyntax = () => { try { return localStorage.getItem(SYNTAX_KEY); } catch (e) { return null; } };
  // real n8n syntax is the default in the advanced tracks, until the player picks one
  const realMode = () => (savedSyntax() ? savedSyntax() === 'real' : !!(LEVELS[state.index] && EXTRA_TIERS.includes(LEVELS[state.index].tier)));
  function sx(str) { return realMode() ? NQ.toReal(String(str)) : String(str); }

  /* ---------- level bar ---------- */
  const tierOf = (L) => (EXTRA_TIERS.includes(L.tier) ? L.tier : L.kind === 'lesson' ? 'lesson' : L.kind === 'workshop' ? 'workshop' : (L.tier || 'practice'));
  const academyDone = () => LEVELS.filter((l) => tierOf(l) === 'lesson').every((l) => state.solved.includes(l.id));
  // a Workshop build opens after the Master Level, or as soon as a Pro lesson that leads to it is done
  const proOpens = (W) => LEVELS.some((l) => (l.workshops || []).includes(W.id) && state.solved.includes(l.id));
  const gate = (L) => tierOf(L) === 'arena' || tierOf(L) === 'workshop';
  const masterDone = () => LEVELS.filter((l) => l.tier === 'master').every((l) => state.solved.includes(l.id));
  const isUnlocked = (i) => {
    const L = LEVELS[i];
    if (tierOf(L) === 'arena') return masterDone();
    if (tierOf(L) === 'workshop') return masterDone() || proOpens(L);
    if (EXTRA_TIERS.includes(tierOf(L))) return academyDone() && (tierOf(LEVELS[i - 1]) !== tierOf(L) || state.solved.includes(LEVELS[i - 1].id));
    return i === 0 || state.solved.includes(LEVELS[i - 1].id);
  };
  const STARS_KEY = 'nodequest-stars';
  const loadStars = () => { try { return JSON.parse(localStorage.getItem(STARS_KEY)) || {}; } catch (e) { return {}; } };
  const saveStar = (key, n) => { const m = loadStars(); if ((m[key] || 0) < n) { m[key] = n; try { localStorage.setItem(STARS_KEY, JSON.stringify(m)); } catch (e) { /* no storage */ } } };
  const totalStars = () => Object.values(loadStars()).reduce((a, b) => a + b, 0);
  const isCore = (L) => (L.kind === 'lesson' && !L.tier) || (L.kind === 'practice' && (!L.tier || L.tier === 'master'));

  function paintRank() {
    const el = document.getElementById('rank');
    if (!el) return;
    const core = LEVELS.filter(isCore);
    const cleared = core.filter((l) => state.solved.includes(l.id)).length;
    const r = NQ.rank(cleared, core.length, totalStars() * 50);
    el.title = `${r.name}: ${r.xp} XP. Clear levels and win Arena stars to rank up.`;
    el.replaceChildren(h('span', { class: 'rank-name' }, `⚡ ${r.name}`), h('span', { class: 'rank-bar' }, h('i', { style: `width:${r.pct}%` })));
  }

  /* ---------- level navigator: ‹ [📘 Academy · 3 Welcome… ▾] › ---------- */
  const GROUPS = { lesson: 'Academy', practice: 'Practice', master: 'Master', pro: 'n8n Pro', skills: 'More Skills', ai: 'AI Agents', arena: 'Arena', workshop: 'Workshop' };
  const TRACK_ICON = { lesson: '📘', practice: '🧩', master: '👑', pro: '🌐', skills: '🔧', ai: '🤖', arena: '🎲', workshop: '🛠' };
  const TRACK_INFO = {
    lesson: 'Nody walks you through every node, step by step.',
    practice: 'Puzzles on your own, with a hint if you need one.',
    master: 'Boss levels: chained IFs and merged paths.',
    pro: 'Talk to other apps with HTTP Request and API keys.',
    skills: 'Switch, Merge, fix broken workflows, predict the output.',
    ai: 'The AI Agent node, prompts and stopping hallucinations.',
    arena: 'A daily challenge and random ones, with a timer and stars.',
    workshop: 'Real n8n workflows you can download and sell.',
  };
  // pill tooltips: what opens this level; track list: what opens the track
  const lockHint = (t) => (EXTRA_TIERS.includes(t) ? 'finish the Academy, then the earlier levels in this group'
    : t === 'workshop' ? 'finish the Master Level or the matching n8n Pro lesson to unlock'
    : t === 'arena' ? 'finish the Master Level to unlock' : 'finish the level before it to unlock');
  const TRACK_LOCK = { practice: 'Finish the Academy to unlock.', master: 'Finish Practice to unlock.', pro: 'Finish the Academy to unlock.',
    skills: 'Finish the Academy to unlock.', ai: 'Finish the Academy to unlock.', arena: 'Finish the Master Level to unlock.',
    workshop: 'Finish the Master Level or an n8n Pro build lesson to unlock.' };
  const TRACKS = [...new Set(LEVELS.map(tierOf))];
  const trackLevels = (t) => LEVELS.map((L, i) => i).filter((i) => tierOf(LEVELS[i]) === t);
  function levelLabel(i) {
    const L = LEVELS[i], t = tierOf(L);
    const n = trackLevels(t).indexOf(i) + 1;
    if (t === 'lesson') return String(n - 1);
    if (t === 'arena') return L.daily ? '📅' : '🎲';
    const prefix = { practice: 'P', master: 'M', pro: 'N', ai: 'A', skills: 'S' }[t];
    return prefix ? prefix + n : L.icon;
  }
  const levelStars = (L) => (L.tier === 'arena' ? loadStars()[L.daily ? L.id + ':' + NQ.dailySeed() : L.id] || 0 : 0);
  const stepTo = (dir) => { for (let i = state.index + dir; i >= 0 && i < LEVELS.length; i += dir) if (isUnlocked(i)) return i; return -1; };

  function navigator() {
    const view = state.viewTrack;
    const stats = (t) => { const idx = trackLevels(t); return { idx, done: idx.filter((i) => state.solved.includes(LEVELS[i].id)).length, open: idx.some(isUnlocked) }; };
    const tracks = TRACKS.map((t) => {
      const s = stats(t);
      return h('button', {
        type: 'button', class: 'menu-item nav-track' + (t === view ? ' current' : '') + (s.open ? '' : ' locked'),
        onclick: (e) => { e.stopPropagation(); state.viewTrack = t; state.navOpen = true; renderLevelBar(); },
      }, `${TRACK_ICON[t]} ${GROUPS[t]}`, h('span', { class: 'state' }, s.open ? (t === 'arena' ? '' : `${s.done}/${s.idx.length}`) : '🔒'));
    });
    const vs = stats(view);
    const levels = vs.idx.map((i) => {
      const L = LEVELS[i];
      const open = isUnlocked(i), done = state.solved.includes(L.id), stars = levelStars(L);
      return h('button', {
        type: 'button', class: 'menu-item nav-level' + (i === state.index ? ' current' : '') + (done ? ' done' : ''),
        disabled: open ? false : 'disabled', title: open ? '' : `Locked: ${lockHint(tierOf(L))}`,
        onclick: () => { state.navOpen = false; loadLevel(i); },
      }, h('span', { class: 'nav-num' }, levelLabel(i)), h('span', { class: 'nav-title' }, L.title),
      h('span', { class: 'state' }, !open ? '🔒' : stars ? '★'.repeat(stars) : done ? '✓' : ''));
    });
    const L = level();
    const t = tierOf(L);
    const prev = stepTo(-1), next = stepTo(1);
    const d = h('details', { class: 'menu nav-menu' },
      h('summary', { class: 'nav-btn', title: 'All tracks and levels' },
        h('span', { class: 'nav-track-name' }, `${TRACK_ICON[t]} ${GROUPS[t]}`),
        h('span', { class: 'nav-sep' }, '·'),
        h('span', { class: 'nav-cur' }, `${levelLabel(state.index)} ${L.title}`)),
      h('div', { class: 'menu-panel nav-panel' },
        h('div', { class: 'nav-col' }, h('div', { class: 'menu-title' }, 'Tracks'), tracks),
        h('div', { class: 'nav-col' }, h('div', { class: 'menu-title' }, GROUPS[view]),
          h('p', { class: 'nav-info' }, TRACK_INFO[view] + (vs.open ? '' : ' 🔒 ' + TRACK_LOCK[view])), levels)));
    if (state.navOpen) d.open = true;
    return [
      h('button', { type: 'button', class: 'ghost nav-step', title: prev < 0 ? 'This is the first level' : `Previous: ${LEVELS[prev].title}`, 'aria-label': 'Previous level',
        disabled: prev < 0 ? 'disabled' : false, onclick: () => loadLevel(prev) }, '‹'),
      d,
      h('button', { type: 'button', class: 'ghost nav-step', title: next < 0 ? 'Finish this level to unlock the next one' : `Next: ${LEVELS[next].title}`, 'aria-label': 'Next level',
        disabled: next < 0 ? 'disabled' : false, onclick: () => loadLevel(next) }, '›'),
    ];
  }
  function renderLevelBar() {
    paintRank();
    if (!state.viewTrack) state.viewTrack = tierOf(level());
    document.getElementById('levels').replaceChildren(...navigator());
    state.navOpen = false;
    paintCert();
  }

  /* ---------- left panel ---------- */
  function dataTable(items) {
    if (!items || items.length === 0) return h('div', { class: 'empty' }, 'No items.');
    const cols = [];
    for (const it of items) for (const k of Object.keys(it)) if (!cols.includes(k)) cols.push(k);
    return h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, c)))),
      h('tbody', {}, items.map((it) => h('tr', {}, cols.map((c) => h('td', {}, it[c] === undefined ? '' : it[c])))))
    );
  }

  function meetCard(type) {
    const I = INFO[type];
    const row = (label, text) => h('p', { class: 'row' }, h('strong', {}, label + ': '), text);
    return h('details', { class: 'meet', open: 'open' },
      h('summary', {}, `${I.icon} Meet the ${I.title} node`),
      h('div', { class: 'meet-body' },
        h('p', { class: 'n8n' }, 'In n8n it is called: ' + I.n8n),
        h('p', { class: 'analogy' }, '“' + I.analogy + '”'),
        row('Goes in', sx(I.goesIn)),
        row('Comes out', sx(I.comesOut)),
        h('ul', {}, I.points.map((p) => h('li', {}, sx(p))))
      )
    );
  }

  function renderBrief() {
    const L = level();
    if (L.kind === 'workshop') { renderWorkshop(L); return; }
    const parts = [];
    if (EXTRA_TIERS.includes(L.tier)) {
      const same = LEVELS.filter((l) => l.tier === L.tier);
      const kind = L.puzzle === 'fix' ? '🔧 Fix it' : L.puzzle === 'predict' ? '🔮 Predict the output' : 'Lesson';
      parts.push(h('span', { class: 'chip pro-chip' }, `${GROUPS[L.tier]} · ${kind} · ${same.indexOf(L) + 1} of ${same.length}`));
    } else if (L.kind === 'lesson') {
      parts.push(h('span', { class: 'chip' }, `Academy · Lesson ${state.index} of ${LEVELS.filter((l) => tierOf(l) === 'lesson').length - 1}`));
    } else if (L.tier === 'arena') {
      parts.push(h('span', { class: 'chip arena-chip' }, L.daily ? '📅 Daily challenge' : '🎲 Random challenge'),
        h('span', { class: 'timer', id: 'arenaTimer' }, '⏱ 0:00'));
    } else if (L.tier === 'master') {
      parts.push(h('span', { class: 'chip master-chip' }, `Master Level · ${LEVELS.filter((l) => l.tier === 'master').indexOf(L) + 1} of 3`));
    } else {
      parts.push(h('span', { class: 'chip' }, `Practice ${LEVELS.filter((l) => l.kind === 'practice' && !l.tier).indexOf(L) + 1}`));
    }
    parts.push(h('h2', {}, L.title), h('p', { class: 'story' }, L.story),
      h('div', { class: 'goal' }, h('strong', {}, 'Goal: '), sx(L.goal)));
    if (/\{\{/.test(JSON.stringify(L.steps || L.goal || '')) || /\{\{/.test(JSON.stringify(L.solution || L.start || ''))) parts.push(syntaxNote());

    if (L.kind === 'lesson') {
      if (L.apiKey) parts.push(keyCard());
      parts.push(h('div', { id: 'coach', class: 'coach' }));
      for (const t of L.meet || []) parts.push(meetCard(t));
      parts.push(h('h3', {}, `Incoming data · ${L.trigger.label}`), dataTable(L.trigger.items));
      if (L.real) parts.push(realCard(L));
    } else {
      if (L.apiKey) parts.push(keyCard());
      if (L.predict) {
        // the question first, the tip only after a guess (it would give the answer away)
        parts.push(predictCard(L), h('h3', {}, `Incoming data · ${L.trigger.label}`), dataTable(L.trigger.items),
          state.predict ? h('div', { class: 'learn' }, h('strong', {}, '💡 ' + L.learnTitle), h('p', {}, sx(L.learn))) : null);
        document.getElementById('brief').replaceChildren(...parts.filter(Boolean));
        return;
      }
      const hint = h('div', { class: 'hint', hidden: 'hidden' }, sx(L.hint));
      const hintBtn = h('button', {
        type: 'button', class: 'ghost hint-btn',
        onclick: () => { state.hintUsed = true; hint.hidden = !hint.hidden; hintBtn.textContent = hint.hidden ? 'Show hint' : 'Hide hint'; },
      }, 'Show hint');
      parts.push(
        h('h3', {}, `Incoming data · ${L.trigger.label}`), dataTable(L.trigger.items),
        h('div', { class: 'learn' }, h('strong', {}, '💡 ' + L.learnTitle), h('p', {}, sx(L.learn))),
        hintBtn, hint
      );
    }
    document.getElementById('brief').replaceChildren(...parts);
  }


  function syntaxNote() {
    const real = realMode();
    return h('p', { class: 'syntax-note muted small' },
      real ? 'Expressions are shown the real n8n way, like ' : 'Expressions are shown the short game way, like ',
      h('code', {}, real ? '{{ $json.name }}' : '{{name}}'),
      '. Both work here. ',
      h('button', { type: 'button', class: 'linkish', onclick: () => setSyntax(real ? 'game' : 'real') }, real ? 'Use the short form' : 'Show the real n8n form'));
  }
  function setSyntax(mode) {
    try { localStorage.setItem(SYNTAX_KEY, mode); } catch (e) { /* no storage */ }
    paintSyntax();
    if (level().kind === 'workshop') return;
    renderBrief(); renderCanvas(); renderInspector();
    guide.key = null; // rebuild Nody's bubble in the new syntax
    refreshCoach();
    if (state.result) showResults(state.result, state.verdict);
  }
  function paintSyntax() {
    const b = document.getElementById('syntaxBtn');
    const st = b && b.querySelector('.state');
    if (st) st.textContent = realMode() ? 'n8n' : 'Game';
  }

  /* ---------- Predict the output: answer first, then watch it run ---------- */
  function predictCard(L) {
    const P = L.predict, st = state.predict;
    return h('div', { class: 'predict' },
      h('div', { class: 'quiz-h' }, '🔮 Your prediction'),
      h('p', { class: 'quiz-q' }, P.q),
      st && st.ok ? null : h('div', { class: 'predict-opts' }, P.options.map((o, idx) => h('button', {
        type: 'button', class: 'opt' + (st && st.choice === idx ? ' picked' : ''),
        onclick: () => {
          state.predict = { choice: idx, ok: idx === P.answer };
          if (state.predict.ok) markSolved(L); else NQ.sfx('bad');
          renderBrief();
          runWorkflow();
        },
      }, o))),
      st ? h('div', { class: 'fb ' + (st.ok ? 'ok' : 'bad') }, (st.ok ? '✅ You called it! ' : `❌ Not ${P.options[st.choice]}. `) + sx(P.explain) + (st.ok ? '' : ' Pick again.')) : null,
      st && st.ok && LEVELS[state.index + 1] ? h('button', { type: 'button', class: 'run next', onclick: () => loadLevel(state.index + 1) }, 'Next →') : null);
  }

  /* ---------- n8n Pro extras: the pretend API key, and how it looks in real n8n ---------- */
  function keyCard() {
    const copy = h('button', { type: 'button', class: 'ghost', onclick: (e) => copyText(NQ.MOCK_API.key, e.target) }, 'Copy');
    return h('div', { class: 'keycard' },
      h('div', { class: 'keycard-head' }, '🔑 Your API key ', h('span', { class: 'muted' }, '(a pretend one for the game)')),
      h('div', { class: 'keycard-row' }, h('code', {}, NQ.MOCK_API.key), copy),
      h('p', { class: 'muted small' }, 'Real keys are secret. Never post them, screenshot them or put them in a workflow you share.'));
  }
  function workshopButtons(ids) {
    return (ids || []).map((id) => {
      const i = LEVELS.findIndex((l) => l.id === id);
      return i < 0 ? null : h('button', { type: 'button', class: 'ghost', onclick: () => loadLevel(i) }, `${LEVELS[i].icon} Real n8n build: ${LEVELS[i].title} →`);
    });
  }
  function realCard(L) {
    return h('details', { class: 'real' },
      h('summary', {}, '🛠 How this looks in real n8n'),
      h('ol', {}, L.real.map((r) => h('li', {}, rich(r)))),
      h('div', { class: 'dl-row' },
        h('button', { type: 'button', class: 'ghost', onclick: () => NQ.openN8nGuide && NQ.openN8nGuide() }, '📸 Import into n8n (picture guide)'),
        h('button', { type: 'button', class: 'ghost', onclick: () => NQ.askMaster && NQ.askMaster(`In real n8n, how do I set up what this lesson ("${L.title}") teaches?`) }, '❓ Ask Master')));
  }

  /* ---------- workshop ---------- */
  const CHECK_KEY = 'nodequest-checks';
  const loadChecks = () => { try { return JSON.parse(localStorage.getItem(CHECK_KEY)) || {}; } catch (e) { return {}; } };
  function copyText(text, btn) {
    const done = () => { const o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = o; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done); else done();
  }
  function downloadJson(name, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function renderWorkshop(L) {
    const checks = loadChecks();
    const mine = new Set(checks[L.id] || []);
    const flow = h('div', { class: 'wflow' }, L.flow.flatMap((f, i) => (i ? [h('span', { class: 'warrow' }, '→'), h('span', { class: 'wstep' }, f)] : [h('span', { class: 'wstep' }, f)])));
    const list = h('ul', { class: 'checklist' }, L.setup.map((t, i) => {
      const box = h('input', { type: 'checkbox', id: `${L.id}-c${i}` });
      box.checked = mine.has(i);
      box.addEventListener('change', () => {
        box.checked ? mine.add(i) : mine.delete(i);
        const all = loadChecks(); all[L.id] = [...mine];
        try { localStorage.setItem(CHECK_KEY, JSON.stringify(all)); } catch (e) { /* no storage */ }
        li.classList.toggle('ticked', box.checked);
        if (box.checked && mine.size === L.setup.length) { NQ.sfx('win'); NQ.confetti(true); markSolved(L); }
      });
      const li = h('li', { class: mine.has(i) ? 'ticked' : '' }, box, h('label', { for: `${L.id}-c${i}` }, t));
      return li;
    }));
    const pitchBtn = h('button', { type: 'button', class: 'ghost', onclick: (e) => copyText(L.sell.pitch, e.target) }, 'Copy message');
    const dl = h('button', { type: 'button', class: 'run big', onclick: () => { downloadJson(`${L.id}.json`, L.workflow()); NQ.sfx('win'); } }, '⬇ Download n8n workflow (.json)');
    const cp = h('button', { type: 'button', class: 'ghost', onclick: (e) => copyText(JSON.stringify(L.workflow(), null, 2), e.target) }, 'Copy JSON');
    document.getElementById('brief').replaceChildren(
      h('span', { class: 'chip workshop-chip' }, 'Workshop · a real build'),
      h('h2', {}, `${L.icon} ${L.title}`),
      h('p', { class: 'story' }, L.pitch),
      h('div', { class: 'goal' }, h('strong', {}, 'Who needs this: '), L.who),
      h('h3', {}, 'How it works'), flow,
      h('p', { class: 'muted' }, '💸 Cost to run: ' + L.free),
      h('div', { class: 'dl-row' }, dl, cp),
      h('div', { class: 'dl-row' },
        h('button', { type: 'button', class: 'ghost', onclick: () => NQ.openN8nGuide && NQ.openN8nGuide() }, '📸 How to import it into n8n (picture guide)'),
        h('button', { type: 'button', class: 'ghost', onclick: () => NQ.openN8nGuide && NQ.openN8nGuide('check', L.id) }, '🩺 Check it with the Doctor'),
        h('button', { type: 'button', class: 'ghost', onclick: () => NQ.askMaster && NQ.askMaster(`I downloaded the ${L.title} workflow. Walk me through setting it up in n8n.`) }, '❓ Ask Master about this build')),
      h('h3', {}, 'Real setup checklist'),
      h('p', { class: 'muted' }, 'Tick each box as you do it. Finishing the list counts as clearing this build.'),
      list,
      h('div', { class: 'sell' },
        h('h3', {}, '💼 How to sell this'),
        h('p', {}, h('strong', {}, 'The offer: '), L.sell.offer),
        h('p', {}, h('strong', {}, 'Who buys: '), L.sell.buyers),
        h('p', {}, h('strong', {}, 'First message to send:')),
        h('blockquote', {}, L.sell.pitch), pitchBtn,
        h('p', {}, h('strong', {}, 'Pricing: '), L.sell.pricing),
        h('p', { class: 'honest' }, h('strong', {}, 'Be honest: '), L.sell.honest))
    );
  }

  /* ---------- arena ---------- */
  let timerId = null;
  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  function startArena() {
    clearInterval(timerId);
    state.arenaStart = Date.now(); state.arenaDone = false; state.hintUsed = false; state.arenaResult = null;
    timerId = setInterval(() => {
      const el = document.getElementById('arenaTimer');
      if (el && !state.arenaDone) el.textContent = '⏱ ' + fmt((Date.now() - state.arenaStart) / 1000);
    }, 500);
  }
  function stopArena() { clearInterval(timerId); timerId = null; }
  function arenaWin(L) {
    state.arenaDone = true;
    const secs = Math.round((Date.now() - state.arenaStart) / 1000);
    let stars = NQ.starsFor(secs, state.wf.nodes.length, L.nodeBudget);
    if (state.hintUsed) stars = Math.min(stars, 2);
    saveStar(L.daily ? L.id + ':' + NQ.dailySeed() : L.id, stars);
    state.arenaResult = { secs, stars };
    NQ.sfx('win'); NQ.confetti(true);
    renderLevelBar();
  }

  /* ---------- certificate ---------- */
  const certReady = () => LEVELS.filter(isCore).every((l) => state.solved.includes(l.id));
  function paintCert() {
    const b = document.getElementById('certBtn');
    if (b) b.hidden = !certReady();
  }
  const CERT_SKILLS = ['Triggers', 'Actions', 'Data mapping', 'IF logic', 'Edit Fields', 'Expressions'];
  // a short, stable ID from the name and the day (FNV-1a), so the same person gets the same code
  function certId(name, day) {
    let x = 0x811c9dc5;
    for (const c of `${name}|${day}`) { x ^= c.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; }
    const hex = x.toString(16).toUpperCase().padStart(8, '0');
    return `NQ-${hex.slice(0, 4)}-${hex.slice(4)}`;
  }
  // letter-spaced small caps, centred on x
  function spaced(g, text, x, y, spacing) {
    const chars = [...text];
    const w = chars.reduce((a, c) => a + g.measureText(c).width, 0) + spacing * (chars.length - 1);
    let cx = x - w / 2;
    g.textAlign = 'left';
    for (const c of chars) { g.fillText(c, cx, y); cx += g.measureText(c).width + spacing; }
    g.textAlign = 'center';
  }
  function hexagon(g, cx, cy, r) {
    g.beginPath();
    for (let i = 0; i < 6; i++) { const t = Math.PI / 6 + i * Math.PI / 3; g[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(t), cy + r * Math.sin(t)); }
    g.closePath();
  }
  function drawCert(name) {
    const cv = document.getElementById('certCanvas');
    const g = cv.getContext('2d');
    const W = cv.width, Hh = cv.height;
    const INK = '#1d2433', MUTED = '#6b7080', ACCENT = '#c2493a', RULE = '#b9ad94';
    const SERIF = 'Georgia, "Times New Roman", serif', SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    // paper
    const bg = g.createRadialGradient(W / 2, Hh / 2, 100, W / 2, Hh / 2, W * 0.7);
    bg.addColorStop(0, '#fdfbf6'); bg.addColorStop(1, '#f3eee2');
    g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
    // frame: a heavy rule and a hairline inside it
    g.strokeStyle = INK; g.lineWidth = 2.5; g.strokeRect(36, 36, W - 72, Hh - 72);
    g.strokeStyle = RULE; g.lineWidth = 1; g.strokeRect(48, 48, W - 96, Hh - 96);
    g.textAlign = 'center';
    // header
    g.fillStyle = ACCENT; g.font = `600 17px ${SANS}`; spaced(g, 'NODY QUEST', W / 2, 118, 7);
    g.fillStyle = INK; g.font = `400 54px ${SERIF}`; g.fillText('Certificate of Completion', W / 2, 190);
    g.fillStyle = RULE; g.fillRect(W / 2 - 60, 214, 120, 1.5);
    g.fillStyle = MUTED; g.font = `italic 22px ${SERIF}`; g.fillText('This is to certify that', W / 2, 266);
    // name, shrunk to fit
    const who = name || 'Your Name';
    let size = 64;
    do { g.font = `italic 400 ${size}px ${SERIF}`; size -= 2; } while (g.measureText(who).width > W - 260 && size > 30);
    g.fillStyle = INK; g.fillText(who, W / 2, 350);
    g.fillStyle = RULE; g.fillRect(W / 2 - 280, 374, 560, 1);
    g.fillStyle = INK; g.font = `20px ${SANS}`;
    g.fillText('has completed every Academy lesson, Practice level and Master challenge in Nody Quest,', W / 2, 424);
    g.fillText('demonstrating the ability to design and build n8n-style automation workflows.', W / 2, 454);
    g.fillStyle = MUTED; g.font = `500 14px ${SANS}`; spaced(g, CERT_SKILLS.join('  ·  ').toUpperCase(), W / 2, 500, 2);
    // footer: date (left), seal (centre), ID (right), each over a caption
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const core = LEVELS.filter(isCore).length;
    const r = NQ.rank(core, core, totalStars() * 50);
    const col = (x, value, caption, font) => {
      g.fillStyle = INK; g.font = font; g.fillText(value, x, 618);
      g.fillStyle = RULE; g.fillRect(x - 130, 634, 260, 1);
      g.fillStyle = MUTED; g.font = `500 12px ${SANS}`; spaced(g, caption, x, 656, 2.5);
    };
    col(250, now.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), 'DATE', `20px ${SERIF}`);
    col(W - 250, certId(who, day), 'CERTIFICATE ID', `18px ui-monospace, Menlo, monospace`);
    // seal, with the player's rank under it
    const sx = W / 2, sy = 590;
    g.strokeStyle = ACCENT; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 44, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.arc(sx, sy, 38, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5; hexagon(g, sx, sy, 17); g.stroke();
    g.fillStyle = ACCENT; g.font = `600 12px ${SANS}`; spaced(g, r.name.toUpperCase(), sx, 656, 2.5);
    g.fillStyle = MUTED; g.font = `13px ${SANS}`;
    g.fillText('Nody Quest is an unofficial fan project, not affiliated with n8n.', W / 2, Hh - 66);
  }
  function setupCert() {
    const dlg = document.getElementById('certDialog');
    const input = document.getElementById('certName');
    try { input.value = localStorage.getItem('nodequest-name') || ''; } catch (e) { /* no storage */ }
    const redraw = () => { drawCert(input.value.trim()); try { localStorage.setItem('nodequest-name', input.value.trim()); } catch (e) { /* no storage */ } };
    input.addEventListener('input', redraw);
    document.getElementById('certBtn').addEventListener('click', () => { redraw(); dlg.showModal(); NQ.sfx('win'); });
    document.getElementById('certClose').addEventListener('click', () => dlg.close());
    document.getElementById('certSave').addEventListener('click', () => {
      redraw();
      const a = h('a', { href: document.getElementById('certCanvas').toDataURL('image/png'), download: 'nody-quest-certificate.png' });
      document.body.append(a); a.click(); a.remove();
    });
  }

  /* ---------- coach ---------- */
  const coachCtx = () => ({
    wf: state.wf, result: state.result, verdict: state.verdict,
    selectedId: state.selectedId, inspected: state.inspected, acked: state.acked, events: state.events,
  });

  function markSolved(L) {
    if (!state.solved.includes(L.id)) {
      state.solved.push(L.id);
      saveSolved();
      NQ.sfx('win'); NQ.confetti(true);
    }
    renderLevelBar();
    refreshCoach();
  }

  function answerQuiz(L, idx) {
    state.quizIntro = false;
    const q = L.quiz[state.quiz.i];
    state.quiz.feedback = idx === q.answer
      ? { ok: true, text: 'Correct! ' + q.explain }
      : { ok: false, text: 'Not quite. ' + q.explain + ' Try again.' };
    refreshCoach();
  }

  function continueQuiz(L) {
    state.quiz.feedback = null;
    if (state.quiz.i + 1 >= L.quiz.length) markSolved(L);
    else { state.quiz.i++; refreshCoach(); }
  }

  function quizBlock(L) {
    const q = L.quiz[state.quiz.i];
    const fb = state.quiz.feedback;
    const answered = fb && fb.ok;
    return h('div', { class: 'quiz' },
      h('div', { class: 'quiz-h' }, `Quick check ${state.quiz.i + 1} of ${L.quiz.length}`),
      h('p', { class: 'quiz-q' }, sx(q.q)),
      answered ? null : q.options.map((o, idx) => h('button', { type: 'button', class: 'opt', onclick: () => answerQuiz(L, idx) }, sx(o))),
      fb ? h('div', { class: 'fb ' + (fb.ok ? 'ok' : 'bad') }, sx(fb.text)) : null,
      answered ? h('button', { type: 'button', class: 'run', onclick: () => continueQuiz(L) },
        state.quiz.i + 1 >= L.quiz.length ? 'Finish lesson ✓' : 'Next question →') : null
    );
  }

  function completionBlock(L) {
    const solved = state.solved.includes(L.id);
    const kids = [h('div', { class: 'done-title' }, '✅ Well done!'), h('ul', { class: 'recap' }, L.recap.map((r) => h('li', {}, rich(r))))];
    if (L.workshops && solved) {
      kids.push(h('div', { class: 'real-next' }, h('strong', {}, 'Make it real: '), 'download the n8n version and import it.',
        h('div', { class: 'dl-row' }, workshopButtons(L.workshops),
          h('button', { type: 'button', class: 'ghost', onclick: () => NQ.openN8nGuide && NQ.openN8nGuide() }, '📸 Picture guide'),
          h('button', { type: 'button', class: 'ghost', onclick: () => NQ.openN8nGuide && NQ.openN8nGuide('check', L.workshops[0]) }, '🩺 Check it with the Doctor'))));
    }
    if (L.quiz && !solved) {
      kids.push(quizBlock(L));
    } else {
      if (!solved) markSolved(L);
      const next = LEVELS[state.index + 1];
      kids.push(next
        ? h('button', { type: 'button', class: 'run next', onclick: () => loadLevel(state.index + 1) },
          next.kind === 'lesson' ? 'Next lesson →' : next.kind === 'workshop' ? 'Open the Workshop →' : next.tier === 'arena' ? 'Enter the Arena →' : 'Start practice →')
        : h('p', {}, '🎉 You finished everything.'));
    }
    return h('div', { class: 'done-box' }, kids);
  }

  const narrow = () => window.matchMedia && window.matchMedia('(max-width: 700px)').matches;

  /* ---------- floating Nody guide: hovers beside whatever the step is about ---------- */
  const guide = { el: null, bubble: null, key: null, selector: null, target: null, raf: 0 };
  function guideEl() {
    if (!guide.el) {
      guide.bubble = h('div', { class: 'guide-bubble' });
      guide.el = h('div', { class: 'guide', 'aria-live': 'polite' }, NQ.nody('small', 'guide'), guide.bubble);
      guide.el.hidden = true;
      document.body.append(guide.el);
    }
    return guide.el;
  }
  function showGuide(selector, key, build) {
    const el = guideEl();
    if (guide.key !== key) {
      guide.key = key;
      guide.bubble.replaceChildren(...build());
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
    if (guide.selector !== selector) { guide.selector = selector; guide.target = null; }
    el.hidden = false;
    if (!guide.raf) guide.raf = requestAnimationFrame(placeGuide);
  }
  function hideGuide() {
    if (guide.el) guide.el.hidden = true;
    guide.key = guide.selector = guide.target = null;
    cancelAnimationFrame(guide.raf); guide.raf = 0;
  }
  function placeGuide() {
    guide.raf = 0;
    const el = guide.el;
    if (!el || el.hidden) return;
    if (!guide.target || !guide.target.isConnected) guide.target = document.querySelector(guide.selector);
    const t = guide.target;
    // a redraw replaces nodes and lines, so keep the glow on whatever Nody is explaining
    if (t && state.explain && !t.classList.contains('spot') && t.closest('#canvas')) t.classList.add('spot');
    const r = t && t.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight, M = 8, GAP = 14;
    const visible = r && r.width > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    el.classList.toggle('away', !visible);
    if (visible) {
      const w = el.offsetWidth, gh = el.offsetHeight;
      let side, x, y;
      // Nody's face sits level with the target's middle; the bubble hangs below it
      const faceY = r.top + Math.min(r.height / 2, 40) - 28;
      if (r.width > vw * 0.6) { side = 'inside'; x = r.right - 16 - w; y = r.top + 16; }
      else if (r.right + GAP + w <= vw - M) { side = 'right'; x = r.right + GAP; y = faceY; }
      else if (r.left - GAP - w >= M) { side = 'left'; x = r.left - GAP - w; y = faceY; }
      else if (r.bottom + GAP + gh <= vh - M) { side = 'below'; x = r.left + r.width / 2 - w / 2; y = r.bottom + GAP; }
      else { side = 'above'; x = r.left + r.width / 2 - w / 2; y = r.top - GAP - gh; }
      x = Math.max(M, Math.min(x, vw - w - M));
      y = Math.max(M, Math.min(y, vh - gh - M));
      el.dataset.side = side;
      el.style.left = Math.round(x) + 'px';
      el.style.top = Math.round(y) + 'px';
    }
    guide.raf = requestAnimationFrame(placeGuide);
  }

  // after a successful run Nody tells the story of what just happened
  // a short tour: one line at a time, with Nody hovering beside the node that line is about
  function explainTarget(ex) {
    const s = ex.steps[ex.i];
    const nodeSel = (id) => `#canvas .node[data-id="${id}"]`;
    if (s.on === 'edges') return document.querySelector('#canvas path.edge') ? '#canvas path.edge' : nodeSel('trigger');
    if (s.on === 'end') {
      const last = [...ex.steps].reverse().find((x) => x.on && x.on !== 'edges' && x.on !== 'end');
      return last ? nodeSel(last.on) : '#canvas';
    }
    return s.on ? nodeSel(s.on) : '#canvas';
  }
  function explainBubble() {
    const ex = state.explain;
    const L = level();
    const n = ex.steps.length, last = ex.i === n - 1;
    const quizNext = L.kind === 'lesson' && L.quiz && !state.solved.includes(L.id);
    const go = (d) => { ex.i += d; refreshCoach(); };
    const finish = () => { state.explain = null; state.quizIntro = !!quizNext; refreshCoach(); };
    return [
      h('span', { class: 'stepno' }, `What just happened · ${ex.i + 1} of ${n}`),
      h('p', {}, withTech(ex.steps[ex.i].text)),
      h('div', { class: 'guide-actions' },
        ex.i > 0 ? h('button', { type: 'button', class: 'ghost', onclick: () => go(-1) }, '← Back') : null,
        last
          ? h('button', { type: 'button', class: 'run', onclick: finish }, quizNext ? 'Got it, on to the questions →' : 'Got it →')
          : h('button', { type: 'button', class: 'run', onclick: () => go(1) }, 'Next →')),
    ];
  }
  // glow the node Nody is talking about, so it is obvious what is what
  function spotlight(selector) {
    document.querySelectorAll('#canvas .spot').forEach((e) => e.classList.remove('spot'));
    const t = selector && document.querySelector(selector);
    if (!t) return;
    t.classList.add('spot');
    const r = t.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function quizIntroBubble(L) {
    const n = L.quiz.length;
    return [
      h('span', { class: 'stepno' }, 'Quick check'),
      h('p', {}, `Now let's see if it stuck! Answer ${n === 1 ? 'this question' : `these ${n} quick questions`} here on the left to finish the lesson. Pick the answer you think is right.`),
    ];
  }

  /* ---------- wrong node: block it, and let Nody say why and what to do instead ---------- */
  const DOUBLE = {
    slack: 'every entry would be announced twice, so your team gets double pings (duplicate messages)',
    sheets: 'every entry would be written twice, so the spreadsheet fills up with copies (duplicate rows)',
    if: 'you would be asking the same yes/no question twice, which only makes the roads confusing (a redundant condition)',
    set: 'every entry would get the same sticky note stamped twice, doing nothing new (a redundant step)',
    trigger: 'the workflow would have two doorbells (two triggers), and every workflow only needs one',
    ai: 'every item would be read by the AI twice, doubling the cost and the waiting time (a redundant AI call)',
    switch: 'items would be sorted twice, which only makes the roads confusing (a redundant router)',
    merge: 'roads that are already joined would be joined again, doing nothing new (a redundant step)',
  };
  function warnWrongNode(type, problem) {
    const I = INFO[type];
    const L = level();
    const ctx = coachCtx();
    const cur = L.steps ? L.steps.findIndex((s) => !s.done(ctx)) : -1;
    const step = cur >= 0 ? L.steps[cur] : null;
    const what = problem.reason === 'extra'
      ? `You already have ${problem.have === 1 ? 'a' : problem.have} ${I.title} node${problem.have === 1 ? '' : 's'}, and this lesson only needs ${problem.need}. If I let you add another one, ${DOUBLE[type] || 'it would just sit there doing the same job again'}.`
      : `This lesson doesn't use the ${I.title} node. ${I.summary} Added here, it would either sit unconnected and never run (an orphan node), or, if you wired it in, change what this workflow does, so the goal would no longer be met.`;
    const path = !step
      ? 'Your workflow already has every node it needs. Press **▶ Run workflow** and see what happens.'
      : step.read
        ? `First read my tip and tap **Got it →**. Right now we're on step ${cur + 1}: ${step.text}`
        : `Right now we're on step ${cur + 1} of ${L.steps.length}: ${step.text}`;
    state.warn = { key: 'warn:' + Date.now(), type, what, path };
    NQ.sfx('bad');
    const btn = document.querySelector(`#palette button[data-type="${type}"]`);
    if (btn) { btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); }
    refreshCoach();
  }
  function warnBubble() {
    const w = state.warn;
    return [
      h('span', { class: 'stepno warn-title' }, `Hold on, I stopped that one`),
      h('p', {}, h('strong', {}, 'What would happen: '), withTech(w.what)),
      h('p', {}, h('strong', {}, 'The right path: '), rich(w.path)),
      h('div', { class: 'guide-actions' },
        h('button', { type: 'button', class: 'run', onclick: () => { state.warn = null; refreshCoach(); } }, 'Got it, back on track →')),
    ];
  }
  // turn "(technical word)" into the same little tag the run explanation uses
  function withTech(str) {
    return str.split(/(\([^)]*\))/).map((part) => (/^\(.*\)$/.test(part) ? h('span', { class: 'tech' }, part.slice(1, -1)) : part));
  }

  function refreshCoach() {
    const box = document.getElementById('coach');
    const L = level();
    const ctx = box && L.steps ? coachCtx() : null;
    const cur = ctx ? L.steps.findIndex((s) => !s.done(ctx)) : -1;
    const warned = !!state.warn;
    if (warned) {
      guideEl().classList.add('wide');
      // a duplicate points at the node you already have; anything else at the button you clicked
      const t = state.warn.type;
      showGuide(document.querySelector(`.node-${t}`) ? `.node-${t}` : `#palette button[data-type="${t}"]`, state.warn.key, warnBubble);
    } else if (state.explain && cur < 0) {
      guideEl().classList.remove('wide');
      const sel = explainTarget(state.explain);
      showGuide(sel, state.explain.key + ':' + state.explain.i, explainBubble);
      spotlight(sel);
    } else if (guide.el) guide.el.classList.remove('wide');
    if (!state.explain) spotlight(null);
    if (!box || !L.steps) { if (!state.explain && !warned) hideGuide(); return; }
    const stepChanged = !!state.lastCur && state.lastCur.id === L.id && state.lastCur.i !== cur;
    if (state.lastCur && state.lastCur.id === L.id && cur > state.lastCur.i) { NQ.sfx('step'); }
    state.lastCur = { id: L.id, i: cur };
    const dots = h('div', { class: 'dots' }, L.steps.map((s, i) =>
      h('span', { class: 'dot' + (cur === -1 || i < cur ? ' done' : '') + (i === cur ? ' current' : '') })));

    if (cur >= 0) {
      const s = L.steps[cur];
      const stepActions = () => h('div', { class: 'guide-actions' },
        s.read ? h('button', { type: 'button', class: 'run', onclick: () => { state.acked.add(cur); refreshCoach(); } }, 'Got it →') : null);
      if (narrow()) {
        // phones: no room for Nody to float beside things, so the step lives in the panel
        box.classList.remove('slim');
        box.replaceChildren(h('div', { class: 'coach-head' }, NQ.nody('small', 'coach'), h('span', { class: 'stepno' }, `Step ${cur + 1} of ${L.steps.length}`)), dots,
          h('div', { class: 'coach-step' }, h('p', {}, rich(s.text)), stepActions()));
        if (!warned && !state.explain) hideGuide();
      } else {
        box.classList.add('slim');
        box.replaceChildren(h('span', { class: 'stepno' }, `Step ${cur + 1} of ${L.steps.length}`), dots);
      }
      if (!warned && !narrow()) showGuide(s.target, L.id + ':' + cur, () => [
        h('span', { class: 'stepno' }, `Step ${cur + 1} of ${L.steps.length}`),
        h('p', {}, rich(s.text)),
        h('div', { class: 'guide-actions' },
          s.read ? h('button', { type: 'button', class: 'run', onclick: () => { state.acked.add(cur); refreshCoach(); } }, 'Got it →') : null),
      ]);
      if (stepChanged) {
        const target = document.querySelector(s.target);
        if (target && document.getElementById('brief').contains(target)) {
          requestAnimationFrame(() => target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        }
      }
      return;
    }
    const quizIntro = state.quizIntro && L.quiz && !state.solved.includes(L.id);
    if (!state.explain && !warned && !(quizIntro && !narrow())) hideGuide();
    box.classList.remove('slim');
    const kids = [h('div', { class: 'coach-head' }, NQ.nody('small', 'coach'), h('span', {}, 'Nody says')), dots];
    if (NQ.lessonComplete(L, ctx)) {
      kids.push(completionBlock(L));
    } else {
      kids.push(h('div', { class: 'coach-step' }, h('p', {},
        'All the steps are done, but the result is not quite right yet. Read the note under the canvas, fix the workflow and run it again.')));
    }
    box.replaceChildren(...kids);
    if (quizIntro && !state.explain && !warned) {
      const q = box.querySelector('.quiz');
      if (narrow()) {
        // phones: Nody says it inside the panel, right above the question
        if (q) q.before(h('p', { class: 'bubble' }, quizIntroBubble(L)[1].textContent));
      } else showGuide('#coach .quiz', 'quiz-intro:' + L.id, () => quizIntroBubble(L));
      if (q && state.quizIntro !== 'shown') {
        state.quizIntro = 'shown';
        requestAnimationFrame(() => q.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      }
    }
  }

  /* ---------- palette and workflow editing ---------- */
  function renderPalette() {
    const types = level().allowed || [];
    document.getElementById('palette').replaceChildren(
      ...(types.length
        ? types.map((type) => h('button', { type: 'button', 'data-type': type, onclick: () => addNode(type) }, `+ ${INFO[type].icon} ${INFO[type].title}`))
        : [h('span', { class: 'muted' }, 'No nodes to add in this lesson.')])
    );
  }

  // Place nodes left to right in flow order: processing nodes (IF, Edit Fields) first,
  // actions (Slack, Sheets) one column to the right of them. Never on top of another node.
  function findSlot(type) {
    const W = canvas.clientWidth || 900;
    const NW = 210, NH = 160;
    const cols = [270, 530, 790].map((cx) => Math.min(cx, Math.max(0, W - NW - 10)));
    const rows = [12, 172, 332];
    const PROC = ['if', 'set', 'http', 'switch', 'merge', 'ai'];
    const processing = state.wf.nodes.filter((n) => PROC.includes(n.type)).length;
    const isProcessing = PROC.includes(type);
    const preferred = Math.min(2, processing);
    const order = [preferred, ...[0, 1, 2].filter((c) => c !== preferred)];
    // processing nodes keep to the preferred column when possible, actions prefer the column after the last processor
    const wanted = isProcessing ? order : [Math.min(2, processing), ...[2, 1, 0].filter((c) => c !== Math.min(2, processing))];
    for (const ci of wanted) {
      for (const y of rows) {
        const clash = state.wf.nodes.some((n) => Math.abs(n.x - cols[ci]) < NW && Math.abs(n.y - y) < NH);
        if (!clash) return { x: cols[ci], y };
      }
    }
    return { x: 270 + Math.floor(Math.random() * 40), y: 12 + Math.floor(Math.random() * 40) };
  }

  function addNode(type) {
    const problem = NQ.nodeCheck(level(), state.wf, type);
    if (problem) { warnWrongNode(type, problem); return; }
    if (state.warn) state.warn = null;
    const slot = findSlot(type);
    state.wf.nodes.push({
      id: 'n' + state.seq++,
      type,
      x: slot.x,
      y: slot.y,
      params: { ...DEFAULT_PARAMS[type] },
    });
    structureChanged();
  }

  function removeNode(id) {
    state.wf.nodes = state.wf.nodes.filter((n) => n.id !== id);
    state.wf.edges = state.wf.edges.filter((e) => e.from !== id && e.to !== id);
    if (state.selectedId === id) state.selectedId = null;
    state.inspected.delete(id);
    structureChanged();
  }

  function removeEdge(edge) {
    state.wf.edges = state.wf.edges.filter((e) => e !== edge);
    NQ.sfx('pop');
    state.justAdded = 'n' + (state.seq - 1);
    structureChanged();
    state.justAdded = null;
  }

  function connect(from, port, to) {
    const target = node(to);
    if (!target || target.type === 'trigger' || from === to) { drawEdges(); return; }
    if (state.wf.edges.some((e) => e.from === from && e.port === port && e.to === to)) { drawEdges(); return; }
    state.wf.edges.push({ from, port, to });
    NQ.sfx('link');
    structureChanged();
  }

  function invalidateRun() {
    state.result = null;
    if (state.explain) { state.explain = null; refreshCoach(); }
    state.verdict = null;
    state.inspected = new Set();
    clearResults();
  }

  function structureChanged() {
    invalidateRun();
    renderCanvas();
    renderInspector();
    refreshCoach();
  }

  function paramsChanged() {
    invalidateRun();
    drawEdges();
    renderInspector();
    refreshCoach();
  }

  /* ---------- canvas rendering ---------- */
  function control(n, key, kind, opts) {
    if (kind === 'select') {
      const s = h('select', { 'data-key': key },
        opts.blank ? h('option', { value: '' }, opts.blank) : null,
        opts.options.map((o) => h('option', { value: o }, o)));
      s.value = n.params[key] ?? '';
      s.addEventListener('change', () => { n.params[key] = s.value; paramsChanged(); });
      return s;
    }
    if (kind === 'area') {
      const t = h('textarea', { 'data-key': key, placeholder: sx(opts.placeholder || ''), rows: opts.rows || 3 });
      t.value = n.params[key] ?? '';
      t.addEventListener('input', () => { n.params[key] = t.value; paramsChanged(); });
      return t;
    }
    const i = h('input', { type: 'text', 'data-key': key, placeholder: sx(opts.placeholder || ''), autocomplete: 'off' });
    i.value = n.params[key] ?? '';
    i.addEventListener('input', () => { n.params[key] = i.value; paramsChanged(); });
    return i;
  }

  function nodeBody(n) {
    switch (n.type) {
      case 'trigger':
        return [h('div', { class: 'muted' }, level().trigger.label), h('div', { class: 'muted' }, `${level().trigger.items.length} items`)];
      case 'if':
        return [
          control(n, 'field', 'select', { options: level().fields, blank: 'field…' }),
          control(n, 'op', 'select', { options: NQ.OPERATORS }),
          control(n, 'value', 'text', { placeholder: NQ.NO_VALUE_OPS.has(n.params.op) ? 'no value needed' : 'value' }),
        ];
      case 'set':
        return [
          control(n, 'field', 'text', { placeholder: 'field name' }),
          control(n, 'value', 'text', { placeholder: 'value, e.g. paid or {{name}}' }),
        ];
      case 'slack':
        return [control(n, 'message', 'text', { placeholder: 'message, e.g. Hi {{name}}' })];
      case 'http':
        return [
          control(n, 'method', 'select', { options: ['GET', 'POST'], blank: 'method…' }),
          control(n, 'url', 'text', { placeholder: 'URL, e.g. ' + NQ.MOCK_API.base + '/orders' }),
          control(n, 'key', 'text', { placeholder: 'API key (if the app needs one)' }),
        ];
      case 'whatsapp':
        return [
          control(n, 'to', 'text', { placeholder: 'To: phone, e.g. {{from}}' }),
          control(n, 'message', 'text', { placeholder: 'message, e.g. Hi {{name}}!' }),
        ];
      case 'switch':
        return [
          control(n, 'field', 'select', { options: level().fields, blank: 'field…' }),
          control(n, 'v1', 'text', { placeholder: 'rule 1: equals…' }),
          control(n, 'v2', 'text', { placeholder: 'rule 2: equals…' }),
          control(n, 'v3', 'text', { placeholder: 'rule 3 (optional)' }),
        ];
      case 'merge':
        return [h('div', { class: 'muted' }, 'Append: joins every road into one')];
      case 'ai':
        return [
          h('label', { class: 'mini' }, 'Instructions (system message)'),
          control(n, 'system', 'area', { placeholder: 'e.g. Classify the review as positive or negative.', rows: 3 }),
          h('label', { class: 'mini' }, 'Prompt (user message)'),
          control(n, 'prompt', 'text', { placeholder: 'e.g. {{review}}' }),
          h('div', { class: 'muted small' }, 'Answer → {{output}}'.replace('{{output}}', sx('{{output}}'))),
        ];
      default:
        return [h('div', { class: 'muted' }, 'Adds each item as a row')];
    }
  }

  function nodeEl(n) {
    const I = INFO[n.type];
    const ports = OUT_PORTS[n.type];
    const tops = n.type === 'if' ? { true: '36%', false: '78%' }
      : n.type === 'switch' ? { r1: '41%', r2: '60%', r3: '78%', fallback: '93%' } : { out: '50%' };
    const PL = { true: 'true', false: 'false', r1: '1', r2: '2', r3: '3', fallback: 'other' };
    const d = h('div', { class: `node node-${n.type}` + (n.id === state.selectedId ? ' selected' : '') + (n.id === state.justAdded ? ' pop' : ''), 'data-id': n.id },
      h('div', { class: 'node-head', title: 'Click to inspect · drag to move' },
        h('span', {}, `${I.icon} ${I.title}`),
        n.type === 'trigger' ? null : h('button', { type: 'button', class: 'del', title: 'Delete node', onclick: () => removeNode(n.id) }, '×')
      ),
      h('div', { class: 'node-body' }, nodeBody(n)),
      n.type === 'trigger' ? null : h('div', { class: 'port in', 'data-node': n.id }),
      ports.map((port) => {
        const p = h('div', { class: 'port out', 'data-node': n.id, 'data-port': port });
        p.style.top = tops[port];
        return p;
      }),
      n.type === 'if' || n.type === 'switch' ? ports.map((port) => {
        const l = h('span', { class: 'plabel' }, PL[port]);
        l.style.top = tops[port];
        return l;
      }) : null
    );
    d.style.left = n.x + 'px';
    d.style.top = n.y + 'px';
    return d;
  }

  function renderCanvas() {
    canvas.replaceChildren();
    svg = svgEl('svg', { class: 'edges' });
    canvas.append(svg);
    for (const n of state.wf.nodes) canvas.append(nodeEl(n));
    drawEdges();
  }

  /* ---------- data inspector ---------- */
  function selectNode(id) {
    state.selectedId = id;
    if (state.result) state.inspected.add(id);
    canvas.querySelectorAll('.node').forEach((el) => el.classList.toggle('selected', el.dataset.id === id));
    renderInspector();
    refreshCoach();
  }

  function renderInspector() {
    const L = level();
    inspectorBox.hidden = L.build === false;
    if (L.build === false) { inspectorBox.replaceChildren(); return; }
    const n = state.selectedId && node(state.selectedId);
    if (!n) {
      inspectorBox.replaceChildren(h('div', { class: 'insp-empty' },
        '🔍 Data inspector: click a node\'s title bar to see the data going in and out of it.'));
      return;
    }
    const I = INFO[n.type];
    const io = state.result && state.result.nodeIO[n.id];
    const err = state.result && state.result.nodeErrors[n.id];
    const section = (title, ...body) => h('div', { class: 'insp-col' }, h('h5', {}, title), body);

    // INPUT
    let input;
    if (n.type === 'trigger') input = h('div', { class: 'empty' }, 'Nothing. A trigger is where data starts.');
    else if (!state.result) input = h('div', { class: 'empty' }, 'Press Run to see what arrives here.');
    else if (!io) input = h('div', { class: 'empty' }, 'This node did not run. Is it connected to the trigger?');
    else input = dataTable(io.in);

    // OUTPUT(S)
    const outs = [];
    if (n.type === 'slack') {
      const msgs = state.result ? state.result.slack.filter((s) => s.node === n.id) : null;
      outs.push(section('Output', h('div', { class: 'empty' }, 'None. Actions end the path.'),
        msgs ? h('div', {}, h('strong', {}, `Sent ${msgs.length} message(s):`), h('ul', {}, msgs.map((m) => h('li', {}, m.text)))) : null));
    } else if (n.type === 'whatsapp') {
      const msgs = state.result ? state.result.whatsapp.filter((m) => m.node === n.id) : null;
      outs.push(section('Output', h('div', { class: 'empty' }, 'None. Actions end the path.'),
        msgs ? h('div', {}, h('strong', {}, `Sent ${msgs.length} WhatsApp message(s):`), h('ul', {}, msgs.map((m) => h('li', {}, `${m.to}: ${m.text}`)))) : null));
    } else if (n.type === 'sheets') {
      const rows = state.result ? state.result.sheets.filter((r) => r.__node === n.id) : null;
      outs.push(section('Output', h('div', { class: 'empty' }, 'None. Actions end the path.'),
        rows ? h('div', {}, h('strong', {}, `Added ${rows.length} row(s)`)) : null));
    } else if (n.type === 'trigger') {
      outs.push(section('Output', dataTable(io ? io.out.out : level().trigger.items)));
    } else {
      for (const port of OUT_PORTS[n.type]) {
        const label = n.type === 'if' ? (port === 'true' ? '✅ true output' : '❌ false output')
          : n.type === 'switch' ? (port === 'fallback' ? '↪ fallback (no rule matched)' : `Rule ${port.slice(1)}${n.params['v' + port.slice(1)] ? ` = "${n.params['v' + port.slice(1)]}"` : ' (empty)'}`)
          : 'Output';
        const body = !state.result ? h('div', { class: 'empty' }, 'Press Run to see the result.')
          : !io ? h('div', { class: 'empty' }, 'This node did not run.')
          : dataTable(io.out[port] || []);
        outs.push(section(label + (io && io.out[port] ? ` (${io.out[port].length})` : ''), body));
      }
    }

    inspectorBox.replaceChildren(...[
      h('div', { class: 'insp-head' }, h('strong', {}, `${I.icon} ${I.title} node`), h('span', { class: 'muted' }, ' · ' + I.summary)),
      err ? h('div', { class: 'fb bad' }, '⚠ ' + err) : null,
      n.type === 'http' && state.result ? h('ul', { class: 'reqs' }, state.result.http.filter((c) => c.node === n.id).map((c) =>
        h('li', {}, h('code', {}, `${c.method} ${c.url}`), ' → ', h('strong', { class: c.status >= 200 && c.status < 300 ? 'ok' : 'bad' }, `${c.status || ''} ${c.statusText}`)))) : null,
      n.type === 'ai' && state.result ? h('ul', { class: 'reqs' }, state.result.ai.filter((a) => a.node === n.id).slice(0, 5).map((a) =>
        h('li', {}, 'The AI read: ', h('code', {}, `"${a.prompt.slice(0, 80)}"`), ' → ', h('strong', { class: a.madeUp ? 'bad' : 'ok' }, `"${a.output.slice(0, 90)}"`), a.madeUp ? ' (made up!)' : ''))) : null,
      h('div', { class: 'insp-grid' },
        section(`Input${io ? ` (${io.in.length})` : ''}`, input),
        outs),
    ].filter(Boolean));
  }

  /* ---------- edges and item animation ---------- */
  function portPos(nodeId, kind, port, cr) {
    const sel = `.port.${kind}[data-node="${nodeId}"]` + (kind === 'out' ? `[data-port="${port}"]` : '');
    const p = canvas.querySelector(sel);
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top };
  }

  function curve(a, b) {
    const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
    return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
  }

  function drawEdges(animate) {
    if (!svg) return;
    svg.replaceChildren();
    const cr = canvas.getBoundingClientRect();
    const flows = [];
    for (const e of state.wf.edges) {
      const a = portPos(e.from, 'out', e.port, cr);
      const b = portPos(e.to, 'in', null, cr);
      if (!a || !b) continue;
      const d = curve(a, b);
      const color = e.port === 'true' ? '#3ddc97' : e.port === 'false' ? '#ff6b6b' : e.port === 'fallback' ? '#c39bff' : /^r\d$/.test(e.port) ? '#7cc4ff' : '#9aa4b2';
      const visible = svgEl('path', { d, class: 'edge', stroke: color });
      svg.append(visible);
      const hit = svgEl('path', { d, class: 'edge-hit' });
      hit.addEventListener('click', () => removeEdge(e));
      svg.append(hit);
      if (state.result) {
        const c = state.result.edgeCounts[NQ.edgeKey(e)];
        if (c !== undefined) {
          const t = svgEl('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 8, class: 'edge-label', 'text-anchor': 'middle' });
          t.textContent = c === 1 ? '1 item' : `${c} items`;
          svg.append(t);
          if (animate && c > 0) flows.push({ path: visible, count: c });
        }
      }
    }
    if (flows.length) animateDots(flows);
  }

  function animateDots(flows) {
    const dots = [];
    for (const f of flows) {
      let len = 0;
      try { len = f.path.getTotalLength(); } catch (e) { continue; }
      for (let k = 0; k < Math.min(f.count, 6); k++) {
        const circle = svgEl('circle', { r: 5, class: 'dot-item', opacity: 0 });
        svg.append(circle);
        dots.push({ circle, path: f.path, len, delay: k * 170 });
      }
    }
    const DURATION = 900;
    const t0 = performance.now();
    (function tick(now) {
      const t = now - t0;
      let alive = false;
      for (const d of dots) {
        if (!d.path.isConnected) continue;
        const p = (t - d.delay) / DURATION;
        if (p >= 1) { d.circle.remove(); continue; }
        alive = true;
        if (p < 0) continue;
        try {
          const pt = d.path.getPointAtLength(d.len * p);
          d.circle.setAttribute('cx', pt.x);
          d.circle.setAttribute('cy', pt.y);
          d.circle.setAttribute('opacity', 1);
        } catch (e) { d.circle.remove(); }
      }
      if (alive) requestAnimationFrame(tick);
    })(t0);
  }

  /* ---------- pointer interactions ---------- */
  canvas.addEventListener('pointerdown', (ev) => {
    const out = ev.target.closest('.port.out');
    if (out) {
      ev.preventDefault();
      state.mode = { type: 'connect', from: out.dataset.node, port: out.dataset.port };
      document.body.classList.add('dragging');
      return;
    }
    const head = ev.target.closest('.node-head');
    if (head && !ev.target.closest('button')) {
      ev.preventDefault();
      const div = head.parentElement;
      const r = div.getBoundingClientRect();
      state.mode = { type: 'move', id: div.dataset.id, dx: ev.clientX - r.left, dy: ev.clientY - r.top, sx: ev.clientX, sy: ev.clientY, moved: false };
      document.body.classList.add('dragging');
    }
  });

  window.addEventListener('pointermove', (ev) => {
    const m = state.mode;
    if (!m) return;
    const cr = canvas.getBoundingClientRect();
    if (m.type === 'move') {
      if (Math.abs(ev.clientX - m.sx) + Math.abs(ev.clientY - m.sy) > 4) m.moved = true;
      const n = node(m.id);
      const div = canvas.querySelector(`.node[data-id="${m.id}"]`);
      if (!n || !div) return;
      n.x = clamp(ev.clientX - cr.left - m.dx, 0, Math.max(0, cr.width - div.offsetWidth));
      n.y = clamp(ev.clientY - cr.top - m.dy, 0, Math.max(0, cr.height - div.offsetHeight));
      div.style.left = n.x + 'px';
      div.style.top = n.y + 'px';
      drawEdges();
    } else {
      drawEdges();
      const a = portPos(m.from, 'out', m.port, cr);
      if (a) svg.append(svgEl('path', { d: curve(a, { x: ev.clientX - cr.left, y: ev.clientY - cr.top }), class: 'edge temp' }));
    }
  });

  window.addEventListener('pointerup', (ev) => {
    const m = state.mode;
    state.mode = null;
    // find the drop target while Nody is still see-through, then bring him back
    const t = m && m.type === 'connect' ? document.elementFromPoint(ev.clientX, ev.clientY) : null;
    document.body.classList.remove('dragging');
    if (!m) return;
    if (m.type === 'move') {
      // a press on the title bar without dragging selects the node for inspection
      if (!m.moved) selectNode(m.id);
      return;
    }
    const target = t && t.closest ? t.closest('.node') : null;
    if (target) connect(m.from, m.port, target.dataset.id);
    else drawEdges();
  });

  window.addEventListener('resize', () => drawEdges());

  /* ---------- running and results ---------- */
  function clearResults() {
    resultsBox.replaceChildren();
  }

  function runWorkflow() {
    const L = level();
    if (state.wf.nodes.length === 1) {
      showResults(null, { ok: false, notes: ['Add some nodes and connect them to the trigger first.'] });
      return;
    }
    if (L.puzzle === 'predict' && !state.predict) {
      showResults(null, { ok: false, notes: ['Make your prediction on the left first, then watch it run.'] });
      return;
    }
    const res = NQ.run(state.wf, L.trigger.items);
    state.result = res;
    state.verdict = NQ.check(L, res);
    state.explain = state.verdict.ok ? { key: 'explain:' + Date.now(), steps: NQ.explainSteps(state.wf, res, L), i: 0 } : null;
    if (state.explain && !state.explain.steps.length) state.explain = null;
    state.inspected = new Set();
    for (const c of res.http) state.events.add('http:' + c.status);
    if (res.ai.some((a) => a.madeUp)) state.events.add('ai:madeup');
    if (res.ai.some((a) => a.blind)) state.events.add('ai:blind');
    drawEdges(true);
    NQ.sfx(state.verdict.ok ? 'run' : 'bad');
    if (state.verdict.ok && L.tier === 'arena' && !state.arenaDone) arenaWin(L);
    else if (state.verdict.ok && L.kind === 'practice' && L.tier !== 'arena' && !L.predict && !state.solved.includes(L.id)) {
      state.solved.push(L.id);
      saveSolved();
      NQ.sfx('win'); NQ.confetti(true);
      renderLevelBar();
    }
    showResults(res, state.verdict);
    renderInspector();
    refreshCoach();
  }

  function sinkBox(title, items, render) {
    return h('div', { class: 'sink' }, h('h4', {}, `${title} (${items.length})`),
      items.length ? h('ul', {}, items.map((it) => h('li', {}, render(it)))) : h('div', { class: 'empty' }, 'Nothing arrived here.'));
  }

  function showResults(res, verdict) {
    const L = level();
    const next = LEVELS[state.index + 1];
    if (L.predict && state.predict && res) {
      verdict = { ok: state.predict.ok, notes: [] };
    }
    const banner = h('div', { class: 'verdict ' + (verdict.ok ? 'win' : 'fail') },
      h('h3', {}, L.predict && state.predict && res ? (state.predict.ok ? '✅ You called it!' : '👀 Here is what really happened') : verdict.ok ? '✅ It works!' : '❌ Not quite yet'),
      verdict.ok
        ? h('div', {}, L.kind === 'lesson' ? 'Your workflow does exactly what the goal asks. Nody explains what happened, then follow the steps on the left.' : 'Your workflow does exactly what the goal asks.')
        : h('ul', {}, verdict.notes.map((n) => h('li', {}, sx(n)))),
      res && res.warnings.length ? h('ul', { class: 'warn' }, res.warnings.map((w) => h('li', {}, '⚠ ' + w))) : null,
      verdict.ok && L.tier === 'arena' && state.arenaResult
        ? h('div', { class: 'arena-win' }, h('div', { class: 'big-stars' }, '★'.repeat(state.arenaResult.stars) + '☆'.repeat(3 - state.arenaResult.stars)),
          h('div', {}, `Solved in ${fmt(state.arenaResult.secs)}${state.hintUsed ? ' (hint used, max 2 stars)' : ''}.`),
          L.daily ? h('div', { class: 'muted' }, 'Come back tomorrow for a new daily challenge.')
            : h('button', { type: 'button', class: 'run next', onclick: () => loadLevel(state.index) }, 'New random challenge →'))
        : null,
      verdict.ok && L.kind === 'practice' && L.tier !== 'arena' && !L.predict && next && !gate(next)
        ? h('button', { type: 'button', class: 'run next', onclick: () => loadLevel(state.index + 1) }, 'Next level →')
        : null,
      verdict.ok && L.tier === 'master' && next && gate(next)
        ? h('div', { class: 'arena-win' }, h('strong', {}, '🏆 Master Level cleared! '), 'The Arena and the Workshop are now unlocked.',
          h('button', { type: 'button', class: 'run next', onclick: () => loadLevel(state.index + 1) }, 'Enter the Arena →'))
        : null
    );
    const kids = [banner];
    if (res) {
      const types = L.allowed && L.allowed.length ? L.allowed : ['slack', 'sheets'];
      const show = (t, list) => types.includes(t) || list.length > 0;
      kids.push(h('div', { class: 'sinks' },
        show('slack', res.slack) ? sinkBox('💬 Slack messages', res.slack, (s) => s.text) : null,
        show('sheets', res.sheets) ? sinkBox('📊 Google Sheets rows', res.sheets, (r) => Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(', ')) : null,
        show('whatsapp', res.whatsapp) ? sinkBox('🟢 WhatsApp messages', res.whatsapp, (m) => `${m.to}: ${m.text}`) : null
      ));
    }
    resultsBox.replaceChildren(...kids);
  }

  /* ---------- what Master sees when a player asks a question ---------- */
  NQ.chatContext = function () {
    const L = level();
    const nodes = new Map(state.wf.nodes.map((n) => [n.id, n]));
    const name = (n) => (n ? INFO[n.type].title : '?');
    const ctx = {
      area: L.tier === 'pro' ? 'n8n Pro lesson (HTTP, APIs, money-making builds)' : L.tier === 'ai' ? 'AI Agents lesson (pretend AI in the game; real n8n uses an AI Agent with a chat model)'
        : L.puzzle === 'fix' ? 'Fix-it puzzle: the player must debug a broken workflow (guide them to find the bug, do not just hand over the answer)'
        : L.puzzle === 'predict' ? 'Predict-the-output puzzle (do NOT reveal the answer before they pick one; help them reason)'
        : L.tier === 'skills' ? 'More Skills lesson (Switch, Merge)' : L.kind === 'lesson' ? 'Academy lesson' : L.tier === 'master' ? 'Master level (puzzle)' : L.tier === 'arena' ? 'Arena challenge (puzzle)' : L.kind === 'workshop' ? 'Workshop' : 'Practice level (puzzle)',
      title: L.title, story: L.story, goal: L.goal,
    };
    if (L.kind === 'workshop') {
      return Object.assign(ctx, { flow: L.flow, costToRun: L.free, setupSteps: L.setup, honestNote: L.sell.honest,
        n8nNodes: L.workflow().nodes.map((x) => `${x.name} (${x.type.replace(/^.*\./, '')})`) });
    }
    if (L.real) ctx.inRealN8n = L.real;
    ctx.expressionStyle = realMode() ? 'real n8n: {{ $json.field }}' : 'game short form: {{field}}';
    if (L.apiKey) ctx.gameApi = { base: NQ.MOCK_API.base, pretendKey: NQ.MOCK_API.key, keyHeader: 'x-api-key' };
    ctx.incomingData = { from: L.trigger.label, items: L.trigger.items.slice(0, 6) };
    ctx.nodesAvailable = (L.allowed || []).map((t) => INFO[t].title);
    if (L.steps) {
      const c = coachCtx();
      const cur = L.steps.findIndex((s) => !s.done(c));
      ctx.currentStep = cur >= 0 ? `Step ${cur + 1} of ${L.steps.length}: ${L.steps[cur].text}` : 'All steps done';
    }
    ctx.canvas = {
      nodes: state.wf.nodes.map((n) => ({ node: name(n), settings: n.params })),
      connections: state.wf.edges.map((e) => `${name(nodes.get(e.from))} (${e.port}) -> ${name(nodes.get(e.to))}`),
    };
    if (state.verdict) ctx.lastRun = state.verdict.ok ? 'Worked: the goal is met.' : { failed: true, notes: state.verdict.notes };
    return ctx;
  };

  /* ---------- boot ---------- */
  // open a level by id (the Workflow Doctor links its findings to lessons)
  NQ.openLevel = (id) => { const i = LEVELS.findIndex((l) => l.id === id); if (i >= 0) loadLevel(i); };

  function loadLevel(i) {
    state.index = i;
    state.viewTrack = null;
    state.result = null;
    state.explain = null;
    state.warn = null;
    state.events = new Set();
    state.verdict = null;
    state.selectedId = null;
    state.inspected = new Set();
    state.acked = new Set();
    state.quiz = { i: 0, feedback: null }; state.quizIntro = false;
    state.hintUsed = false; state.arenaResult = null; state.predict = null;
    stopArena();
    const L = level();
    if (L.tier === 'arena') NQ.regenArena(L);
    const src = L.start
      ? JSON.parse(JSON.stringify(L.start))
      : { nodes: [{ id: 'trigger', type: 'trigger', x: 24, y: 170, params: {} }], edges: [] };
    src.nodes.forEach((n) => { n.params = n.params || {}; });
    state.wf = src;
    state.seq = 1 + src.nodes.reduce((m, n) => {
      const k = /^n(\d+)$/.exec(n.id);
      return k ? Math.max(m, Number(k[1])) : m;
    }, 0);

    const conceptOnly = L.build === false;
    boardEl.hidden = conceptOnly;
    layoutEl.classList.toggle('concept-only', conceptOnly);

    renderLevelBar();
    renderBrief();
    if (L.kind !== 'workshop') {
      renderPalette();
      renderCanvas();
      renderInspector();
    }
    clearResults();
    refreshCoach();
    if (L.tier === 'arena') startArena();
    paintSyntax();
    window.scrollTo({ top: 0 });
    // each level has its own address (/play/<id>): shareable links, and page views per level in analytics
    if (/^https?:$/.test(location.protocol)) {
      const path = '/play/' + L.id;
      if (location.pathname !== path) history.replaceState(null, '', path);
    }
  }

  function setupGlossary() {
    const dlg = document.getElementById('glossary');
    const list = document.getElementById('glossaryList');
    list.replaceChildren(...NQ.GLOSSARY.map(([term, text]) => h('div', { class: 'term' }, h('dt', {}, term), h('dd', {}, text))));
    document.getElementById('glossaryBtn').addEventListener('click', () => {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', 'open');
    });
    document.getElementById('glossaryClose').addEventListener('click', () => {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    });
  }

  canvas.addEventListener('click', (ev) => {
    // clicking the body of a node (not a control) also inspects it
    const nd = ev.target.closest('.node');
    if (!nd || ev.target.closest('button, input, select, .port, .node-head')) return;
    selectNode(nd.dataset.id);
  });

  document.getElementById('runBtn').addEventListener('click', runWorkflow);
  document.getElementById('clearBtn').addEventListener('click', () => loadLevel(state.index));
  document.getElementById('resetProgress').addEventListener('click', () => {
    if (!window.confirm('Reset all progress?')) return;
    state.solved = [];
    saveSolved();
    loadLevel(0);
  });

  setupGlossary();
  setupMenus();

  /* ---------- Help and Settings menus in the top bar ---------- */
  function setupMenus() {
    const all = () => document.querySelectorAll('.top details.menu');
    const closeAll = (except) => all().forEach((d) => { if (d !== except) d.open = false; });
    // one menu open at a time (the track picker is rebuilt on render, so listen on the header)
    const sync = () => topBarEl.classList.toggle('menu-open', [...all()].some((d) => d.open));
    topBarEl.addEventListener('toggle', (e) => {
      if (e.target.matches && e.target.matches('details.menu') && e.target.open) { closeAll(e.target); dismissHint(); }
      sync();
    }, true);
    // close the other menus straight away (toggle events arrive a moment later)
    document.addEventListener('click', (e) => closeAll(e.target.closest('details.menu')));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = [...all()].find((d) => d.open);
      if (open) { open.open = false; open.querySelector('summary').focus(); e.stopImmediatePropagation(); } // don't also leave full view
    });
    // actions close their menu; on/off switches stay open so you can see the new state
    topBarEl.addEventListener('click', (e) => {
      const item = e.target.closest('.menu-item');
      if (item && !item.classList.contains('toggle')) { const d = item.closest('details'); if (d) d.open = false; }
    });
  }

  /* ---------- a one-time pointer to the menus for new players ---------- */
  const HINT_KEY = 'nq-menu-hint';
  let hintEl = null;
  function dismissHint() {
    if (hintEl) { hintEl.remove(); hintEl = null; }
    document.body.classList.remove('menu-hint-open'); // Nody's bubble comes back
    try { localStorage.setItem(HINT_KEY, '1'); } catch (e) { /* no storage */ }
  }
  function menuHint() {
    let seen = false;
    try { seen = localStorage.getItem(HINT_KEY) === '1'; } catch (e) { /* no storage */ }
    if (seen || hintEl) return;
    hintEl = h('div', { class: 'menu-hint', role: 'note' },
      h('p', {}, h('strong', {}, 'New here? '), 'The ', h('strong', {}, 'level button'), ' at the top opens every track and level. ‹ › step back and forward.'),
      h('p', {}, '❓ Help has the Workflow Doctor, the n8n guide and the glossary. ⚙ Settings has sound effects and expression style.'),
      h('div', { class: 'guide-actions' }, h('button', { type: 'button', class: 'run', onclick: dismissHint }, 'Got it')));
    topBarEl.after(hintEl); // right under the header, so on phones it sits in the page instead of over it
    document.body.classList.add('menu-hint-open'); // one card at a time: Nody waits until the hint is dismissed
  }

  /* ---------- sound toggle and full view ---------- */
  const sfxBtn = document.getElementById('sfxBtn');
  const paintSfx = () => { sfxBtn.querySelector('.state').textContent = NQ.sfxEnabled() ? 'On' : 'Off'; };
  sfxBtn.addEventListener('click', () => { NQ.setSfx(!NQ.sfxEnabled()); paintSfx(); NQ.sfx('pop'); });
  paintSfx();

  const fullBtn = document.getElementById('fullBtn');
  // full view pins the header, so the pinned panels must start below it
  const topBar = topBarEl;
  function syncStickyTop() {
    const pinned = document.body.classList.contains('full-view');
    document.documentElement.style.setProperty('--head-h', topBar.offsetHeight + 'px');
    document.documentElement.style.setProperty('--sticky-top', pinned ? topBar.offsetHeight + 'px' : '0px');
  }
  new ResizeObserver(syncStickyTop).observe(topBar);
  function setFull(on) {
    document.body.classList.toggle('full-view', on);
    syncStickyTop();
    fullBtn.textContent = on ? '⤢' : '⛶';
    fullBtn.title = on ? 'Exit full view (Esc)' : 'Full view (F)';
    fullBtn.setAttribute('aria-label', on ? 'Exit full view' : 'Full view');
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  fullBtn.addEventListener('click', () => setFull(!document.body.classList.contains('full-view')));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('full-view')) setFull(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.key === 'f' || e.key === 'F') setFull(!document.body.classList.contains('full-view'));
    if (e.key === 'Escape' && document.body.classList.contains('full-view')) setFull(false);
  });
  setupCert();
  (function intro() {
    const el = document.getElementById('intro');
    const logo = el.querySelector('.big-logo');
    if (logo) logo.replaceWith(NQ.nody('huge', 'intro'));
    let seen = false;
    try { seen = sessionStorage.getItem('nq-intro') === '1'; } catch (e) { /* no storage */ }
    const go = () => { el.hidden = true; try { sessionStorage.setItem('nq-intro', '1'); } catch (e) { /* no storage */ } NQ.sfx('pop'); menuHint(); };
    document.getElementById('introGo').addEventListener('click', go);
    document.addEventListener('keydown', (e) => { if (!el.hidden && e.key === 'Enter') go(); });
    document.getElementById('replayIntro').addEventListener('click', () => {
      document.getElementById('introGo').textContent = state.solved.length ? 'Continue' : 'Start';
      el.hidden = false;
    });
    if (seen) { menuHint(); return; }
    el.hidden = false;
    const hasProgress = state.solved.length > 0;
    if (hasProgress) document.getElementById('introGo').textContent = 'Continue';
  })();
  // phones: a friendly "best on a computer" screen, with a way to play anyway
  try { if (sessionStorage.getItem('nq-mobile-ok') === '1') document.body.classList.add('mobile-ok'); } catch (e) { /* no storage */ }
  const playAnyway = document.getElementById('playAnyway');
  if (playAnyway) playAnyway.addEventListener('click', () => {
    document.body.classList.add('mobile-ok');
    try { sessionStorage.setItem('nq-mobile-ok', '1'); } catch (e) { /* no storage */ }
    loadLevel(state.index);
  });
  const copyLink = document.getElementById('copyLink');
  if (copyLink) copyLink.addEventListener('click', (e) => copyText(location.origin && location.origin !== 'null' ? location.origin + '/' : location.href, e.target));
  window.addEventListener('resize', () => { guide.key = null; refreshCoach(); });
  const syntaxBtn = document.getElementById('syntaxBtn');
  if (syntaxBtn) syntaxBtn.addEventListener('click', () => setSyntax(realMode() ? 'game' : 'real'));
  let start = 0;
  while (start < LEVELS.length - 1 && isCore(LEVELS[start]) && state.solved.includes(LEVELS[start].id)) start++;
  const linked = /^\/play\/([\w-]+)/.exec(location.pathname);
  if (linked) {
    const i = LEVELS.findIndex((l) => l.id === linked[1]);
    if (i >= 0 && isUnlocked(i)) start = i;
  }
  loadLevel(start);
})();
