/* Node Quest "n8n Pro": guided lessons on talking to other apps (HTTP Request, URLs, methods,
   API keys, query parameters) and two sellable builds (Lead Finder, WhatsApp Auto-Reply Bot).
   They use the game's pretend API (js/mockapi.js) and mock data, then show the real n8n settings. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});
  const { H, read, act, finalize } = NQ.lessonKit;
  const API = NQ.MOCK_API.base;
  const KEY = NQ.MOCK_API.key;

  const all = (c, t) => c.wf.nodes.filter((n) => n.type === t);
  const count = (c, t) => all(c, t).length;
  const low = (c, t, k) => H.text(c, t, k).toLowerCase();
  const url = (c) => low(c, 'http', 'url');
  const isUrl = (c, path) => url(c) === (API + path).toLowerCase();
  const keyOk = (c) => H.text(c, 'http', 'key') === KEY;
  const saw = (c, ev) => !!(c.events && c.events.has(ev));
  const schedule = { label: 'Every morning at 9:00 (Schedule)', items: [{ id: 1, time: '09:00' }] };

  const PRO = [
    {
      id: 'p1-http-get',
      title: 'Calling an API',
      story: 'Your shop takes orders on another app. Instead of copying them by hand every morning, your workflow will go and fetch them.',
      goal: `Fetch today's orders from ${API}/orders and post every order to Slack.`,
      meet: ['http'],
      allowed: ['http', 'slack'],
      fields: ['customer', 'amount', 'phone'],
      trigger: schedule,
      expect: { slackIds: [101, 102, 103] },
      steps: finalize([
        read('Most apps have a **door for other apps**, called an **API**. Think of a waiter: you ask for something specific, the kitchen (the app) prepares it, and the waiter brings it back. The **HTTP Request** node is how n8n talks to almost any app.', '#brief .meet'),
        read('Every request needs two things: **where** to go (the **URL**, a web address) and **what** you want (the **method**). **GET** means "give me data". **POST** means "here is data, save it".', '#brief .meet'),
        act('Add an **HTTP Request** node and a **Slack** node.', '#palette', (c) => H.has(c, 'http') && H.has(c, 'slack')),
        act('In the HTTP Request node, pick the method **GET**. We only want to read the orders.', '.node-http [data-key="method"]', (c) => H.param(c, 'http', 'method') === 'GET'),
        act(`Type the URL: **${API}/orders**`, '.node-http [data-key="url"]', (c) => isUrl(c, '/orders')),
        act('Wire **Trigger → HTTP Request → Slack**.', '.node-trigger .port.out', (c) => H.edge(c, 'trigger', 'out', 'http') && H.edge(c, 'http', 'out', 'slack')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **HTTP Request** title bar. 1 item went in, but **3 orders came out**: the app's answer became 3 new items.", '.node-http .node-head', (c) => H.inspected(c, 'http')),
      ]),
      recap: [
        "One morning tick went in, three orders came out. The app's answer (the response) became the items.",
        'GET fetched data without changing anything. It is the most common request in automation.',
      ],
      quiz: [
        { q: 'Which method do you use to READ data from an app?', options: ['GET', 'POST', 'DELETE', 'IF'], answer: 0, explain: 'GET asks for data and changes nothing.' },
        { q: 'What is the URL?', options: ['The address of the app you are talking to', 'Your password', 'A Slack channel', 'The trigger'], answer: 0, explain: 'Like a web address, the URL tells n8n where the app lives.' },
      ],
      real: [
        'Add a node and search for **HTTP Request**.',
        'Method: **GET**. URL: the real app\'s address, found in its **API docs** (for example `https://api.yourshop.com/orders`).',
        'Click **Execute step**. The answer appears on the right as items.',
        'Shortcut: API docs often show a **cURL** example. In the HTTP Request node click **Import cURL**, paste it, and the node fills itself in.',
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'http', params: { method: 'GET', url: `${API}/orders`, key: '' } }, { id: 'n2', type: 'slack', params: { message: '' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'p2-api-keys',
      title: "API Keys: an App's Password",
      story: 'Your lead form app keeps new enquiries behind a lock. Only workflows with the right key get in.',
      goal: `Fetch your new leads from ${API}/leads and save them to Google Sheets. This API is locked, so you need your API key.`,
      meet: [],
      apiKey: true,
      allowed: ['http', 'sheets'],
      fields: ['name', 'phone', 'interest'],
      trigger: schedule,
      expect: { sheetsIds: [201, 202, 203, 204] },
      steps: finalize([
        read('Some APIs are **locked**. To get in, you show an **API key**: a long secret password made just for apps. You find it in the app\'s settings, usually under **API** or **Developers**. Yours is on the card on the left.', '#brief .keycard'),
        act('Add an **HTTP Request** node and a **Google Sheets** node, and wire **Trigger → HTTP Request → Google Sheets**.', '#palette', (c) => H.edge(c, 'trigger', 'out', 'http') && H.edge(c, 'http', 'out', 'sheets')),
        act(`Set the method to **GET** and the URL to **${API}/leads**. Leave the API key box **empty** for now.`, '.node-http [data-key="url"]', (c) => H.param(c, 'http', 'method') === 'GET' && isUrl(c, '/leads')),
        act('Press **▶ Run workflow** without a key. Go on, break it on purpose!', '#runBtn', (c) => saw(c, 'http:401') || keyOk(c)),
        read('See the error? **401 Unauthorized** means "I don\'t know who you are". The app refused because there was no key. Status codes starting with **4** mean something on **your** side needs fixing. Codes starting with **2** mean success.', '#results'),
        act('Copy your key from the card on the left and paste it into the **API key** box.', '.node-http [data-key="key"]', keyOk),
        act('Run it again.', '#runBtn', H.ran),
        act('Click **Google Sheets** to see the 4 leads it saved.', '.node-sheets .node-head', (c) => H.inspected(c, 'sheets')),
      ]),
      recap: [
        'No key: 401, and the door stayed shut. The right key: 200 OK, and 4 leads saved.',
        'Treat API keys like passwords. Never paste them in public posts, screenshots or shared files.',
      ],
      quiz: [
        { q: 'What does a 401 error usually mean?', options: ['Your key is missing or wrong', 'The app is down', 'Everything worked', 'You used POST'], answer: 0, explain: '401 Unauthorized means the app does not know who you are, so check the key.' },
        { q: 'Where should you keep an API key?', options: ['In n8n credentials, private', 'In a public post', 'In the workflow name', 'In a WhatsApp group'], answer: 0, explain: 'n8n stores keys as encrypted credentials and leaves them out when you export a workflow.' },
      ],
      real: [
        'In the HTTP Request node, set **Authentication** to **Generic Credential Type**, then choose **Header Auth**.',
        'Click **Create new credential**. **Name** is the header the app asks for (here `x-api-key`; Google uses `X-Goog-Api-Key`). **Value** is your key.',
        'Save it. n8n encrypts it, and you can reuse it in any node.',
        'When you export or share the workflow, the key is **not** included, only the credential\'s name.',
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'http', params: { method: 'GET', url: `${API}/leads`, key: KEY } }, { id: 'n2', type: 'sheets', params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'p3-post',
      title: 'Sending Data with POST',
      story: 'Every signup should also go into your CRM, the app where a business keeps its customer list.',
      goal: `POST every signup to ${API}/contacts (with your key), then post to Slack exactly: Saved Asha as C-1001`,
      meet: [],
      workshops: ['w6-lead-alert'],
      apiKey: true,
      allowed: ['http', 'slack'],
      fields: ['name', 'phone', 'contact_id', 'status'],
      trigger: {
        label: 'Website form: new signups',
        items: [
          { id: 1, name: 'Asha', phone: '+91 98450 11111' },
          { id: 2, name: 'Ravi', phone: '+91 98450 22222' },
          { id: 3, name: 'Meera', phone: '+91 98450 33333' },
        ],
      },
      expect: { slackMessages: ['Saved Asha as C-1001', 'Saved Ravi as C-1002', 'Saved Meera as C-1003'] },
      steps: finalize([
        read('So far we **asked** for data with GET. Now we **send** data with **POST**. Each signup\'s details travel to the app inside the request, in the **body**, like a letter inside an envelope.', '#brief .data'),
        act('Add an **HTTP Request** node and a **Slack** node. Wire **Trigger → HTTP Request → Slack**.', '#palette', (c) => H.edge(c, 'trigger', 'out', 'http') && H.edge(c, 'http', 'out', 'slack')),
        act(`Set the method to **POST**, the URL to **${API}/contacts**, and paste your API key.`, '.node-http [data-key="method"]', (c) => H.param(c, 'http', 'method') === 'POST' && isUrl(c, '/contacts') && keyOk(c)),
        act('The app will answer each signup with a new **contact_id**. Use it in Slack: type exactly **Saved {{name}} as {{contact_id}}**', '.node-slack [data-key="message"]', (c) => H.text(c, 'slack', 'message').includes('{{contact_id}}')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click the **HTTP Request** title bar. The app's answer (the response) replaced each item, adding **contact_id** and **status**.", '.node-http .node-head', (c) => H.inspected(c, 'http')),
      ]),
      recap: [
        'Each signup went out in the body of a POST, and the app answered with a contact number for it.',
        'Wrong method? The app says 405 Method Not Allowed. Wrong path? 404 Not Found.',
      ],
      quiz: [
        { q: 'You want to ADD a new contact to a CRM. Which method?', options: ['POST', 'GET', 'None', 'IF'], answer: 0, explain: 'POST sends data for the app to save.' },
        { q: 'After an HTTP Request runs, what do the next nodes receive?', options: ["The app's answer (the response)", 'Nothing', 'Only the trigger data', 'The API key'], answer: 0, explain: 'The response becomes the new items, so you can use fields like contact_id.' },
      ],
      real: [
        'Method **POST**, with the URL from the app\'s API docs.',
        'Turn on **Send Body** and set **Body Content Type** to **JSON**. Then pick **Using Fields Below** and add each field (name `name`, value `{{ $json.name }}`), or pick **Using JSON** and paste a template.',
        'Use the same Header Auth credential for the key.',
        '200 or 201 means saved. 400 means the app didn\'t like the body: read its message, it usually says which field is wrong.',
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'http', params: { method: 'POST', url: `${API}/contacts`, key: KEY } }, { id: 'n2', type: 'slack', params: { message: 'Saved {{name}} as {{contact_id}}' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'p4-query',
      title: 'Searching with the URL',
      story: 'A places API knows every local business. You just have to ask the right question.',
      goal: `Search for dentists in Hubballi with GET ${API}/places?city={{city}}&type={{category}} (and your key), and save every result to Google Sheets.`,
      meet: [],
      apiKey: true,
      allowed: ['http', 'sheets'],
      fields: ['name', 'phone', 'website', 'rating'],
      trigger: { label: 'Settings: what to search for', items: [{ id: 1, city: 'Hubballi', category: 'dentist' }] },
      expect: { sheetsIds: [301, 302, 303, 304, 305] },
      steps: finalize([
        read('To **search**, you add questions to the end of the URL. After a **?** come **query parameters**, written as name=value and joined with **&**, like `?city=Hubballi&type=dentist`.', '#brief .data'),
        read('Even better, put **expressions** in the URL: `?city={{city}}&type={{category}}`. Change the settings and the same workflow searches any city for any business.', '#brief .data'),
        act('Add **HTTP Request** and **Google Sheets**, and wire **Trigger → HTTP Request → Google Sheets**.', '#palette', (c) => H.edge(c, 'trigger', 'out', 'http') && H.edge(c, 'http', 'out', 'sheets')),
        act(`Method **GET**, URL **${API}/places?city={{city}}&type={{category}}**, plus your API key.`, '.node-http [data-key="url"]',
          (c) => H.param(c, 'http', 'method') === 'GET' && url(c).startsWith((API + '/places?').toLowerCase()) && url(c).includes('{{city}}') && url(c).includes('{{category}}') && keyOk(c)),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act('Click **HTTP Request**: 1 search went in, 5 dentists came out.', '.node-http .node-head', (c) => H.inspected(c, 'http')),
      ]),
      recap: [
        '{{city}} and {{category}} were filled in from the settings, so the URL asked for dentists in Hubballi.',
        'Leave out ?city and this API answers 400 Bad Request: it can\'t search without knowing where.',
      ],
      quiz: [
        { q: 'In ?city=Pune&type=cafe, what does & do?', options: ['Joins two query parameters', 'Ends the URL', 'Adds a key', 'Nothing'], answer: 0, explain: '& separates the name=value pairs that come after the ?.' },
        { q: 'Why put {{city}} in the URL?', options: ['So one workflow can search any city from the settings', 'It looks nicer', 'APIs need curly braces', 'To hide the key'], answer: 0, explain: 'The expression is filled in from each item.' },
      ],
      real: [
        'Type the URL with n8n expressions: `https://…/search?city={{ $json.city }}`. In real n8n you write `$json.` before the field name.',
        'Or turn on **Send Query Parameters** and add them one by one (name `city`, value `{{ $json.city }}`). n8n builds the ? and & for you.',
      ],
      solution: {
        nodes: [{ id: 'trigger', type: 'trigger' }, { id: 'n1', type: 'http', params: { method: 'GET', url: `${API}/places?city={{city}}&type={{category}}`, key: KEY } }, { id: 'n2', type: 'sheets', params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'p5-lead-finder',
      title: 'Build It: Lead Finder',
      story: "A web designer's best customer is a busy local business with no website. Find them automatically every Monday, and you have a lead list people pay for.",
      goal: 'Find dentists in Hubballi that have NO website and save only those to Google Sheets.',
      meet: [],
      apiKey: true,
      workshops: ['w1-lead-finder', 'w5-places-leads'],
      allowed: ['http', 'if', 'sheets'],
      fields: ['name', 'phone', 'website', 'rating'],
      trigger: { label: 'Every Monday 9:00 (Schedule) + settings', items: [{ id: 1, city: 'Hubballi', category: 'dentist' }] },
      expect: { sheetsIds: [301, 303, 305] },
      steps: finalize([
        read('Time to build something people pay for. Search for businesses, keep only the ones **without a website**, and save them as leads.', '#brief .goal'),
        act('Add **HTTP Request**, **IF** and **Google Sheets** nodes.', '#palette', (c) => H.has(c, 'http') && H.has(c, 'if') && H.has(c, 'sheets')),
        act(`Set up the search like last time: **GET**, URL **${API}/places?city={{city}}&type={{category}}**, and your key.`, '.node-http [data-key="url"]',
          (c) => H.param(c, 'http', 'method') === 'GET' && url(c).includes('/places?') && url(c).includes('{{city}}') && keyOk(c)),
        act('In the IF node pick the field **website** and the operator **is empty**. No value needed: it just asks "is this blank?"', '.node-if [data-key="op"]', (c) => H.param(c, 'if', 'field') === 'website' && H.param(c, 'if', 'op') === 'is empty'),
        act('Wire **Trigger → HTTP Request → IF**, then the green **true** dot to **Google Sheets**.', '.node-if .port.out[data-port="true"]',
          (c) => H.edge(c, 'trigger', 'out', 'http') && H.edge(c, 'http', 'out', 'if') && H.edge(c, 'if', 'true', 'sheets')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act("Click **Google Sheets**: 3 dentists with no website. That's your lead list!", '.node-sheets .node-head', (c) => H.inspected(c, 'sheets')),
      ]),
      recap: [
        '5 dentists found. 2 already had a website, 3 did not. Those 3 are your leads.',
        'In real n8n this runs every Monday by itself. Download the real version below and follow the picture guide to import it.',
      ],
      quiz: [
        { q: 'Why keep only businesses WITHOUT a website?', options: ['They are the ones who might pay for one', 'They are closed', 'They have no phone', 'The API needs it'], answer: 0, explain: 'A lead list is only valuable if each lead might actually buy.' },
        { q: 'The IF operator "is empty" needs…', options: ['Only a field', 'A field and a value', 'An API key', 'Nothing at all'], answer: 0, explain: 'It checks whether that field is blank, so no value is needed.' },
      ],
      real: [
        'Trigger: **Schedule Trigger**, every week, Monday, 9am.',
        'An **Edit Fields** node holds the settings (city, category), so changing them is easy.',
        'Search: free with OpenStreetMap (no key), or Google Places with an API key in a Header Auth credential. Both are ready in the Workshop.',
        'Filter: **IF** with the website field and **is empty**, or a small **Code** node.',
        'Save: **Google Sheets → Append Row**. Connect your Google account once and pick the sheet.',
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'http', params: { method: 'GET', url: `${API}/places?city={{city}}&type={{category}}`, key: KEY } },
          { id: 'n2', type: 'if', params: { field: 'website', op: 'is empty', value: '' } },
          { id: 'n3', type: 'sheets', params: {} },
        ],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }, { from: 'n2', port: 'true', to: 'n3' }],
      },
    },
    {
      id: 'p6-whatsapp-bot',
      title: 'Build It: WhatsApp Auto-Reply Bot',
      story: 'A dental clinic gets the same WhatsApp questions all day: "What are your prices?" "Are you open?" A bot that answers instantly, even at midnight, is easy to sell.',
      goal: 'Reply to every message automatically. Messages that mention "price" get the price list; everyone else gets your opening hours. Every reply greets the person by name and goes to their own number ({{from}}).',
      meet: ['whatsapp'],
      workshops: ['w4-whatsapp-bot'],
      allowed: ['if', 'whatsapp'],
      fields: ['name', 'from', 'text'],
      trigger: {
        label: 'WhatsApp: incoming messages',
        items: [
          { id: 1, name: 'Asha', from: '+91 98450 11111', text: 'Hi! What are your prices for cleaning?' },
          { id: 2, name: 'Ravi', from: '+91 98450 22222', text: 'Are you open on Sunday?' },
          { id: 3, name: 'Meera', from: '+91 98450 33333', text: 'price of whitening?' },
          { id: 4, name: 'Kiran', from: '+91 98450 44444', text: 'Where is the clinic?' },
        ],
      },
      expect: { whatsapp: [{ ids: [1, 3], mustInclude: ['price'], personal: true }, { ids: [2, 4], mustInclude: ['open'], personal: true }] },
      steps: finalize([
        read('Look at the incoming messages on the left. Each one has the person\'s **name**, their number (**from**) and the **text** they sent.', '#brief .data'),
        act('Add an **IF** node and **two WhatsApp** nodes, one for each kind of answer.', '#palette', (c) => H.has(c, 'if') && count(c, 'whatsapp') >= 2),
        act('In the IF node: field **text**, operator **contains**, value **price**.', '.node-if [data-key="field"]',
          (c) => H.param(c, 'if', 'field') === 'text' && H.param(c, 'if', 'op') === 'contains' && low(c, 'if', 'value') === 'price'),
        act('Wire **Trigger → IF**. Then the green **true** dot to one WhatsApp node, and the red **false** dot to the other.', '.node-if .port.out[data-port="true"]',
          (c) => H.edge(c, 'trigger', 'out', 'if') && H.edge(c, 'if', 'true', 'whatsapp') && H.edge(c, 'if', 'false', 'whatsapp')),
        act('In **both** WhatsApp nodes, set **To** to **{{from}}**, so each reply goes back to whoever wrote.', '.node-whatsapp [data-key="to"]',
          (c) => count(c, 'whatsapp') >= 2 && all(c, 'whatsapp').every((n) => String(n.params.to || '').includes('{{from}}'))),
        act('Write the replies. On the **true** one: **Hi {{name}}! Our price list: cleaning ₹500, whitening ₹2500.** On the **false** one: **Hi {{name}}! We are open Mon–Sat, 9am–7pm.**', '.node-whatsapp [data-key="message"]',
          (c) => count(c, 'whatsapp') >= 2 && all(c, 'whatsapp').every((n) => String(n.params.message || '').includes('{{name}}'))),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act('Click a **WhatsApp** title bar to read the replies. Four customers answered in one second.', '.node-whatsapp .node-head', (c) => H.inspected(c, 'whatsapp')),
      ]),
      recap: [
        'Asha and Meera asked about prices and got the price list. Ravi and Kiran got the opening hours. Everyone was greeted by name.',
        'In real n8n, the WhatsApp Trigger wakes the workflow the moment a message arrives. The real version is in the Workshop.',
      ],
      quiz: [
        { q: 'Why put {{from}} in the "To" box?', options: ['So each reply goes back to the person who wrote', 'To send it to everyone', 'To hide the number', 'It is the API key'], answer: 0, explain: '{{from}} is filled in with each sender\'s own number.' },
        { q: 'Kiran asks "Where is the clinic?". Which reply does he get?', options: ['Opening hours (false branch)', 'Price list (true branch)', 'No reply', 'Both'], answer: 0, explain: 'His message does not contain "price", so it goes down the false branch.' },
      ],
      real: [
        'You need a **Meta developer app** with **WhatsApp** added, a test phone number, and a **permanent access token** (Meta calls it a System User token).',
        'Trigger: **WhatsApp Trigger** (On messages). It gives each message\'s text at `{{ $json.messages[0].text.body }}` and the sender at `{{ $json.messages[0].from }}`.',
        'Reply: **WhatsApp Business Cloud → Send Message**. Pick your **Phone Number ID**, set the recipient to the sender, and write the text.',
        'Rule of thumb: replying to someone who messaged you in the last 24 hours is the cheap and easy case. Messaging people first needs approved **templates** and can cost money.',
      ],
      solution: {
        nodes: [
          { id: 'trigger', type: 'trigger' },
          { id: 'n1', type: 'if', params: { field: 'text', op: 'contains', value: 'price' } },
          { id: 'n2', type: 'whatsapp', params: { to: '{{from}}', message: 'Hi {{name}}! Our price list: cleaning ₹500, whitening ₹2500.' } },
          { id: 'n3', type: 'whatsapp', params: { to: '{{from}}', message: 'Hi {{name}}! We are open Mon–Sat, 9am–7pm.' } },
        ],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'true', to: 'n2' }, { from: 'n1', port: 'false', to: 'n3' }],
      },
    },
  ];

  PRO.forEach((l) => { l.kind = 'lesson'; l.tier = 'pro'; });
  NQ.PRO = PRO;
  NQ.LEVELS.push(...PRO);
  if (typeof module !== 'undefined' && module.exports) module.exports = PRO;
})();
