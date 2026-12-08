/* Nody Quest Master Level: multi-step boss fights that combine everything. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const MASTER = [
    {
      id: 'm1-triage',
      title: 'Triage Desk',
      story: 'Support tickets are flooding in. You are the bouncer: urgent ones wake the team, medium ones get reviewed later, and low ones are ignored.',
      goal: 'High priority: send Slack message URGENT: <title>. Medium priority: add status = review and save to Google Sheets. Low priority: do nothing.',
      learnTitle: 'Chaining IF nodes',
      learn: 'The false output of one IF can feed another IF. That is how you sort items into three or more groups: ask one question at a time.',
      hint: 'IF priority = high. TRUE → Slack. FALSE → a second IF priority = medium. Its TRUE → Edit Fields (status = review) → Google Sheets.',
      allowed: ['if', 'set', 'slack', 'sheets'],
      fields: ['title', 'priority'],
      trigger: {
        label: 'Helpdesk: new tickets',
        items: [
          { id: 1, title: 'Site is down', priority: 'high' },
          { id: 2, title: 'Typo on pricing page', priority: 'low' },
          { id: 3, title: 'Cannot log in', priority: 'medium' },
          { id: 4, title: 'Payment failing', priority: 'high' },
          { id: 5, title: 'Change logo colour', priority: 'low' },
          { id: 6, title: 'Slow dashboard', priority: 'medium' },
        ],
      },
      expect: {
        slackMessages: ['URGENT: Site is down', 'URGENT: Payment failing'],
        sheetsIds: [3, 6],
        sheetsFields: { status: 'review' },
      },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'priority', op: '=', value: 'high' } },
          { id: 'b', type: 'slack', params: { message: 'URGENT: {{title}}' } },
          { id: 'c', type: 'if', params: { field: 'priority', op: '=', value: 'medium' } },
          { id: 'd', type: 'set', params: { field: 'status', value: 'review' } },
          { id: 'e', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
          { from: 'a', port: 'false', to: 'c' },
          { from: 'c', port: 'true', to: 'd' },
          { from: 'd', port: 'out', to: 'e' },
        ],
      },
    },
    {
      id: 'm2-vip',
      title: 'VIP Treatment',
      story: 'A shop owner wants every order saved with a customer tier, and a loud shout-out when a VIP order arrives.',
      goal: 'Orders of 1000 or more: tier = vip, save to Google Sheets AND send Slack: VIP order from <customer>. All other orders: tier = regular, save to Google Sheets.',
      learnTitle: 'Merging paths',
      learn: 'Two different paths can end in the same node. Google Sheets receives items from both branches and saves them all. One output can also feed several nodes at once.',
      hint: 'IF amount >= 1000. TRUE → Edit Fields (tier = vip) → Sheets, and the same Edit Fields → Slack. FALSE → another Edit Fields (tier = regular) → the same Sheets.',
      allowed: ['if', 'set', 'slack', 'sheets'],
      fields: ['customer', 'amount'],
      trigger: {
        label: 'Shop: new orders',
        items: [
          { id: 1, customer: 'Asha', amount: 450 },
          { id: 2, customer: 'Ravi', amount: 2200 },
          { id: 3, customer: 'Meera', amount: 1500 },
          { id: 4, customer: 'Kiran', amount: 999 },
          { id: 5, customer: 'Neha', amount: 1000 },
        ],
      },
      expect: {
        slackMessages: ['VIP order from Ravi', 'VIP order from Meera', 'VIP order from Neha'],
        sheetsIds: [1, 2, 3, 4, 5],
        sheetsById: { 1: { tier: 'regular' }, 2: { tier: 'vip' }, 3: { tier: 'vip' }, 4: { tier: 'regular' }, 5: { tier: 'vip' } },
      },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'amount', op: '>=', value: '1000' } },
          { id: 'b', type: 'set', params: { field: 'tier', value: 'vip' } },
          { id: 'c', type: 'slack', params: { message: 'VIP order from {{customer}}' } },
          { id: 'd', type: 'set', params: { field: 'tier', value: 'regular' } },
          { id: 'e', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
          { from: 'b', port: 'out', to: 'c' },
          { from: 'b', port: 'out', to: 'e' },
          { from: 'a', port: 'false', to: 'd' },
          { from: 'd', port: 'out', to: 'e' },
        ],
      },
    },
    {
      id: 'm3-final',
      title: 'Final Boss: Local Hero',
      story: 'You run a Hubli web agency. Local leads get a personal Slack ping. Everyone else is scored: big budgets are hot, the rest are cold.',
      goal: 'City = Hubli: Slack message Local lead: <name>. Other cities: budget above 5000 gets status = hot, the rest status = cold. Save every NON-Hubli lead to Google Sheets.',
      learnTitle: 'Planning before building',
      learn: 'Big workflows start on paper. Write each decision as a question, draw the yes and no roads, and only then place nodes. Two IFs, two stamps and two actions is a normal real-world size.',
      hint: 'IF city = Hubli. TRUE → Slack. FALSE → IF budget > 5000. TRUE → Edit Fields (status = hot) → Sheets. FALSE → Edit Fields (status = cold) → the same Sheets.',
      allowed: ['if', 'set', 'slack', 'sheets'],
      fields: ['name', 'city', 'budget'],
      trigger: {
        label: 'Website: new leads',
        items: [
          { id: 1, name: 'Asha', city: 'Hubli', budget: 3000 },
          { id: 2, name: 'Ravi', city: 'Pune', budget: 8000 },
          { id: 3, name: 'Meera', city: 'Hubli', budget: 9000 },
          { id: 4, name: 'Kiran', city: 'Mumbai', budget: 2500 },
          { id: 5, name: 'Neha', city: 'Delhi', budget: 5000 },
          { id: 6, name: 'Omar', city: 'Pune', budget: 12000 },
        ],
      },
      expect: {
        slackMessages: ['Local lead: Asha', 'Local lead: Meera'],
        sheetsIds: [2, 4, 5, 6],
        sheetsById: { 2: { status: 'hot' }, 4: { status: 'cold' }, 5: { status: 'cold' }, 6: { status: 'hot' } },
      },
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'a', type: 'if', params: { field: 'city', op: '=', value: 'Hubli' } },
          { id: 'b', type: 'slack', params: { message: 'Local lead: {{name}}' } },
          { id: 'c', type: 'if', params: { field: 'budget', op: '>', value: '5000' } },
          { id: 'd', type: 'set', params: { field: 'status', value: 'hot' } },
          { id: 'e', type: 'set', params: { field: 'status', value: 'cold' } },
          { id: 'f', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'a' },
          { from: 'a', port: 'true', to: 'b' },
          { from: 'a', port: 'false', to: 'c' },
          { from: 'c', port: 'true', to: 'd' },
          { from: 'c', port: 'false', to: 'e' },
          { from: 'd', port: 'out', to: 'f' },
          { from: 'e', port: 'out', to: 'f' },
        ],
      },
    },
  ];
  MASTER.forEach((l) => { l.kind = 'practice'; l.tier = 'master'; });
  NQ.LEVELS.push(...MASTER);
  if (typeof module !== 'undefined' && module.exports) module.exports = MASTER;
})();
