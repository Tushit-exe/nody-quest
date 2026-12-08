/* Nody Quest Workshop: real, useful builds. Each one ships an importable n8n workflow (JSON),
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
      name: 'Nody Quest - Lead Finder',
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
        }, { retryOnFail: true, maxTries: 3 }),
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
      name: 'Nody Quest - AI Chatbot',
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
      name: 'Nody Quest - Appointment Bot',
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

  /* ---------- 4. WhatsApp Auto-Reply Bot ---------- */
  function whatsappBot() {
    const trig = 'WhatsApp message received', only = 'Only real text messages', ask = 'Asks about price?',
      prices = 'Send price list', hours = 'Send opening hours';
    const cond = (n, left, op, right) => ({
      conditions: {
        options: { caseSensitive: false, leftValue: '', typeValidation: 'loose', version: 2 },
        conditions: [Object.assign({ id: uid(n), leftValue: left, operator: op }, right === undefined ? {} : { rightValue: right })],
        combinator: 'and',
      },
      looseTypeValidation: true,
      options: { ignoreCase: true },
    });
    const send = (n, name, pos, text) => node(n, name, 'n8n-nodes-base.whatsApp', 1, pos, {
      operation: 'send',
      phoneNumberId: 'PASTE_YOUR_PHONE_NUMBER_ID',
      recipientPhoneNumber: '={{ $json.messages[0].from }}',
      textBody: text,
      additionalFields: {},
    });
    return {
      name: 'Nody Quest - WhatsApp Auto-Reply Bot',
      nodes: [
        node(1, trig, 'n8n-nodes-base.whatsAppTrigger', 1, [0, 0], { updates: ['messages'] }, { webhookId: uid(903) }),
        node(2, only, 'n8n-nodes-base.filter', 2.2, [220, 0],
          cond(211, '={{ $json.messages?.[0]?.text?.body }}', { type: 'string', operation: 'exists', singleValue: true })),
        node(3, ask, 'n8n-nodes-base.if', 2.2, [440, 0],
          cond(212, '={{ $json.messages[0].text.body }}', { type: 'string', operation: 'contains' }, 'price')),
        send(4, prices, [680, -100], '=Hi {{ $json.contacts?.[0]?.profile?.name || "there" }}! Our price list: cleaning ₹500, whitening ₹2500. Reply BOOK to book a visit.'),
        send(5, hours, [680, 100], '=Hi {{ $json.contacts?.[0]?.profile?.name || "there" }}! We are open Mon–Sat, 9am–7pm. A team member will reply soon.'),
      ],
      connections: {
        [trig]: { main: [[link(only)]] },
        [only]: { main: [[link(ask)]] },
        [ask]: { main: [[link(prices)], [link(hours)]] },
      },
      pinData: {},
      settings: { executionOrder: 'v1' },
    };
  }

  /* ---------- 5. Lead Finder with Google Places (API key) ---------- */
  function placesLeads() {
    const names = ['Every Monday 9am', 'Settings', 'Search Google Places', 'Keep businesses without a website', 'Save to Google Sheets'];
    return {
      name: 'Nody Quest - Lead Finder (Google Places)',
      nodes: [
        node(1, names[0], 'n8n-nodes-base.scheduleTrigger', 1.2, [0, 0],
          { rule: { interval: [{ field: 'weeks', triggerAtDay: [1], triggerAtHour: 9 }] } }),
        node(2, names[1], 'n8n-nodes-base.set', 3.4, [220, 0], {
          assignments: { assignments: [
            { id: uid(111), name: 'city', value: 'Hubballi', type: 'string' },
            { id: uid(112), name: 'category', value: 'dentist', type: 'string' },
          ] },
          options: {},
        }),
        node(3, names[2], 'n8n-nodes-base.httpRequest', 4.2, [440, 0], {
          method: 'POST',
          url: 'https://places.googleapis.com/v1/places:searchText',
          authentication: 'genericCredentialType',
          genericAuthType: 'httpHeaderAuth',
          sendHeaders: true,
          headerParameters: { parameters: [{
            name: 'X-Goog-FieldMask',
            value: 'places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.rating',
          }] },
          sendBody: true,
          specifyBody: 'json',
          jsonBody: '={{ JSON.stringify({ textQuery: $json.category + " in " + $json.city }) }}',
          options: {},
        }, { retryOnFail: true, maxTries: 3 }),
        node(4, names[3], 'n8n-nodes-base.code', 2, [660, 0], {
          jsCode: [
            "const places = $input.first().json.places || [];",
            "const today = new Date().toISOString().slice(0, 10);",
            "return places",
            "  .filter((p) => !p.websiteUri)",
            "  .map((p) => ({ json: {",
            "    name: (p.displayName && p.displayName.text) || '',",
            "    phone: p.nationalPhoneNumber || '',",
            "    address: p.formattedAddress || '',",
            "    rating: p.rating || '',",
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

  /* ---------- 6. Instant New-Lead Alert ---------- */
  function leadAlert() {
    const hook = 'New lead from website', save = 'Save the lead', mail = 'Email the owner', reply = 'Thank the visitor';
    const body = (f) => `$('${hook}').item.json.body.${f}`;
    return {
      name: 'Nody Quest - Instant New-Lead Alert',
      nodes: [
        node(1, hook, 'n8n-nodes-base.webhook', 2, [0, 0],
          { httpMethod: 'POST', path: 'new-lead', responseMode: 'responseNode', options: {} }, { webhookId: uid(904) }),
        node(2, save, 'n8n-nodes-base.googleSheets', 4.5, [240, 0], {
          operation: 'append',
          documentId: { __rl: true, value: 'PASTE_YOUR_GOOGLE_SHEET_URL_HERE', mode: 'url' },
          sheetName: { __rl: true, value: 'Sheet1', mode: 'name' },
          columns: {
            mappingMode: 'defineBelow',
            value: {
              name: `={{ ${body('name')} }}`,
              phone: `={{ ${body('phone')} }}`,
              need: `={{ ${body('need')} }}`,
              received: '={{ $now.toISO() }}',
            },
            matchingColumns: [],
            schema: [],
          },
          options: {},
        }),
        node(3, mail, 'n8n-nodes-base.gmail', 2.1, [480, 0], {
          sendTo: 'PASTE_THE_OWNER_EMAIL',
          subject: `={{ "New lead: " + ${body('name')} }}`,
          emailType: 'text',
          message: `={{ "Call them now!\\nName: " + ${body('name')} + "\\nPhone: " + ${body('phone')} + "\\nNeeds: " + ${body('need')} }}`,
          options: {},
        }),
        node(4, reply, 'n8n-nodes-base.respondToWebhook', 1.1, [720, 0], {
          respondWith: 'json',
          responseBody: '={{ { ok: true, message: "Thanks! We will call you shortly." } }}',
          options: {},
        }),
      ],
      connections: {
        [hook]: { main: [[link(save)]] },
        [save]: { main: [[link(mail)]] },
        [mail]: { main: [[link(reply)]] },
      },
      pinData: {},
      settings: { executionOrder: 'v1' },
    };
  }

  /* ---------- 7. AI Review Replies ---------- */
  function reviewReplies() {
    const form = 'Paste a new review', agent = 'Draft the reply', model = 'Google Gemini Chat Model', save = 'Save draft for approval';
    const f = (k) => `$('${form}').item.json.${k}`;
    return {
      name: 'Nody Quest - AI Review Replies',
      nodes: [
        node(1, form, 'n8n-nodes-base.formTrigger', 2.2, [0, 0], {
          formTitle: 'New Google review',
          formDescription: 'Paste a review and get a reply draft in the sheet.',
          formFields: { values: [
            { fieldLabel: 'name', placeholder: 'Customer name', requiredField: true },
            { fieldLabel: 'stars', fieldType: 'number', placeholder: '1 to 5' },
            { fieldLabel: 'review', fieldType: 'textarea', requiredField: true },
          ] },
          options: {},
        }, { webhookId: uid(905) }),
        node(2, agent, '@n8n/n8n-nodes-langchain.agent', 1.7, [260, 0], {
          promptType: 'define',
          text: '={{ $json.name }} gave {{ $json.stars }} stars and wrote: {{ $json.review }}',
          options: { systemMessage: 'You reply to Google reviews for PASTE_BUSINESS_NAME. Write 2 or 3 warm, natural sentences. Use the customer\'s first name. Thank happy customers and mention something specific they liked. Apologise sincerely to unhappy customers and invite them to call PASTE_PHONE so you can make it right. Never offer refunds or discounts. Never argue. Sign as Team PASTE_BUSINESS_NAME.' },
        }),
        node(3, model, '@n8n/n8n-nodes-langchain.lmChatGoogleGemini', 1, [200, 240], { options: {} }),
        node(4, save, 'n8n-nodes-base.googleSheets', 4.5, [560, 0], {
          operation: 'append',
          documentId: { __rl: true, value: 'PASTE_YOUR_GOOGLE_SHEET_URL_HERE', mode: 'url' },
          sheetName: { __rl: true, value: 'Sheet1', mode: 'name' },
          columns: {
            mappingMode: 'defineBelow',
            value: {
              name: `={{ ${f('name')} }}`,
              stars: `={{ ${f('stars')} }}`,
              review: `={{ ${f('review')} }}`,
              draft_reply: '={{ $json.output }}',
              approved: 'no',
            },
            matchingColumns: [],
            schema: [],
          },
          options: {},
        }),
      ],
      connections: {
        [form]: { main: [[link(agent)]] },
        [model]: { ai_languageModel: [[link(agent, 'ai_languageModel')]] },
        [agent]: { main: [[link(save)]] },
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
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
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
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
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
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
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
    {
      id: 'w4-whatsapp-bot',
      title: 'WhatsApp Auto-Reply Bot',
      tier: 'workshop',
      icon: '🟢',
      pitch: 'Answers customer WhatsApp messages instantly: people asking about prices get the price list, everyone else gets the opening hours.',
      who: 'Clinics, salons, gyms, coaching classes and shops whose phone buzzes all day with the same questions.',
      flow: ['🟢 Customer sends a WhatsApp', '🧹 Ignore delivery receipts', '🔀 Mentions "price"?', '💬 Reply with prices or hours'],
      free: 'The WhatsApp Business Platform lets you reply to customers who message first. Check Meta\'s current pricing page before promising "free" to a client. n8n self-hosted is free.',
      setup: [
        'Go to developers.facebook.com, create an app of type Business, and add the WhatsApp product. Meta gives you a free test phone number.',
        'In WhatsApp > API Setup, copy the Phone Number ID. Create a permanent access token (Business settings > System users > Generate token, with whatsapp_business_messaging permission).',
        'Import the JSON into n8n (see the picture guide). In the WhatsApp Trigger node, create a WhatsApp OAuth credential with your App ID and App Secret.',
        'In both Send nodes, create a WhatsApp API credential with the access token, and replace PASTE_YOUR_PHONE_NUMBER_ID with your Phone Number ID.',
        'Change the two reply texts to the real business\'s prices and hours.',
        'Activate the workflow (newer n8n: Publish). The WhatsApp Trigger only works on a public n8n address (n8n Cloud, or self-hosted with a domain).',
        'From your own phone, message the test number "what are your prices?" and then "are you open?". Check both replies arrive.',
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
      ],
      sell: {
        offer: 'Instant WhatsApp replies to the questions customers ask most, 24/7, set up in a day.',
        buyers: 'Dental and skin clinics, salons, gyms, tuition centres, restaurants, local shops.',
        pitch: 'Hi! I noticed customers WhatsApp you a lot about prices and timings. I can set up instant auto-replies so nobody waits, even at night. Want a free demo on a test number with your own price list?',
        pricing: 'A one-time setup fee plus a small monthly fee to keep replies and prices up to date. Start with one or two clients, then adjust.',
        honest: 'It answers simple keyword questions, it does not understand everything. Show the client the demo first, and make sure a human still reads the messages.',
      },
      build: whatsappBot,
    },
    {
      id: 'w5-places-leads',
      title: 'Lead Finder (Google Places)',
      tier: 'workshop',
      icon: '📍',
      pitch: 'The Lead Finder upgraded with Google Places: more businesses, better phone numbers, and practice using a real API key.',
      who: 'Web designers, social media managers and agencies selling to local businesses, plus anyone selling weekly lead lists.',
      flow: ['⏰ Every Monday', '⚙️ City + business type', '📍 Google Places search (API key)', '🧹 Keep ones with no website', '📊 Save to Google Sheets'],
      free: 'Google Maps Platform needs a billing account, but comes with a free monthly usage allowance. Set a budget alert. The OpenStreetMap Lead Finder needs no card at all.',
      setup: [
        'In console.cloud.google.com, create a project, enable "Places API (New)" and create an API key (APIs & Services > Credentials). Restrict the key to Places API.',
        'Set a budget alert under Billing > Budgets & alerts, so you are warned long before any charge.',
        'Import the JSON into n8n. In "Search Google Places", Authentication is already set to Header Auth: create a credential with Name X-Goog-Api-Key and your key as the Value.',
        'Open Settings and set the city and category (any words work, like "dental clinic" or "bakery").',
        'Connect Google Sheets and paste your sheet URL. Row 1 headings: name, phone, address, rating, found_on.',
        'Click Execute workflow and check the sheet. Then activate it to run every Monday.',
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
      ],
      sell: {
        offer: 'A fresh weekly list of local businesses without a website, with phone numbers and ratings.',
        buyers: 'Web designers, SEO freelancers, digital marketing agencies.',
        pitch: 'Hi! Every Monday I can send you a list of local businesses that have no website yet, with their phone numbers. Want a free sample for your city?',
        pricing: 'Give a free sample first. Then a monthly subscription per city and category.',
        honest: 'Google\'s terms limit how long you may store Places data. Use the list to make calls, keep it fresh, and read Google\'s terms before reselling raw data.',
      },
      build: placesLeads,
    },
    {
      id: 'w6-lead-alert',
      title: 'Instant New-Lead Alert',
      tier: 'workshop',
      icon: '🔔',
      pitch: 'The moment someone fills in the website contact form, the lead is saved to a sheet and the owner gets an email to call them right away.',
      who: 'Any business that gets enquiries from its website: clinics, real estate agents, interior designers, coaching classes.',
      flow: ['🌐 Contact form sends a lead', '📊 Saved to Google Sheets', '📧 Owner gets an email', '✅ Visitor gets a thank-you'],
      free: 'Gmail and Google Sheets are free. n8n self-hosted is free.',
      setup: [
        'Import the JSON into n8n.',
        'Connect Google Sheets and paste the sheet URL. Row 1 headings: name, phone, need, received.',
        'Connect Gmail (Sign in with Google) and replace PASTE_THE_OWNER_EMAIL with the owner\'s address.',
        'Open the Webhook node and copy the Test URL. Click "Listen for test event".',
        'Send a test lead from a terminal: curl -X POST <Test URL> -H "Content-Type: application/json" -d \'{"name":"Asha","phone":"98450 11111","need":"Teeth cleaning"}\'',
        'Check the sheet row, the email and the reply. Then activate the workflow and point the website form at the Production URL.',
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
      ],
      sell: {
        offer: 'Never miss a website enquiry: every lead is saved and the owner is told instantly.',
        buyers: 'Clinics, real estate agents, interior designers, tutors, any business with a contact form.',
        pitch: 'Hi! How fast do you reply to website enquiries? People who get a call within minutes are far more likely to book. I can make every new enquiry land in your inbox and a sheet instantly. Want me to set it up?',
        pricing: 'A small one-time setup fee. Add a monthly fee if you also host n8n for them.',
        honest: 'It is only as good as the form feeding it. Test with the real form, and check spam folders on day one.',
      },
      build: leadAlert,
    },
    {
      id: 'w7-review-replies',
      title: 'AI Review Replies',
      tier: 'workshop',
      icon: '⭐',
      pitch: 'Paste a new Google review into a simple form, and a warm, personal reply draft lands in a Google Sheet for the owner to approve and post.',
      who: 'Cafés, restaurants, clinics, salons, hotels: any business with Google reviews it never has time to answer.',
      flow: ['📝 Paste a review into the form', '🤖 AI drafts a reply (Gemini)', '📊 Draft saved to Google Sheets', '👀 Owner approves and posts'],
      free: 'Google Gemini has a free tier through Google AI Studio. Google Sheets and n8n self-hosted are free.',
      setup: [
        'Import the JSON into n8n.',
        'Get a free key at Google AI Studio and create a Google Gemini credential in the Gemini node. If the model shows an error, pick any current Flash model.',
        'Open "Draft the reply" and replace PASTE_BUSINESS_NAME (twice) and PASTE_PHONE in the system message. Add a line about the business\'s tone if it has one.',
        'Make a Google Sheet with row 1: name, stars, review, draft_reply, approved. Connect Google Sheets and paste the sheet URL.',
        'Open the Form Trigger, click Test step, and paste one happy and one angry real review. Read both drafts in the sheet and adjust the system message until they sound like the owner.',
        'Activate the workflow and give the owner the form\'s Production URL (bookmark it on their phone).',
        'Before you go live: click 🩺 Check it with the Doctor on this page and paste your n8n version for a health check.',
      ],
      sell: {
        offer: 'Every Google review answered within a day, in the owner\'s voice, without them writing a word.',
        buyers: 'Cafés, restaurants, clinics, salons and hotels with lots of reviews and few replies.',
        pitch: 'Hi! I saw you have great reviews on Google, but many have no reply yet. Replies help new customers trust you. I can set up a tool that drafts a personal reply to each review for you to approve in one tap. Want to see drafts for your last 5 reviews, free?',
        pricing: 'A small setup fee plus a monthly fee. Or offer it as part of a social media or Google profile package.',
        honest: 'This version needs someone to paste reviews in. Fetching reviews automatically needs the Google Business Profile API, which requires Google\'s approval. Always let the owner approve replies, and never let the AI promise refunds.',
      },
      build: reviewReplies,
    },
  ];
  WORKSHOPS.forEach((w) => { w.kind = 'workshop'; w.build_ = w.build; delete w.build; w.workflow = w.build_; delete w.build_; });

  // lessons-style fields the UI and tests rely on
  WORKSHOPS.forEach((w) => { w.build = false; w.story = w.pitch; w.goal = 'Import it into n8n and run it for real.'; });
  NQ.WORKSHOPS = WORKSHOPS;
  NQ.LEVELS.push(...WORKSHOPS);
  if (typeof module !== 'undefined' && module.exports) module.exports = WORKSHOPS;
})();
