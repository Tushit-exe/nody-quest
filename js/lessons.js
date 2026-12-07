/* Node Quest Academy: guided lessons. Each step is checked against the live workflow state. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const by = (c, id) => c.wf.nodes.find((n) => n.id === id);
  const H = {
    has: (c, t) => c.wf.nodes.some((n) => n.type === t),
    edge: (c, ft, port, tt) =>
      c.wf.edges.some((e) => {
        const a = by(c, e.from), b = by(c, e.to);
        return a && b && a.type === ft && e.port === port && b.type === tt;
      }),
    param: (c, t, k) => {
      const n = c.wf.nodes.find((x) => x.type === t);
      return n ? n.params[k] : undefined;
    },
    // expressions are compared the game's way, so {{ $json.name }} counts the same as {{name}}
    text: (c, t, k) => (NQ.toGame ? NQ.toGame(H.param(c, t, k)) : String(H.param(c, t, k) ?? '')).trim(),
    ran: (c) => !!c.result && c.result.errors.length === 0,
    inspected: (c, t) => [...c.inspected].some((id) => { const n = by(c, id); return n && n.type === t; }),
  };

  const read = (text, target) => ({ text, target, read: true });
  const act = (text, target, done) => ({ text, target, done });
  const finalize = (steps) => steps.map((s, i) => {
    s.index = i;
    if (s.read) s.done = (c) => c.acked.has(i);
    return s;
  });

  const signups = [
    { id: 1, name: 'Asha', city: 'Hubli' },
    { id: 2, name: 'Ravi', city: 'Pune' },
    { id: 3, name: 'Meera', city: 'Hubli' },
  ];

  const LESSONS = [
    {
      id: 'l0-board',
      title: 'Welcome to the Board',
      story: 'Someone just signed up on your website. Let\'s build your very first workflow and tell your team about it, in about a minute.',
      goal: 'Send every new signup to Slack.',
      meet: [],
      allowed: ['slack'],
      fields: ['name', 'city'],
      trigger: { label: 'Website form: new signups', items: signups },
      expect: { slackIds: [1, 2, 3] },
      steps: finalize([
        read("Hey, I'm Nody! The big dotted board on the right is your **canvas**. You build here by dropping boxes called **nodes** and joining them with lines. That's literally all automation is.", '#canvas'),
        read("See that orange box? That's the **Trigger**. Every workflow starts with one. It's the thing that kicks it all off, like a new customer signing up.", '.node-trigger'),
        read("This table is the stuff the trigger just caught. Each **row** is one **item** (one customer). Each **column** is a **field**, a little fact about them.", '#brief .data'),
        act("Your turn! Hit **+ 💬 Slack** above the board. Slack is where teams chat, and this node posts a message there.", '#palette button[data-type="slack"]', (c) => H.has(c, 'slack')),
        act("Now wire them up. Grab the little dot on the Trigger's right side, drag it onto Slack, and let go. Boom, a line.", '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'slack')),
        act("Smash **▶ Run workflow** and watch your customers zoom along the line!", '#runBtn', H.ran),
      ]),
      recap: [
        'Nice! All 3 customers rode the line from the Trigger into Slack. The number on the line tells you how many made the trip.',
        'That is the whole idea. A workflow is just data (items) hopping from node to node.',
      ],
      quiz: [
        { q: 'In this workflow, what is one "item"?', options: ['One row of data, such as one customer', 'The whole table', 'The Slack node', 'The Run button'], answer: 0, explain: 'An item is one unit of data. 3 customers means 3 items.' },
        { q: 'What does every workflow start with?', options: ['An action', 'A trigger', 'A table', 'A message'], answer: 1, explain: 'The trigger decides when the workflow starts and supplies the first items.' },
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'slack', params: { message: '' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }],
      },
    },
    {
      id: 'l1-triggers',
      title: 'Triggers: What Starts It All',
      story: 'Before building more, let\'s understand the most important node. This is a short reading lesson with a quiz.',
      goal: 'Read the lesson, then answer the quiz.',
      build: false,
      meet: ['trigger'],
      allowed: [],
      fields: [],
      trigger: { label: 'Example: a contact form', items: [{ id: 1, name: 'Asha', message: 'Do you offer gym websites?' }] },
      steps: finalize([
        read("A trigger decides **when** your workflow wakes up. Think doorbell: nothing happens until somebody presses it.", '#brief .meet'),
        read("Triggers come in flavours: **Webhook** (another app pings you), **Schedule** (every Monday 9am), **Form** (someone hits submit), **Email** (a new mail lands), **Chat** (someone messages your bot).", '#brief .meet'),
        read("A trigger is always **first** in line. It has **no input dot**, because nothing can come before it. It only has one output dot, carrying whatever it caught.", '#brief .meet'),
        read("Here's what a contact form might hand over. One submission = one item.", '#brief .data'),
      ]),
      recap: ['Remember: the trigger answers "when does this run?" and hands over the first items.'],
      quiz: [
        { q: 'You want a report emailed to you every Monday at 9am. Which trigger fits?', options: ['Webhook', 'Schedule', 'Form', 'Email arrives'], answer: 1, explain: 'A Schedule trigger runs on a timer, so it is perfect for recurring jobs.' },
        { q: 'A customer fills in the contact form on your website. Which trigger fits best?', options: ['Schedule', 'Webhook or Form trigger', 'None, workflows start by themselves', 'The Slack node'], answer: 1, explain: 'A webhook or form trigger fires the moment the form is submitted.' },
        { q: 'Where does a trigger sit in a workflow?', options: ['At the very start', 'In the middle', 'At the end', 'Anywhere'], answer: 0, explain: 'Triggers come first. They have no input because nothing comes before them.' },
      ],
    },
    {
      id: 'l2-actions',
      title: 'Actions: Getting Things Done',
      story: 'Triggers start the workflow, but actions do the real work. Let\'s use two of them at once.',
      goal: 'Announce every signup in Slack AND save every signup to Google Sheets.',
      meet: ['slack', 'sheets'],
      allowed: ['slack', 'sheets'],
      fields: ['name', 'city'],
      trigger: { label: 'Website form: new signups', items: signups },
      expect: { slackIds: [1, 2, 3], sheetsIds: [1, 2, 3] },
      steps: finalize([
        read("**Actions** are the doers. They send a message, save a row, book a meeting. Peek at the two cards below and say hi to them.", '#brief .meet'),
        act("Pop in both: **+ 💬 Slack** and **+ 📊 Google Sheets**.", '#palette', (c) => H.has(c, 'slack') && H.has(c, 'sheets')),
        act("Wire the Trigger to **Slack**.", '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'slack')),
        act("Now wire the Trigger to **Google Sheets** as well. Yep, one output can feed many nodes, and each gets its own copy of every item.", '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'sheets')),
        read("Spot something? Slack and Sheets have **no dot on the right**. They finish the job, so nothing flows out of them.", '.node-slack'),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
      ]),
      recap: [
        'One output fed two nodes, and each one got its own copy of all 3 items.',
        'So Slack pinged 3 times and Sheets gained 3 rows. Two jobs, one trigger.',
      ],
      quiz: [
        { q: 'Can an action node like Slack pass items on to another node?', options: ['Yes, always', 'No, actions end the path', 'Only if it has a true output', 'Only Google Sheets can'], answer: 1, explain: 'Actions are the end of a path, so they have no output dot.' },
        { q: 'How many nodes can one output dot connect to?', options: ['Only one', 'As many as you like', 'Two at most', 'None'], answer: 1, explain: 'You can fan out to as many nodes as you need. Each gets its own copy of the items.' },
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'slack', params: { message: '' } }, { id: 'n2', type: 'sheets', params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'trigger', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'l3-inspector',
      title: 'Reading the Data',
      story: 'The most useful skill in automation is seeing what each node received and what it passed on. This workflow is already built for you.',
      goal: 'Run the workflow, then click each node to look inside.',
      meet: [],
      allowed: [],
      fields: ['customer', 'amount'],
      trigger: {
        label: 'Webhook: new orders',
        items: [
          { id: 1, customer: 'Asha', amount: 450 },
          { id: 2, customer: 'Ravi', amount: 2200 },
          { id: 3, customer: 'Meera', amount: 1500 },
        ],
      },
      start: {
        nodes: [
          { id: 'trigger', type: 'trigger', x: 24, y: 170, params: {} },
          { id: 'n1', type: 'slack', x: 330, y: 60, params: { message: '' } },
          { id: 'n2', type: 'sheets', x: 330, y: 280, params: {} },
        ],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'trigger', port: 'out', to: 'n2' }],
      },
      expect: { slackIds: [1, 2, 3], sheetsIds: [1, 2, 3] },
      steps: finalize([
        read("I pre-built this one for you. Run it, then we'll go snooping inside the nodes.", '#canvas'),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **Trigger's title bar** (the orange strip on top). The **Data inspector** opens below the board.", '.node-trigger .node-head', (c) => H.inspected(c, 'trigger')),
        read("The Trigger has **no input** since nothing comes before it, and its **output** is the 3 orders it caught. **Input** = items that arrived. **Output** = items that left.", '#inspector'),
        act("Now click the **Slack** title bar. Actions have no output, but you can see what they did.", '.node-slack .node-head', (c) => H.inspected(c, 'slack')),
        act("One more: click the **Google Sheets** title bar.", '.node-sheets .node-head', (c) => H.inspected(c, 'sheets')),
        read("Pro tip: when a workflow acts weird, **inspect the nodes one by one** and find where the data changes. This is the number one debugging trick in n8n.", '#inspector'),
      ]),
      recap: [
        'Input = what walked into a node. Output = what walked out.',
        'To debug anything, follow the data node by node until it stops looking right. That is where the bug lives.',
      ],
      quiz: [
        { q: 'A node has 3 items in its input and 1 item in its output. What does that tell you?', options: ['The node removed or filtered 2 items', 'The workflow is broken', 'The trigger failed', 'Nothing useful'], answer: 0, explain: 'Counting items in and out shows exactly where data is filtered, merged or lost.' },
        { q: 'A workflow gives a strange result. Where should you look first?', options: ['Delete everything and start again', 'Inspect each node\'s input and output', 'Add more nodes', 'Restart the computer'], answer: 1, explain: 'Inspecting the data at each node shows where it first goes wrong.' },
      ],
      solution: null,
    },
    {
      id: 'l4-if',
      title: 'The IF Node: Making Decisions',
      story: 'Your boss only wants to hear about big orders. An IF node can sort the orders for you.',
      goal: 'Announce only orders worth MORE than 1000 in Slack.',
      meet: ['if'],
      allowed: ['if', 'slack'],
      fields: ['customer', 'amount'],
      trigger: {
        label: 'Webhook: new orders',
        items: [
          { id: 1, customer: 'Asha', amount: 800 },
          { id: 2, customer: 'Ravi', amount: 1200 },
          { id: 3, customer: 'Meera', amount: 3000 },
          { id: 4, customer: 'Kiran', amount: 400 },
        ],
      },
      expect: { slackIds: [2, 3] },
      steps: finalize([
        read("An **IF** node asks a yes/no question about every item. Yes goes out the green **true** dot. No goes out the red **false** dot. Like a bouncer at a club.", '#brief .meet'),
        act("Add an **IF** node and a **Slack** node from the buttons up top.", '#palette', (c) => H.has(c, 'if') && H.has(c, 'slack')),
        act("Wire the **Trigger** into the **IF** node.", '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'if')),
        act("Time to write the question. In the IF node, open the first dropdown and pick the field **amount**.", '.node-if [data-key="field"]', (c) => H.param(c, 'if', 'field') === 'amount'),
        act("Pick the operator **>** (greater than) in the second dropdown.", '.node-if [data-key="op"]', (c) => H.param(c, 'if', 'op') === '>'),
        act("Type **1000** in the value box. You just wrote: \"Is amount greater than 1000?\"", '.node-if [data-key="value"]', (c) => H.text(c, 'if', 'value') === '1000'),
        act("Drag the green **true** dot to **Slack**. Only the big spenders get announced.", '.node-if .port.out[data-port="true"]', (c) => H.edge(c, 'if', 'true', 'slack')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **IF** title bar. Which orders took the true road, and which took false?", '.node-if .node-head', (c) => H.inspected(c, 'if')),
      ]),
      recap: [
        'The IF bouncer split 4 orders: 2 went through true (and on to Slack), 2 went out the false door.',
        'Nothing waits at the false door, so those 2 orders just vanished. Next lesson, we use both doors.',
      ],
      quiz: [
        { q: 'An order is worth exactly 1000. With the rule "amount > 1000", which output does it use?', options: ['true', 'false', 'Both', 'Neither'], answer: 1, explain: '1000 is not greater than 1000, so the answer is no and it takes the false output. Use >= to include it.' },
        { q: 'What happens to items on an output that has nothing connected?', options: ['They are sent to Slack anyway', 'They are dropped and that path ends', 'They go back to the trigger', 'The workflow crashes'], answer: 1, explain: 'With no connection, the items go nowhere. That is fine if you do not need them.' },
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'if', params: { field: 'amount', op: '>', value: '1000' } },
          { id: 'n2', type: 'slack', params: { message: '' } },
        ],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'true', to: 'n2' }],
      },
    },
    {
      id: 'l5-branches',
      title: 'Two Paths: True and False',
      story: 'Last time the "false" items vanished. Real workflows use both outputs so nothing is lost: urgent tickets alert the team, everything else is logged.',
      goal: 'High-priority tickets go to Slack. All other tickets go to Google Sheets.',
      meet: [],
      allowed: ['if', 'slack', 'sheets'],
      fields: ['title', 'priority'],
      trigger: {
        label: 'Helpdesk: new tickets',
        items: [
          { id: 1, title: 'Site is down', priority: 'high' },
          { id: 2, title: 'Typo on page', priority: 'low' },
          { id: 3, title: 'Payment failing', priority: 'high' },
          { id: 4, title: 'Feature idea', priority: 'medium' },
          { id: 5, title: 'Slow loading', priority: 'medium' },
        ],
      },
      expect: { slackIds: [1, 3], sheetsIds: [2, 4, 5] },
      steps: finalize([
        read("Here's the plan: **IF** priority is high, ping Slack (true). **Otherwise**, log it in Google Sheets (false). Nothing gets lost.", '#brief .data'),
        act("Add an **IF**, a **Slack** and a **Google Sheets** node.", '#palette', (c) => H.has(c, 'if') && H.has(c, 'slack') && H.has(c, 'sheets')),
        act("Wire the **Trigger** into the **IF** node.", '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'if')),
        act("Set the question: field **priority**, operator **=**, value **high** (lowercase please).", '.node-if', (c) => H.param(c, 'if', 'field') === 'priority' && H.param(c, 'if', 'op') === '=' && H.text(c, 'if', 'value').toLowerCase() === 'high'),
        act("Green **true** dot goes to **Slack**.", '.node-if .port.out[data-port="true"]', (c) => H.edge(c, 'if', 'true', 'slack')),
        act("Red **false** dot goes to **Google Sheets**.", '.node-if .port.out[data-port="false"]', (c) => H.edge(c, 'if', 'false', 'sheets')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **IF** title bar and count: how many went true, how many went false?", '.node-if .node-head', (c) => H.inspected(c, 'if')),
      ]),
      recap: [
        '2 tickets pinged Slack, 3 landed in Sheets. 2 + 3 = 5, exactly what came in. Nobody got lost.',
        'Good habit: count items in and out of every IF. If the numbers do not add up, something is wrong.',
      ],
      quiz: [
        { q: 'A ticket has priority "medium". With the rule priority = high, where does it go?', options: ['Slack (true)', 'Google Sheets (false)', 'Nowhere', 'Both'], answer: 1, explain: '"medium" is not "high", so the answer is no and it takes the false output.' },
        { q: '10 items enter an IF node and 4 go to true. How many go to false?', options: ['4', '6', '10', '0'], answer: 1, explain: 'Every item goes to exactly one output, so true + false always equals the items that came in.' },
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'if', params: { field: 'priority', op: '=', value: 'high' } },
          { id: 'n2', type: 'slack', params: { message: '' } },
          { id: 'n3', type: 'sheets', params: {} },
        ],
        edges: [
          { from: 'trigger', port: 'out', to: 'n1' },
          { from: 'n1', port: 'true', to: 'n2' },
          { from: 'n1', port: 'false', to: 'n3' },
        ],
      },
    },
    {
      id: 'l6-edit-fields',
      title: 'Edit Fields: Reshaping Data',
      story: 'Your accountant wants every payment saved with a "paid" label. The Edit Fields node adds it to each item.',
      goal: 'Add a field called status with the value paid to every payment, then save them to Google Sheets.',
      meet: ['set'],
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
      steps: finalize([
        read("**Edit Fields** changes the **shape** of your data. It can add a new field or tweak an old one on every item that passes through. Think rubber stamp.", '#brief .meet'),
        act("Add an **Edit Fields** node and a **Google Sheets** node.", '#palette', (c) => H.has(c, 'set') && H.has(c, 'sheets')),
        act("Wire the **Trigger** into **Edit Fields**.", '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'set')),
        act("Wire **Edit Fields** into **Google Sheets**. Every item gets stamped on its way to the sheet.", '.node-set .port.out', (c) => H.edge(c, 'set', 'out', 'sheets')),
        act("In Edit Fields, type the field name **status**.", '.node-set [data-key="field"]', (c) => H.text(c, 'set', 'field') === 'status'),
        act("Now the value: **paid**.", '.node-set [data-key="value"]', (c) => H.text(c, 'set', 'value').toLowerCase() === 'paid'),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **Edit Fields** title bar and compare input vs output. See the new **status** column? That's your stamp.", '.node-set .node-head', (c) => H.inspected(c, 'set')),
      ]),
      recap: [
        'Same 3 items in, same 3 out, but each now carries a shiny new status field.',
        'Edit Fields never changes how many items there are. It only changes what is inside them.',
      ],
      quiz: [
        { q: 'Items go into Edit Fields with 2 fields (customer, amount). It adds status. How many fields come out?', options: ['2', '3', '1', '0'], answer: 1, explain: 'It keeps the old fields and adds one new one, so 3.' },
        { q: 'Does Edit Fields change the number of items?', options: ['Yes, it doubles them', 'No, the same items come out with changed fields', 'Yes, it removes some', 'Only on the false output'], answer: 1, explain: 'It reshapes each item but never adds or removes items.' },
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'set', params: { field: 'status', value: 'paid' } },
          { id: 'n2', type: 'sheets', params: {} },
        ],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'l7-expressions',
      title: 'Expressions: Personal Messages',
      story: 'The same message for everybody feels robotic. Expressions let one message adapt to each item.',
      goal: 'Send each new signup a personal welcome. For Asha the message must read exactly: Welcome, Asha!',
      meet: [],
      allowed: ['slack'],
      fields: ['name', 'city'],
      trigger: { label: 'Website form: new signups', items: signups },
      expect: { slackMessages: ['Welcome, Asha!', 'Welcome, Ravi!', 'Welcome, Meera!'] },
      steps: finalize([
        read("An **expression** is a placeholder in double curly braces, like `{{name}}`. n8n swaps it for each item's real value, so one message turns into a different message for everyone.", '#brief .data'),
        read("What goes inside the braces? Any **field name** from the table: **name** or **city**.", '#brief .data'),
        act("Add a **Slack** node and wire the Trigger to it.", '#palette', (c) => H.has(c, 'slack') && H.edge(c, 'trigger', 'out', 'slack')),
        act("In the Slack message box, type exactly: **Welcome, {{name}}!**", '.node-slack [data-key="message"]', (c) => H.text(c, 'slack', 'message').includes('{{name}}')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **Slack** title bar. Every message has a different name in it. Magic!", '.node-slack .node-head', (c) => H.inspected(c, 'slack')),
      ]),
      recap: [
        '{{name}} turned into Asha, then Ravi, then Meera. One template, three personal messages.',
        'This trick is how real workflows write personal emails, messages and records at scale.',
      ],
      quiz: [
        { q: 'The item is {name: Ravi, city: Pune}. What does "Hi {{name}} from {{city}}" become?', options: ['Hi Ravi from Pune', 'Hi name from city', 'Hi {{name}} from {{city}}', 'Hi Pune from Ravi'], answer: 0, explain: 'Each {{field}} is replaced by that item\'s value.' },
        { q: 'Why use expressions?', options: ['To make messages personal for every item', 'To delete items', 'To add a trigger', 'To run faster'], answer: 0, explain: 'One message template works for every item, saving you from writing hundreds of messages.' },
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'slack', params: { message: 'Welcome, {{name}}!' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }],
      },
    },
  ];

  LESSONS.forEach((l) => { l.kind = 'lesson'; });

  NQ.lessonComplete = function lessonComplete(lesson, ctx) {
    if (!lesson.steps) return false;
    if (!lesson.steps.every((s) => s.done(ctx))) return false;
    return !lesson.expect || !!(ctx.verdict && ctx.verdict.ok);
  };

  NQ.LESSONS = LESSONS;
  NQ.lessonKit = { H, read, act, finalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = LESSONS;
})();
