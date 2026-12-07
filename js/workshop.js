/* Node Quest Workshop: real, useful builds. Each one ships an importable n8n workflow (JSON),
   a setup checklist and a short "how to sell this" card. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const node = (n, name, type, typeVersion, position, parameters, extra) =>
    Object.assign({ parameters, id: uid(n), name, type, typeVersion, position }, extra || {});
  const link = (node, type) => ({ node, type: type || 'main', index: 0 });

  /* ---------- 1. Lead Finder ---------- */
  function leadFinder() {
    const names = ['Every Monday 9am', 'Settings', 'Search OpenStreetMap', 'Keep businesses without a website', 'Save to Google Sheets'];
    return {
      name: 'Node Quest - Lead Finder',
      nodes: [
        node(1, names[0], 'n8n-nodes-base.scheduleTrigger', 1.2, [0, 0],
          { rule: { interval: [{ field: 'weeks', triggerAtDay: [1], triggerAtHour: 9 }] } }),
        node(2, names[1], 'n8n-nodes-base.set', 3.4, [220, 0], {
          assignments: { assignments: [
            { id: uid(101), name: 'city', value: 'Hubballi', type: 'string' },
            { id: uid(102), name: 'category', value: 'dentist', type: 'string' },
          ] },
          options: {},
        }),
        node(3, names[2], 'n8n-nodes-base.httpRequest', 4.2, [440, 0], {
          method: 'POST',
          url: 'https://overpass-api.de/api/interpreter',
          sendBody: true,
          contentType: 'form-urlencoded',
          specifyBody: 'keypair',
          bodyParameters: { parameters: [{
            name: 'data',
            value: '={{ \'[out:json][timeout:25];area[name="\' + $json.city + \'"]->.a;nwr["amenity"="\' + $json.category + \'"](area.a);out tags 80;\' }}',
          }] },
          options: {},
        }),
        node(4, names[3], 'n8n-nodes-base.code', 2, [660, 0], {
          jsCode: [
            "const elements = $input.first().json.elements || [];",
            "const today = new Date().toISOString().slice(0, 10);",
            "return elements",
            "  .filter((e) => e.tags && e.tags.name && !e.tags.website && !e.tags['contact:website'])",
            "  .map((e) => ({ json: {",
            "    name: e.tags.name,",
            "    phone: e.tags.phone || e.tags['contact:phone'] || '',",
            "    address: [e.tags['addr:street'], e.tags['addr:city']].filter(Boolean).join(', '),",
            "    type: e.tags.amenity || '',",
            "    found_on: today,",
            "  } }));",
          ].join('\n'),
        }),
        node(5, names[4], 'n8n-nodes-base.googleSheets', 4.5, [880, 0], {
          operation: 'append',
          documentId: { __rl: true, value: 'PASTE_YOUR_GOOGLE_SHEET_URL_HERE', mode: 'url' },
          sheetName: { __rl: true, value: 'Sheet1', mode: 'name' },
          columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] },
          options: {},
        }),
      ],
      connections: {
        [names[0]]: { main: [[link(names[1])]] },
        [names[1]]: { main: [[link(names[2])]] },
        [names[2]]: { main: [[link(names[3])]] },
        [names[3]]: { main: [[link(names[4])]] },
      },
      pinData: {},
      settings: { executionOrder: 'v1' },
    };
  }

  /* ---------- 2. AI Chatbot ---------- */
  function chatbot() {
    const trig = 'When chat message received', agent = 'Support Agent', model = 'Google Gemini Chat Model', mem = 'Remember last 10 messages';
    return {
      name: 'Node Quest - AI Chatbot',
      nodes: [
        node(1, trig, '@n8n/n8n-nodes-langchain.chatTrigger', 1.1, [0, 0], { public: true, options: {} }, { webhookId: uid(901) }),
        node(2, agent, '@n8n/n8n-nodes-langchain.agent', 1.7, [260, 0], {
          options: { systemMessage: 'You are a friendly assistant for YOUR BUSINESS NAME. Answer only using the facts below. If you do not know, say you will pass the question to a human and ask for the visitor\'s phone number or email.\n\nBUSINESS FACTS:\n- Opening hours: 9am to 7pm, Monday to Saturday\n- Address: PASTE YOUR ADDRESS\n- Services and prices: PASTE YOUR LIST\n- Booking: PASTE HOW TO BOOK' },
        }),
        node(3, model, '@n8n/n8n-nodes-langchain.lmChatGoogleGemini', 1, [200, 240], { options: {} }),
        node(4, mem, '@n8n/n8n-nodes-langchain.memoryBufferWindow', 1.3, [380, 240], { contextWindowLength: 10 }),
      ],
      connections: {
        [trig]: { main: [[link(agent)]] },
        [model]: { ai_languageModel: [[link(agent, 'ai_languageModel')]] },
        [mem]: { ai_memory: [[link(agent, 'ai_memory')]] },
      },
      pinData: {},
      settings: { executionOrder: 'v1' },
    };
  }

  /* ---------- 3. Appointment Bot ---------- */
  function appointment() {
    const hook = 'Booking form webhook', cal = 'Add to Google Calendar', reply = 'Tell the visitor it worked';
    return {
      name: 'Node Quest - Appointment Bot',
      nodes: [
        node(1, hook, 'n8n-nodes-base.webhook', 2, [0, 0],
          { httpMethod: 'POST', path: 'book-appointment', responseMode: 'responseNode', options: {} }, { webhookId: uid(902) }),
        node(2, cal, 'n8n-nodes-base.googleCalendar', 1.3, [240, 0], {
          calendar: { __rl: true, value: 'primary', mode: 'list' },
          start: '={{ $json.body.start }}',
          end: '={{ $json.body.end }}',
          additionalFields: {
            summary: '={{ "Appointment: " + $json.body.name }}',
            description: '={{ "Phone: " + $json.body.phone + "\\nService: " + $json.body.service }}',
          },
        }),
        node(3, reply, 'n8n-nodes-base.respondToWebhook', 1.1, [480, 0], {
          respondWith: 'json',
          responseBody: '={{ { ok: true, message: "Booked! See you soon." } }}',
          options: {},
        }),
      ],
      connections: {
        [hook]: { main: [[link(cal)]] },
        [cal]: { main: [[link(reply)]] },
      },
      pinData: {},
      settings: { executionOrder: 'v1' },
    };
  }

  const WORKSHOPS = [
    {
      id: 'w1-lead-finder',
      title: 'Lead Finder',
      tier: 'workshop',
      icon: '🔎',
      pitch: 'Finds local businesses that have NO website and saves them to a sheet, every Monday, by itself.',
      who: 'Freelancers and small web agencies who need a steady list of people to contact. It is also a service you can sell: "I will send you 50 fresh local leads every week."',
      flow: ['⏰ Every Monday', '⚙️ Pick city + business type', '🌍 Search OpenStreetMap (free)', '🧹 Keep ones with no website', '📊 Save to Google Sheets'],
      free: 'OpenStreetMap data is free and needs no account. Google Sheets is free.',
      setup: [
        'Install n8n (self-hosted on your laptop is fine to start) and open it.',
        'In n8n, click Create workflow, then the ⋯ menu, then Import from file, and choose the downloaded JSON.',
        'Open the Settings node and change city and category (for example Hubballi + dentist). Categories use OpenStreetMap "amenity" names: dentist, restaurant, cafe, pharmacy, bank, clinic.',
        'Open the Google Sheets node, connect your Google account, and paste the URL of an empty sheet. Give the first row these headings: name, phone, address, type, found_on.',
        'Click Execute workflow. Check the sheet fills with businesses.',
        'Switch the workflow to Active so it runs every Monday on its own.',
      ],
      sell: {
        offer: 'A weekly list of local businesses that have no website, with phone numbers, ready for you to call.',
        buyers: 'Web designers, SEO freelancers, social media agencies, printing and signage shops.',
        pitch: 'Hi! I built a small system that finds local businesses without a website and sends their phone numbers to a sheet every Monday. Want a free sample list for your city?',
        pricing: 'Start with a free sample list to prove it works. Then offer a monthly plan and adjust the price to what your local market will pay.',
        honest: 'OpenStreetMap does not know every business. Expect a partial list, so always tell buyers it is a starting point to call, not a full directory.',
      },
      build: leadFinder,
    },
    {
      id: 'w2-chatbot',
      title: 'AI Chatbot',
      tier: 'workshop',
      icon: '💬',
      pitch: 'A website chat assistant that answers customers using only your business facts, remembers the conversation, and hands off to a human when unsure.',
      who: 'Clinics, gyms, salons, coaching classes and shops that get the same questions again and again (timings, prices, location).',
      flow: ['💬 Visitor sends a message', '🧠 AI agent reads your business facts', '✨ Gemini writes the reply', '🗂️ Remembers the last 10 messages'],
      free: 'Google Gemini has a free tier through Google AI Studio. n8n self-hosted is free.',
      setup: [
        'Import the JSON into n8n (Create workflow, ⋯ menu, Import from file).',
        'Get a free key from Google AI Studio and add it as a Google Gemini credential in the Gemini node.',
        'If the model name shows an error, open the Gemini node and choose any current Flash model from the dropdown.',
        'Open the Support Agent node and replace every PASTE ... line in the system message with the real business facts. The more specific, the better.',
        'Click Open chat at the bottom of n8n and test it with 5 real customer questions. Fix the facts where it gets confused.',
        'To put it on a website, open the Chat Trigger node, turn on Make Chat Publicly Available, copy its URL and share it, or embed it with the @n8n/chat widget.',
      ],
      sell: {
        offer: 'A chat assistant on the website that answers common questions 24/7 and collects contact details when it cannot help.',
        buyers: 'Local clinics, gyms, salons, tuition centres, restaurants.',
        pitch: 'Hi! Customers ask you the same 10 questions daily. I can set up a chat assistant on your website that answers them instantly, even at night. Can I show you a demo with your own timings and prices?',
        pricing: 'Charge a one-time setup fee plus a small monthly fee for upkeep. Check what similar local services cost before quoting.',
        honest: 'Never promise it is always right. Tell clients you will test it with their real questions first, and that it passes unknown questions to a human.',
      },
      build: chatbot,
    },
    {
      id: 'w3-appointments',
      title: 'Appointment Bot',
      tier: 'workshop',
      icon: '📅',
      pitch: 'Takes a booking form submission and puts it straight into Google Calendar, then confirms to the visitor.',
      who: 'Anyone who books time: salons, doctors, tutors, photographers, consultants.',
      flow: ['🌐 Booking form sends data', '📅 Event created in Google Calendar', '✅ Visitor gets a confirmation'],
      free: 'Google Calendar is free. n8n self-hosted is free.',
      setup: [
        'Import the JSON into n8n.',
        'Open the Google Calendar node and connect your Google account. Choose the calendar to book into.',
        'Open the Webhook node and copy the Test URL.',
        'Send a test booking from a terminal or Postman: a POST with JSON body {"name":"Asha","phone":"98450 00000","service":"Haircut","start":"2026-12-20T10:00:00+05:30","end":"2026-12-20T10:30:00+05:30"}.',
        'Check the event appears in your calendar and the visitor gets the confirmation reply.',
        'Point your website booking form at the Production URL, then Activate the workflow.',
      ],
      sell: {
        offer: 'Bookings from the website land in the owner\'s calendar automatically, with no phone tag.',
        buyers: 'Salons, clinics, tutors, photographers, trainers.',
        pitch: 'Hi! Right now you note bookings on paper or WhatsApp. I can make your website booking form drop appointments straight into your Google Calendar. Want me to set it up for one service as a trial?',
        pricing: 'Offer a small fixed setup fee and a simple monthly support plan. Adjust to your local market.',
        honest: 'This version does not check for clashes. Tell clients that, and offer a clash check as a paid upgrade.',
      },
      build: appointment,
    },
  ];
  WORKSHOPS.forEach((w) => { w.kind = 'workshop'; w.build_ = w.build; delete w.build; w.workflow = w.build_; delete w.build_; });

  // lessons-style fields the UI and tests rely on
  WORKSHOPS.forEach((w) => { w.build = false; w.story = w.pitch; w.goal = 'Import it into n8n and run it for real.'; });
  NQ.WORKSHOPS = WORKSHOPS;
  NQ.LEVELS.push(...WORKSHOPS);
  if (typeof module !== 'undefined' && module.exports) module.exports = WORKSHOPS;
})();
