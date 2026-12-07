/* Ask Master: a floating chat for doubts about the current lesson or workflow.
   Talks to /api/ask on the same site, which holds the AI key (see api/ask.js). */
(function () {
  'use strict';
  const NQ = (window.NQ = window.NQ || {});
  const ENDPOINT = NQ.ASK_URL || '/api/ask';
  const SUGGESTIONS = ['Explain this step to me', "Why didn't my workflow work?", 'How do I import this into n8n?'];

  const history = []; // { role: 'user' | 'master', text }
  let busy = false;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  // safe formatting: **bold** only, everything else stays plain text
  function format(text) {
    const frag = document.createDocumentFragment();
    String(text).split('\n').forEach((line, i) => {
      if (i) frag.append(document.createElement('br'));
      line.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
        if (/^\*\*[^*]+\*\*$/.test(part)) frag.append(el('strong', null, part.slice(2, -2)));
        else if (part) frag.append(document.createTextNode(part));
      });
    });
    return frag;
  }

  const button = el('button', 'ask-fab');
  button.type = 'button';
  button.title = 'Ask Master a question';
  button.innerHTML = '<span class="ask-fab-icon" aria-hidden="true">?</span><span>Ask Master</span>';

  const panel = el('section', 'ask-panel');
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Ask Master');
  const head = el('div', 'ask-head');
  const title = el('div', 'ask-title');
  title.append(el('strong', null, 'Master'), el('span', 'ask-sub', 'Ask anything about this lesson or your workflow'));
  const close = el('button', 'ask-close', '×');
  close.type = 'button';
  close.title = 'Close';
  head.append(title, close);

  const log = el('div', 'ask-log');
  log.setAttribute('aria-live', 'polite');
  const chips = el('div', 'ask-chips');
  for (const s of SUGGESTIONS) {
    const c = el('button', 'ask-chip', s);
    c.type = 'button';
    c.addEventListener('click', () => send(s));
    chips.append(c);
  }
  const form = el('form', 'ask-form');
  const input = el('textarea', 'ask-input');
  input.rows = 2;
  input.maxLength = 500;
  input.placeholder = 'Type your doubt… (Enter to send)';
  const go = el('button', 'run ask-send', 'Send');
  go.type = 'submit';
  form.append(input, go);
  panel.append(head, log, chips, form);
  document.body.append(button, panel);

  /* When Master can't answer (free quota used up, or offline), answer from the game's own guidebook. */
  function guidebook(question) {
    const q = ' ' + String(question).toLowerCase().replace(/[^a-z0-9{} ]+/g, ' ') + ' ';
    const found = [];
    const info = NQ.NODE_INFO || {};
    const nodeWords = { trigger: ['trigger', 'doorbell', 'start'], if: [' if ', 'condition', 'true', 'false', 'branch', 'bouncer'],
      set: ['edit fields', ' set ', 'stamp', 'sticky'], slack: ['slack', 'message'], sheets: ['sheet', 'spreadsheet', 'row'] };
    for (const [type, words] of Object.entries(nodeWords)) {
      const I = info[type];
      if (I && words.some((w) => q.includes(w))) found.push(`**${I.title}**: ${I.summary} ${I.analogy}`);
    }
    for (const [term, meaning] of NQ.GLOSSARY || []) {
      const t = term.toLowerCase().split(' / ')[0];
      if (q.includes(' ' + t) && !found.some((f) => f.toLowerCase().includes(`**${t}**`))) found.push(`**${term}**: ${meaning}`);
      if (found.length >= 3) break;
    }
    const ctx = NQ.chatContext ? NQ.chatContext() : {};
    const lines = [];
    if (found.length) lines.push("From the guidebook:", ...found.slice(0, 3));
    if (ctx.lastRun && ctx.lastRun.failed && /why|wrong|work|fail|error|fix/.test(q)) {
      lines.push('Your last run said: ' + ctx.lastRun.notes.join(' '));
    }
    if (ctx.currentStep && ctx.currentStep !== 'All steps done') lines.push('Where you are: ' + ctx.currentStep.replace(/\*\*/g, ''));
    if (!lines.length) lines.push('Try the 📖 Glossary at the top, or click a node\'s title bar to see what went in and out of it.');
    return lines.join('\n');
  }

  function bubble(role, text) {
    const b = el('div', 'ask-msg ' + role);
    b.append(format(text));
    log.append(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }
  bubble('master', "Hello, I'm Master. Stuck on a step, or not sure why your workflow did what it did? Ask me. I only answer questions about the quest.");

  function open(on) {
    panel.hidden = !on;
    button.classList.toggle('open', on);
    if (on) {
      input.focus();
      if (location.protocol === 'file:' && !NQ.ASK_URL && !panel.dataset.warned) {
        panel.dataset.warned = '1';
        bubble('note', 'Master answers once the game is online (for example at nodyquest.tushitaudi.com). Opened as a file on your computer, there is no server to ask.');
      }
    }
  }
  button.addEventListener('click', () => open(panel.hidden));
  close.addEventListener('click', () => open(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) open(false); });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });

  // other parts of the game can ask Master a question for the player ("Ask Master about this step")
  NQ.askMaster = function (question) {
    open(true);
    send(question);
  };

  async function send(raw) {
    const question = String(raw || '').trim();
    if (!question || busy) return;
    busy = true;
    go.disabled = true;
    chips.hidden = true;
    input.value = '';
    bubble('user', question);
    const thinking = bubble('master thinking', 'Master is thinking…');
    try {
      const r = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history: history.slice(-6), context: NQ.chatContext ? NQ.chatContext() : {} }),
      });
      const data = await r.json().catch(() => ({}));
      thinking.remove();
      if (r.ok && data.answer) {
        bubble('master', data.answer);
        history.push({ role: 'user', text: question }, { role: 'master', text: data.answer });
      } else {
        bubble('note', data.error || 'Master could not answer just now. Please try again.');
        if (data.resting || r.status >= 500) bubble('master', guidebook(question));
      }
    } catch (err) {
      thinking.remove();
      bubble('note', 'Master could not be reached, so here is what the guidebook says.');
      bubble('master', guidebook(question));
    } finally {
      busy = false;
      go.disabled = false;
      input.focus();
    }
  }
})();
