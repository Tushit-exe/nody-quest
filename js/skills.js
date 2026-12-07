/* Node Quest "More Skills": two more real n8n nodes (Switch, Merge), then puzzles that build the
   habits real builders need: "Fix it" (debug a broken workflow) and "Predict the output" (read a
   workflow before running it). */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});
  const { H, read, act, finalize } = NQ.lessonKit;
  const API = NQ.MOCK_API.base;
  const KEY = NQ.MOCK_API.key;

  const all = (c, t) => c.wf.nodes.filter((n) => n.type === t);
  const count = (c, t) => all(c, t).length;
  const edges = (c, ft, port, tt) => c.wf.edges.filter((e) => {
    const a = c.wf.nodes.find((n) => n.id === e.from), b = c.wf.nodes.find((n) => n.id === e.to);
    return a && b && a.type === ft && (port == null || e.port === port) && b.type === tt;
  }).length;
  const P = (x, y) => ({ x, y });
  const T0 = { id: 'trigger', type: 'trigger', ...P(24, 170), params: {} };

  const tickets = [
    { id: 1, name: 'Asha', topic: 'sales', message: 'Do you build online shops?' },
    { id: 2, name: 'Ravi', topic: 'support', message: 'My login is not working' },
    { id: 3, name: 'Meera', topic: 'Billing', message: 'Can I get a GST invoice?' },
    { id: 4, name: 'Kiran', topic: 'Sales', message: 'Price for a 5 page website?' },
    { id: 5, name: 'Neha', topic: 'support', message: 'The contact form shows an error' },
  ];
  const orders = [
    { id: 1, customer: 'Asha', amount: 450 },
    { id: 2, customer: 'Ravi', amount: 2200 },
    { id: 3, customer: 'Meera', amount: 1500 },
    { id: 4, customer: 'Kiran', amount: 999 },
    { id: 5, customer: 'Neha', amount: 1000 },
  ];
  const dentists = NQ.mockApi('GET', `${API}/places?city=Hubballi&type=dentist`, KEY, {}).items
    .map(({ id, name, phone, website, rating }) => ({ id, name, phone, website, rating }));

  const SKILLS = [
    /* ---------- lessons ---------- */
    {
      id: 'k1-switch', kind: 'lesson',
      title: 'Switch: Many Roads',
      story: 'Your contact form gets sales questions, support problems and everything else. Each kind should go to the right place, all from one node.',
      goal: 'Sales messages go to Slack as SALES: {{name}}. Support messages go to Slack as SUPPORT: {{name}}. Anything else is saved to Google Sheets to read later.',
      meet: ['switch'],
      allowed: ['switch', 'slack', 'sheets'],
      fields: ['name', 'topic', 'message'],
      trigger: { label: 'Website form: new messages', items: tickets },
      expect: { slackMessages: ['SALES: Asha', 'SUPPORT: Ravi', 'SALES: Kiran', 'SUPPORT: Neha'], sheetsIds: [3] },
      steps: finalize([
        read('An IF node asks one yes/no question, so it only makes **two** roads. When there are **three or more** kinds of item, use a **Switch**: it sorts items into a road per rule, plus a **fallback** road for everything else.', '#brief .meet'),
        act('Add a **Switch**, **two Slack** nodes and a **Google Sheets** node.', '#palette', (c) => H.has(c, 'switch') && count(c, 'slack') >= 2 && H.has(c, 'sheets')),
        act('In the Switch, pick the field **topic**. Type **sales** in rule 1 and **support** in rule 2.', '.node-switch [data-key="field"]',
          (c) => H.param(c, 'switch', 'field') === 'topic' && H.text(c, 'switch', 'v1').toLowerCase() === 'sales' && H.text(c, 'switch', 'v2').toLowerCase() === 'support'),
        act('Wire **Trigger → Switch**. Then rule **1** to one Slack, rule **2** to the other Slack, and **fallback** to Google Sheets.', '.node-switch .port.out[data-port="r1"]',
          (c) => H.edge(c, 'trigger', 'out', 'switch') && H.edge(c, 'switch', 'r1', 'slack') && H.edge(c, 'switch', 'r2', 'slack') && H.edge(c, 'switch', 'fallback', 'sheets')),
        act('Write the messages: **SALES: {{name}}** in the Slack on rule 1, and **SUPPORT: {{name}}** in the one on rule 2.', '.node-slack [data-key="message"]',
          (c) => all(c, 'slack').some((n) => NQ.toGame(n.params.message).trim() === 'SALES: {{name}}') && all(c, 'slack').some((n) => NQ.toGame(n.params.message).trim() === 'SUPPORT: {{name}}')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act('Click the **Switch** title bar. Notice **Sales** with a capital S still matched rule 1, and **Billing** fell through to the fallback.', '.node-switch .node-head', (c) => H.inspected(c, 'switch')),
      ]),
      recap: [
        'One Switch did the job of two chained IF nodes: sales, support, and everything else.',
        'The fallback output caught Billing, which no rule mentioned. Without it, Meera\'s message would have been silently lost.',
      ],
      quiz: [
        { q: 'You need to sort items into 4 groups. Which node?', options: ['Switch', 'IF', 'Merge', 'Slack'], answer: 0, explain: 'Switch makes one road per rule. IF only makes two.' },
        { q: 'An item matches none of the rules. Where does it go?', options: ['The fallback output', 'Rule 1', 'Everywhere', 'It causes an error'], answer: 0, explain: 'In n8n, turn on Options > Fallback Output so these items are not dropped.' },
      ],
      real: [
        'Add a **Switch** node and keep **Mode: Rules**.',
        'For each rule: drag the field in (it becomes `{{ $json.topic }}`), pick **is equal to**, and type the value. Click **Add Routing Rule** for more.',
        'Under **Options**, turn on **Ignore Case** so "Sales" matches "sales", and set **Fallback Output** to **Extra Output**.',
        'Each rule gets its own output dot on the right. Wire them like in the game.',
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'switch', params: { field: 'topic', v1: 'sales', v2: 'support', v3: '' } },
          { id: 'n2', type: 'slack', params: { message: 'SALES: {{name}}' } },
          { id: 'n3', type: 'slack', params: { message: 'SUPPORT: {{name}}' } },
          { id: 'n4', type: 'sheets', params: {} },
        ],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'r1', to: 'n2' }, { from: 'n1', port: 'r2', to: 'n3' }, { from: 'n1', port: 'fallback', to: 'n4' }],
      },
    },
    {
      id: 'k2-merge', kind: 'lesson',
      title: 'Merge: Roads Join Up',
      story: 'Every order is saved to one sheet, but big orders are tagged VIP and the rest regular. You could build two Google Sheets nodes… or join the roads and build the ending once.',
      goal: 'Tag orders of 1000 or more as tag = VIP and the rest as tag = regular, then save ALL of them with ONE Google Sheets node.',
      meet: ['merge'],
      allowed: ['if', 'set', 'merge', 'sheets'],
      fields: ['customer', 'amount'],
      trigger: { label: 'Webhook: new orders', items: orders },
      expect: { sheetsIds: [1, 2, 3, 4, 5], sheetsById: { 1: { tag: 'regular' }, 2: { tag: 'VIP' }, 3: { tag: 'VIP' }, 4: { tag: 'regular' }, 5: { tag: 'VIP' } } },
      steps: finalize([
        read('After an IF, items travel on separate roads. If both roads should end the same way, **Merge** joins them back into one, so you build the ending only **once**. Less to build, less to fix later.', '#brief .meet'),
        act('Add an **IF**, **two Edit Fields**, a **Merge** and a **Google Sheets** node.', '#palette',
          (c) => H.has(c, 'if') && count(c, 'set') >= 2 && H.has(c, 'merge') && H.has(c, 'sheets')),
        act('In the IF: field **amount**, operator **>=**, value **1000**.', '.node-if [data-key="field"]',
          (c) => H.param(c, 'if', 'field') === 'amount' && H.param(c, 'if', 'op') === '>=' && H.text(c, 'if', 'value') === '1000'),
        act('In one Edit Fields, set **tag** to **VIP**. In the other, set **tag** to **regular**.', '.node-set [data-key="field"]',
          (c) => all(c, 'set').some((n) => String(n.params.field).trim() === 'tag' && String(n.params.value).trim() === 'VIP') &&
            all(c, 'set').some((n) => String(n.params.field).trim() === 'tag' && String(n.params.value).trim() === 'regular')),
        act('Wire **Trigger → IF**, the **true** dot to the VIP Edit Fields and **false** to the regular one. Then **both** Edit Fields into **Merge**, and **Merge → Google Sheets**.', '.node-merge .node-head',
          (c) => H.edge(c, 'trigger', 'out', 'if') && H.edge(c, 'if', 'true', 'set') && H.edge(c, 'if', 'false', 'set') && edges(c, 'set', 'out', 'merge') >= 2 && H.edge(c, 'merge', 'out', 'sheets')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act('Click **Merge**: 3 VIP and 2 regular orders came in on two roads, and 5 left together.', '.node-merge .node-head', (c) => H.inspected(c, 'merge')),
      ]),
      recap: [
        'Two roads, one ending: Merge joined the VIP and regular orders, and one Google Sheets node saved all 5.',
        'If the sheet ever changes, you fix one node instead of two.',
      ],
      quiz: [
        { q: 'Why use Merge before the last step?', options: ['So the ending is built once, not on every road', 'To delete items', 'To make it faster to type', 'Merge sends emails'], answer: 0, explain: 'Merge joins roads so shared steps only exist once.' },
        { q: '3 items arrive on one input and 2 on the other. Merge (Append) outputs…', options: ['5 items', '3 items', '2 items', '6 items'], answer: 0, explain: 'Append simply puts them all together.' },
      ],
      real: [
        'Add a **Merge** node. It has two inputs on the left: **Input 1** and **Input 2**.',
        'Set **Mode** to **Append**. Wire one road into each input.',
        'Heads-up: in n8n, nodes after an IF only run for the road that got items. Merge in Append mode still passes on whatever arrived.',
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'if', params: { field: 'amount', op: '>=', value: '1000' } },
          { id: 'n2', type: 'set', params: { field: 'tag', value: 'VIP' } },
          { id: 'n3', type: 'set', params: { field: 'tag', value: 'regular' } },
          { id: 'n4', type: 'merge', params: {} },
          { id: 'n5', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'true', to: 'n2' }, { from: 'n1', port: 'false', to: 'n3' },
          { from: 'n2', port: 'out', to: 'n4' }, { from: 'n3', port: 'out', to: 'n4' }, { from: 'n4', port: 'out', to: 'n5' },
        ],
      },
    },

    /* ---------- Fix it: debug a broken workflow ---------- */
    {
      id: 'k3-fix-api', kind: 'practice', puzzle: 'fix',
      title: 'Fix It: The Locked Door',
      story: 'A freelancer built this workflow to save new leads every morning. It worked on their laptop, but now it fails. Your client is waiting.',
      goal: 'This workflow is broken (there are TWO bugs). Run it, read each error, and fix it until all 4 leads are saved to Google Sheets.',
      learnTitle: 'Debugging like a pro',
      learn: 'Run it, read the error message word by word, fix ONE thing, run again. Status codes tell you where to look: 404 = wrong address, 401 = missing or wrong key.',
      hint: `The address should end in /leads (with an s). Then paste your key (${KEY}) into the API key box.`,
      apiKey: true,
      allowed: ['http', 'sheets'],
      fields: ['name', 'phone', 'interest'],
      trigger: { label: 'Every morning at 9:00 (Schedule)', items: [{ id: 1, time: '09:00' }] },
      start: {
        nodes: [T0,
          { id: 'n1', type: 'http', ...P(270, 120), params: { method: 'GET', url: `${API}/lead`, key: '' } },
          { id: 'n2', type: 'sheets', ...P(560, 160), params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
      expect: { sheetsIds: [201, 202, 203, 204] },
      solution: {
        nodes: [T0, { id: 'n1', type: 'http', params: { method: 'GET', url: `${API}/leads`, key: KEY } }, { id: 'n2', type: 'sheets', params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'k4-fix-leads', kind: 'practice', puzzle: 'fix',
      title: 'Fix It: The Wrong Leads',
      story: 'Your Lead Finder should tell the sales team to call dentists WITHOUT a website. Instead it lists the ones that already have one, and the names come out blank.',
      goal: 'Fix the workflow so Slack says exactly "Call <name> on <phone>" for each dentist with NO website, like: Call Smile Dental Care on +91 836 222 1001',
      learnTitle: 'Two classic bugs',
      learn: 'Bug 1: the IF asks the opposite question. Bug 2: field names must match exactly, capital letters included. {{Name}} is not {{name}}.',
      hint: 'Change the IF operator to "is empty" (or move the Slack line to the false dot). In Slack, change {{Name}} to {{name}}.',
      allowed: ['if', 'slack'],
      fields: ['name', 'phone', 'website', 'rating'],
      trigger: { label: 'Places API results: dentists in Hubballi', items: dentists },
      start: {
        nodes: [T0,
          { id: 'n1', type: 'if', ...P(270, 120), params: { field: 'website', op: 'is not empty', value: '' } },
          { id: 'n2', type: 'slack', ...P(560, 60), params: { message: 'Call {{Name}} on {{phone}}' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'true', to: 'n2' }],
      },
      expect: { slackMessages: dentists.filter((d) => !d.website).map((d) => `Call ${d.name} on ${d.phone}`) },
      solution: {
        nodes: [T0, { id: 'n1', type: 'if', params: { field: 'website', op: 'is empty', value: '' } }, { id: 'n2', type: 'slack', params: { message: 'Call {{name}} on {{phone}}' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'true', to: 'n2' }],
      },
    },

    /* ---------- Predict the output: read before you run ---------- */
    {
      id: 'k5-predict-if', kind: 'practice', puzzle: 'predict',
      title: 'Predict: How Many Pings?',
      story: 'Before you press Run, a pro can read a workflow and say what will happen. Read this one carefully.',
      goal: 'Read the workflow and the incoming data. Predict the answer, then watch it run.',
      learnTitle: 'Read the operator',
      learn: '>= means "at least": the value itself counts. > means "more than": the value itself does not.',
      allowed: [],
      fields: ['customer', 'amount'],
      trigger: { label: 'Webhook: new orders', items: orders },
      start: {
        nodes: [T0,
          { id: 'n1', type: 'if', ...P(270, 120), params: { field: 'amount', op: '>=', value: '1000' } },
          { id: 'n2', type: 'slack', ...P(560, 60), params: { message: 'Big order from {{customer}}' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'true', to: 'n2' }],
      },
      predict: { q: 'How many Slack messages will be sent?', options: ['2', '3', '4', '5'], answer: 1,
        explain: 'Ravi (2200), Meera (1500) and Neha (exactly 1000) pass, because >= includes 1000 itself. Asha and Kiran go down the false road, which is not connected.' },
      expect: { slackIds: [2, 3, 5] },
    },
    {
      id: 'k6-predict-switch', kind: 'practice', puzzle: 'predict',
      title: 'Predict: The Sorting Desk',
      story: 'This Switch sorts deliveries by city. One of its outputs is not wired to anything. Where does everyone end up?',
      goal: 'Read the workflow and the incoming data. Predict the answer, then watch it run.',
      learnTitle: 'Unwired outputs drop items',
      learn: 'Items sent to an output with no line simply stop there. Nothing errors, they just never reach anything. Also: text rules ignore capital letters.',
      allowed: [],
      fields: ['name', 'city'],
      trigger: { label: 'Shop: new deliveries', items: [
        { id: 1, name: 'Asha', city: 'Hubli' }, { id: 2, name: 'Ravi', city: 'hubli' }, { id: 3, name: 'Meera', city: 'Pune' },
        { id: 4, name: 'Kiran', city: 'Mumbai' }, { id: 5, name: 'Neha', city: 'Pune' }] },
      start: {
        nodes: [T0,
          { id: 'n1', type: 'switch', ...P(270, 100), params: { field: 'city', v1: 'Hubli', v2: 'Pune', v3: '' } },
          { id: 'n2', type: 'slack', ...P(580, 20), params: { message: 'Local delivery: {{name}}' } },
          { id: 'n3', type: 'sheets', ...P(580, 300), params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'r1', to: 'n2' }, { from: 'n1', port: 'fallback', to: 'n3' }],
      },
      predict: { q: 'How many rows will Google Sheets get?', options: ['1', '2', '3', '4'], answer: 0,
        explain: 'Asha and Ravi match "Hubli" (capitals do not matter) and go to Slack. Meera and Neha match "Pune", but rule 2 is not wired, so they stop there. Only Kiran (Mumbai) matches nothing and reaches the fallback: 1 row.' },
      expect: { slackIds: [1, 2], sheetsIds: [4] },
    },
    {
      id: 'k7-predict-ai', kind: 'practice', puzzle: 'predict',
      title: 'Predict: The Blind AI',
      story: 'Someone built a review sorter with AI. Look closely at what they typed in the prompt.',
      goal: 'Read the workflow and the incoming data. Predict the answer, then watch it run.',
      learnTitle: 'The AI only sees the prompt',
      learn: 'The prompt is everything the AI gets to read. If it does not contain an expression like {{review}}, every item sends the exact same text, and the AI never sees the actual review.',
      allowed: [],
      fields: ['name', 'review', 'output'],
      trigger: { label: 'Google reviews: new', items: [
        { id: 1, name: 'Asha', review: 'Terrible service, waited an hour and the food was cold.' },
        { id: 2, name: 'Ravi', review: 'Loved it! Friendly staff and great coffee.' },
        { id: 3, name: 'Meera', review: 'Worst pizza ever. Never again.' }] },
      start: {
        nodes: [T0,
          { id: 'n1', type: 'ai', ...P(270, 100), params: { system: 'Classify the customer review as positive or negative. Reply with one word.', prompt: 'Here is a great new review for you to classify' } },
          { id: 'n2', type: 'sheets', ...P(580, 140), params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
      predict: { q: 'What will the AI write in the output field for Asha\'s angry review?', options: ['negative', 'positive', 'cold', 'An error'], answer: 1,
        explain: 'The prompt is the same sentence for every item and never includes {{review}}. The AI only read "Here is a great new review…", so it called all three "positive". Fix: put {{review}} in the prompt.' },
      expect: { sheetsIds: [1, 2, 3] },
    },
  ];

  SKILLS.forEach((l) => { l.tier = 'skills'; });
  NQ.SKILLS = SKILLS;
  NQ.LEVELS.push(...SKILLS);
  if (typeof module !== 'undefined' && module.exports) module.exports = SKILLS;
})();
