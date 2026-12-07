/* Ask Master: a floating chat for doubts about the current lesson or workflow.
   Talks to /api/ask on the same site, which holds the AI key (see api/ask.js). */
(function () {
  'use strict';
  const NQ = (window.NQ = window.NQ || {});
  const ENDPOINT = NQ.ASK_URL || '/api/ask';
  const SUGGESTIONS = ['Explain this step to me', "Why didn't my workflow work?", 'What does an IF node do?'];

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
      }
    } catch (err) {
      thinking.remove();
      bubble('note', 'Master could not be reached. Check your internet connection and try again.');
    } finally {
      busy = false;
      go.disabled = false;
      input.focus();
    }
  }
})();
