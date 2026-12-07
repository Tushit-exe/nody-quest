/* Node Quest levels. Each level ships with a reference solution that the tests verify. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const orders = [
    { id: 1, customer: 'Asha', amount: 450 },
    { id: 2, customer: 'Ravi', amount: 2200 },
    { id: 3, customer: 'Meera', amount: 1500 },
    { id: 4, customer: 'Kiran', amount: 999 },
    { id: 5, customer: 'Neha', amount: 1000 },
  ];

  const PRACTICE = [
    {
      id: 'big-spenders',
      title: 'Big Spenders Only',
      story: 'Slack is getting noisy. Your boss only wants to hear about large orders.',
      goal: 'Send only orders worth MORE than 1000 to Slack. (Exactly 1000 does not count.)',
      learnTitle: 'The IF node',
      learn: 'An IF node checks a rule on each item and splits them into two outputs: true and false. Only the line you connect carries items onward.',
      hint: 'Use IF with field = amount, operator > and value 1000. Connect the TRUE output to Slack.',
      allowed: ['if', 'slack'],
      fields: ['customer', 'amount'],
      trigger: { label: 'Webhook: new orders', items: orders },
      expect: { slackIds: [2, 3] },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'amount', op: '>', value: '1000' } },
          { id: 'b', type: 'slack', params: { message: '' } },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
        ],
      },
    },
    {
      id: 'two-roads',
      title: 'Two Roads',
      story: 'Orders of 1000 or more are VIP: alert the team. Everything else should just be logged quietly.',
      goal: 'VIP orders (1000 or more) go to Slack. All other orders go to Google Sheets.',
      learnTitle: 'Branching',
      learn: 'Both IF outputs can be used at once. True items take one path, false items take the other, so nothing gets lost.',
      hint: 'IF amount >= 1000. TRUE goes to Slack and FALSE goes to Google Sheets.',
      allowed: ['if', 'slack', 'sheets'],
      fields: ['customer', 'amount'],
      trigger: { label: 'Webhook: new orders', items: orders },
      expect: { slackIds: [2, 3, 5], sheetsIds: [1, 4] },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'amount', op: '>=', value: '1000' } },
          { id: 'b', type: 'slack', params: { message: '' } },
          { id: 'c', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
          { from: 'a', port: 'false', to: 'c' },
        ],
      },
    },
    {
      id: 'stamp-it',
      title: 'Stamp It',
      story: 'Your accountant wants every payment in the sheet marked as paid.',
      goal: 'Add a field called status with the value paid to every payment, then save them to Google Sheets.',
      learnTitle: 'Edit Fields (Set)',
      learn: 'Real data is rarely in the shape you need. An Edit Fields node adds or changes values on every item as it passes through.',
      hint: 'Edit Fields: field = status, value = paid. Then connect it to Google Sheets.',
      allowed: ['set', 'sheets'],
      fields: ['customer', 'amount'],
      trigger: {
        label: 'Webhook: payments received',
        items: [
          { id: 1, customer: 'Asha', amount: 450 },
          { id: 2, customer: 'Ravi', amount: 2200 },
          { id: 3, customer: 'Meera', amount: 1500 },
        ],
      },
      expect: { sheetsIds: [1, 2, 3], sheetsFields: { status: 'paid' } },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'set', params: { field: 'status', value: 'paid' } },
          { id: 'b', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'out', to: 'b' },
        ],
      },
    },
    {
      id: 'say-it-nicely',
      title: 'Say It Nicely',
      story: 'Raw data in Slack is ugly. You want clean messages, and only for leads from your home city.',
      goal: 'For leads from Hubli only, send this exact Slack message: New lead: Asha (Hubli)',
      learnTitle: 'Expressions',
      learn: "Double curly braces pull values from the current item. Writing {{name}} inserts that item's name. This is how n8n personalises messages, emails and records.",
      hint: 'IF city = Hubli (TRUE to Slack). Slack message: New lead: {{name}} ({{city}})',
      allowed: ['if', 'slack'],
      fields: ['name', 'city'],
      trigger: {
        label: 'Form: new leads',
        items: [
          { id: 1, name: 'Asha', city: 'Hubli' },
          { id: 2, name: 'Ravi', city: 'Pune' },
          { id: 3, name: 'Meera', city: 'Hubli' },
          { id: 4, name: 'Kiran', city: 'Dharwad' },
        ],
      },
      expect: { slackMessages: ['New lead: Asha (Hubli)', 'New lead: Meera (Hubli)'] },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'city', op: '=', value: 'Hubli' } },
          { id: 'b', type: 'slack', params: { message: 'New lead: {{name}} ({{city}})' } },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
        ],
      },
    },
    {
      id: 'lead-router',
      title: 'Mini Boss: Lead Router',
      story: 'Time to build a real sales workflow. Hot leads need a human right now. The rest just get logged.',
      goal: 'Leads with score 50 or more: add a field tag = hot, then send this Slack message: Hot lead: Asha [hot]. All other leads go to Google Sheets.',
      learnTitle: 'Putting it together',
      learn: 'Real workflows combine everything: a trigger, a decision, a transformation and several actions. Plan the path on paper first, then build it node by node.',
      hint: 'IF score >= 50. TRUE → Edit Fields (tag = hot) → Slack with: Hot lead: {{name}} [{{tag}}]. FALSE → Google Sheets.',
      allowed: ['if', 'set', 'slack', 'sheets'],
      fields: ['name', 'score'],
      trigger: {
        label: 'Form: scored leads',
        items: [
          { id: 1, name: 'Asha', score: 82 },
          { id: 2, name: 'Ravi', score: 35 },
          { id: 3, name: 'Meera', score: 50 },
          { id: 4, name: 'Kiran', score: 49 },
          { id: 5, name: 'Neha', score: 91 },
        ],
      },
      expect: {
        slackMessages: ['Hot lead: Asha [hot]', 'Hot lead: Meera [hot]', 'Hot lead: Neha [hot]'],
        sheetsIds: [2, 4],
      },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'score', op: '>=', value: '50' } },
          { id: 'b', type: 'set', params: { field: 'tag', value: 'hot' } },
          { id: 'c', type: 'slack', params: { message: 'Hot lead: {{name}} [{{tag}}]' } },
          { id: 'd', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
          { from: 'b', port: 'out', to: 'c' },
          { from: 'a', port: 'false', to: 'd' },
        ],
      },
    },
  ];

  PRACTICE.forEach((l) => { l.kind = 'practice'; });
  // Academy lessons come first (js/lessons.js), then the practice levels.
  const LEVELS = (NQ.LESSONS || []).concat(PRACTICE);

  NQ.LEVELS = LEVELS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
})();
