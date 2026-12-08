/* Nody Quest Arena: endless generated challenges. The expected result is computed
   by running a reference workflow, so every challenge is guaranteed solvable. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const NAMES = ['Asha', 'Ravi', 'Meera', 'Kiran', 'Neha', 'Omar', 'Zoya', 'Dev', 'Isha', 'Arjun', 'Tara', 'Nikhil', 'Sana', 'Vikram'];
  const CITIES = ['Hubli', 'Pune', 'Mumbai', 'Delhi', 'Goa', 'Mysuru'];
  const TICKETS = ['Site is down', 'Typo on page', 'Cannot log in', 'Payment failing', 'Slow dashboard', 'Feature idea', 'Email bounced', 'Broken link'];
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const shuffle = (r, a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const trig = () => ({ id: 'trigger', type: 'trigger' });
  const edge = (from, port, to) => ({ from, port, to });

  const T = [
    function threshold(r) {
      const th = pick(r, [500, 800, 1000, 1500, 2000]);
      const op = pick(r, ['>', '>=']);
      const names = shuffle(r, NAMES).slice(0, int(r, 6, 8));
      const items = names.map((n, i) => ({ id: i + 1, customer: n, amount: i === 0 ? th : int(r, 2, 40) * 100 }));
      const word = op === '>' ? 'MORE than' : 'at least';
      return {
        title: 'Order Sorter', fields: ['customer', 'amount'],
        story: 'A shop wants big orders celebrated and small ones filed away.',
        goal: `Orders worth ${word} ${th} go to Slack. All other orders go to Google Sheets.`,
        hint: `IF amount ${op} ${th}. TRUE → Slack, FALSE → Google Sheets.`,
        label: 'Shop: new orders', items,
        allowed: ['if', 'slack', 'sheets'],
        solution: {
          nodes: [trig(), { id: 'a', type: 'if', params: { field: 'amount', op, value: String(th) } },
            { id: 'b', type: 'slack', params: { message: '' } }, { id: 'c', type: 'sheets', params: {} }],
          edges: [edge('trigger', 'out', 'a'), edge('a', 'true', 'b'), edge('a', 'false', 'c')],
        },
      };
    },
    function hotLeads(r) {
      const th = pick(r, [40, 50, 60, 70]);
      const names = shuffle(r, NAMES).slice(0, int(r, 6, 8));
      const items = names.map((n, i) => ({ id: i + 1, name: n, score: i === 1 ? th : int(r, 10, 99) }));
      return {
        title: 'Hot Lead Alert', fields: ['name', 'score'],
        story: 'Sales only wants a ping for leads that are ready to buy.',
        goal: `Leads with score ${th} or more: add tag = hot and send Slack: Hot lead: <name> [hot]. All other leads go to Google Sheets.`,
        hint: `IF score >= ${th}. TRUE → Edit Fields (tag = hot) → Slack with Hot lead: {{name}} [{{tag}}]. FALSE → Sheets.`,
        label: 'Form: scored leads', items,
        allowed: ['if', 'set', 'slack', 'sheets'],
        solution: {
          nodes: [trig(), { id: 'a', type: 'if', params: { field: 'score', op: '>=', value: String(th) } },
            { id: 'b', type: 'set', params: { field: 'tag', value: 'hot' } },
            { id: 'c', type: 'slack', params: { message: 'Hot lead: {{name}} [{{tag}}]' } }, { id: 'd', type: 'sheets', params: {} }],
          edges: [edge('trigger', 'out', 'a'), edge('a', 'true', 'b'), edge('b', 'out', 'c'), edge('a', 'false', 'd')],
        },
      };
    },
    function localGreeter(r) {
      const city = pick(r, CITIES);
      const names = shuffle(r, NAMES).slice(0, int(r, 6, 8));
      const items = names.map((n, i) => ({ id: i + 1, name: n, city: i < 2 ? city : pick(r, CITIES) }));
      return {
        title: 'Local Greeter', fields: ['name', 'city'],
        story: 'Customers from your home city deserve a personal welcome. Everyone else joins the waitlist.',
        goal: `City = ${city}: Slack message Welcome, <name>! Everyone else: add status = waitlist and save to Google Sheets.`,
        hint: `IF city = ${city}. TRUE → Slack (Welcome, {{name}}!). FALSE → Edit Fields (status = waitlist) → Sheets.`,
        label: 'Website: new signups', items,
        allowed: ['if', 'set', 'slack', 'sheets'],
        solution: {
          nodes: [trig(), { id: 'a', type: 'if', params: { field: 'city', op: '=', value: city } },
            { id: 'b', type: 'slack', params: { message: 'Welcome, {{name}}!' } },
            { id: 'c', type: 'set', params: { field: 'status', value: 'waitlist' } }, { id: 'd', type: 'sheets', params: {} }],
          edges: [edge('trigger', 'out', 'a'), edge('a', 'true', 'b'), edge('a', 'false', 'c'), edge('c', 'out', 'd')],
        },
      };
    },
    function triage(r) {
      const titles = shuffle(r, TICKETS).slice(0, int(r, 6, 8));
      const base = ['high', 'high', 'medium', 'medium', 'low'];
      const prios = shuffle(r, base.concat(Array.from({ length: titles.length - base.length }, () => pick(r, ['high', 'medium', 'low']))));
      const items = titles.map((t, i) => ({ id: i + 1, title: t, priority: prios[i] }));
      return {
        title: 'Mini Triage', fields: ['title', 'priority'],
        story: 'The helpdesk needs sorting before the morning stand-up.',
        goal: 'High priority: Slack message URGENT: <title>. Medium priority: add status = review and save to Google Sheets. Low priority: ignore.',
        hint: 'IF priority = high → Slack. FALSE → IF priority = medium → Edit Fields (status = review) → Sheets.',
        label: 'Helpdesk: new tickets', items,
        allowed: ['if', 'set', 'slack', 'sheets'],
        solution: {
          nodes: [trig(), { id: 'a', type: 'if', params: { field: 'priority', op: '=', value: 'high' } },
            { id: 'b', type: 'slack', params: { message: 'URGENT: {{title}}' } },
            { id: 'c', type: 'if', params: { field: 'priority', op: '=', value: 'medium' } },
            { id: 'd', type: 'set', params: { field: 'status', value: 'review' } }, { id: 'e', type: 'sheets', params: {} }],
          edges: [edge('trigger', 'out', 'a'), edge('a', 'true', 'b'), edge('a', 'false', 'c'), edge('c', 'true', 'd'), edge('d', 'out', 'e')],
        },
      };
    },
  ];

  // Derive what the checker should expect by running the reference solution.
  function deriveExpect(trigger, solution, fields) {
    const wf = { nodes: solution.nodes.map((n) => ({ params: {}, ...n })), edges: solution.edges };
    const res = NQ.run(wf, trigger.items);
    const ex = {};
    const hasMsg = solution.nodes.some((n) => n.type === 'slack' && n.params.message);
    if (solution.nodes.some((n) => n.type === 'slack')) {
      if (hasMsg) ex.slackMessages = res.slack.map((s) => s.text); else ex.slackIds = res.slack.map((s) => s.id);
    }
    if (solution.nodes.some((n) => n.type === 'sheets')) {
      ex.sheetsIds = res.sheets.map((r) => r.id);
      const byId = {};
      for (const row of res.sheets) {
        const added = {};
        for (const [k, v] of Object.entries(row)) if (!fields.includes(k) && k !== 'id') added[k] = v;
        if (Object.keys(added).length) byId[row.id] = added;
      }
      if (Object.keys(byId).length) ex.sheetsById = byId;
    }
    return ex;
  }

  NQ.arenaGen = function arenaGen(seed, templateIndex) {
    const r = rng(seed);
    const idx = (templateIndex === undefined ? Math.floor(r() * T.length) : templateIndex) % T.length;
    const t = T[idx](r);
    const trigger = { label: t.label, items: t.items };
    return {
      title: t.title, story: t.story, goal: t.goal, hint: t.hint,
      learnTitle: 'Arena rules', learn: 'Random data every time, a timer, and stars. Faster and tidier workflows earn more stars.',
      allowed: t.allowed, fields: t.fields, trigger, solution: t.solution,
      expect: deriveExpect(trigger, t.solution, t.fields),
      seed, nodeBudget: t.solution.nodes.length,
    };
  };
  NQ.ARENA_TEMPLATES = T.length;
  NQ.dailySeed = (d) => { const x = d || new Date(); return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate(); };
  NQ.starsFor = (seconds, nodeCount, budget) => {
    let s = seconds <= 120 ? 3 : seconds <= 240 ? 2 : 1;
    if (nodeCount > budget + 1) s = Math.min(s, 2);
    return s;
  };

  const ARENA = [
    { id: 'arena-daily', title: 'Daily Challenge', kind: 'practice', tier: 'arena', daily: true },
    { id: 'arena-random', title: 'Random Challenge', kind: 'practice', tier: 'arena', daily: false },
  ];
  NQ.regenArena = function (L) {
    const seed = L.daily ? NQ.dailySeed() : (Date.now() % 100000000);
    Object.assign(L, NQ.arenaGen(seed, L.daily ? seed % NQ.ARENA_TEMPLATES : undefined));
  };
  ARENA.forEach(NQ.regenArena);
  NQ.LEVELS.push(...ARENA);
  if (typeof module !== 'undefined' && module.exports) module.exports = ARENA;
})();
