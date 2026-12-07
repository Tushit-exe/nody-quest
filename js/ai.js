/* Node Quest "AI Agents": what AI can do inside a workflow, using a pretend, predictable AI
   (js/mockai.js). The habits are the real ones: clear instructions, the item's data in the
   prompt, facts plus "say you are not sure" to stop made-up answers, and a human checking drafts. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});
  const { H, read, act, finalize } = NQ.lessonKit;

  const all = (c, t) => c.wf.nodes.filter((n) => n.type === t);
  const low = (c, t, k) => H.text(c, t, k).toLowerCase();
  const saw = (c, ev) => !!(c.events && c.events.has(ev));
  const T0 = { id: 'trigger', type: 'trigger', x: 24, y: 170, params: {} };

  const FACTS = 'You are the receptionist for Smile Dental. Answer the question using only the facts below. Teeth cleaning costs ₹500. We are open Monday to Saturday, 9am to 7pm, and closed on Sunday. The clinic is on MG Road, Hubballi.';
  const NOT_SURE = 'If the answer is not in the facts, say you are not sure and that a person will reply.';

  const AI = [
    {
      id: 'a1-review-sorter',
      title: 'Your First AI Agent',
      story: 'A café gets dozens of Google reviews. The owner only wants to hear about the unhappy ones, fast, so someone can call back the same day.',
      goal: 'Use an AI Agent to label each review positive or negative, then send only the negative ones to Slack as: Unhappy customer: {{name}}',
      meet: ['ai'],
      allowed: ['ai', 'if', 'slack'],
      fields: ['name', 'review', 'output'],
      trigger: {
        label: 'Google reviews: new',
        items: [
          { id: 1, name: 'Asha', review: 'Loved the filter coffee, and the staff were so friendly!' },
          { id: 2, name: 'Ravi', review: 'Terrible service. We waited 40 minutes and the dosa was cold.' },
          { id: 3, name: 'Meera', review: 'Great place to work from, fast wifi.' },
          { id: 4, name: 'Kiran', review: 'Rude staff and a dirty table. Disappointed.' },
          { id: 5, name: 'Neha', review: 'Best masala chai in town. Highly recommend.' },
        ],
      },
      expect: { slackMessages: ['Unhappy customer: Ravi', 'Unhappy customer: Kiran'] },
      steps: finalize([
        read('An **AI Agent** reads each item and writes an answer. You give it two things: **instructions** (the system message: its job, the same for every item) and a **prompt** (the user message: the text to work on, different for each item).', '#brief .meet'),
        act('Add an **AI Agent**, an **IF** and a **Slack** node.', '#palette', (c) => H.has(c, 'ai') && H.has(c, 'if') && H.has(c, 'slack')),
        act('Instructions: **Classify the customer review as positive or negative. Reply with one word.**', '.node-ai [data-key="system"]',
          (c) => /positive/.test(low(c, 'ai', 'system')) && /negative/.test(low(c, 'ai', 'system'))),
        act('Prompt: **{{review}}**. This puts each review in front of the AI. Without it, the AI would never see the review!', '.node-ai [data-key="prompt"]',
          (c) => H.text(c, 'ai', 'prompt').includes('{{review}}')),
        act('The AI\'s answer arrives in a new field called **output**. In the IF: field **output**, operator **=**, value **negative**.', '.node-if [data-key="field"]',
          (c) => H.param(c, 'if', 'field') === 'output' && H.param(c, 'if', 'op') === '=' && low(c, 'if', 'value') === 'negative'),
        act('Wire **Trigger → AI Agent → IF**, then the **true** dot to **Slack**. Slack message: **Unhappy customer: {{name}}**', '.node-if .port.out[data-port="true"]',
          (c) => H.edge(c, 'trigger', 'out', 'ai') && H.edge(c, 'ai', 'out', 'if') && H.edge(c, 'if', 'true', 'slack') && H.text(c, 'slack', 'message') === 'Unhappy customer: {{name}}'),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act('Click the **AI Agent** title bar and look at the **output** column it added to every review.', '.node-ai .node-head', (c) => H.inspected(c, 'ai')),
      ]),
      recap: [
        'The AI read all 5 reviews and labelled them. Ravi and Kiran were negative, so only they reached Slack.',
        'Instructions said what to do; the prompt {{review}} showed it each review; output carried the answer onward.',
      ],
      quiz: [
        { q: 'Where does the AI\'s answer appear for the next node?', options: ['In a field called output', 'In the system message', 'In Slack only', 'Nowhere'], answer: 0, explain: 'The AI Agent adds its answer to each item as output, so you write {{output}} (real n8n: {{ $json.output }}).' },
        { q: 'Your prompt is just "Classify this review". What goes wrong?', options: ['The AI never sees the review text', 'Nothing', 'It gets faster', 'It costs more'], answer: 0, explain: 'The prompt is all the AI reads. Put the data in it with an expression like {{review}}.' },
      ],
      real: [
        'Add an **AI Agent** node. Click the **Chat Model** plus under it and pick **Google Gemini Chat Model**. Create a credential with a free key from **Google AI Studio**.',
        'In the AI Agent, set **Source for Prompt** to **Define below**, and the **Prompt (User Message)** to `{{ $json.review }}`.',
        'Click **Add Option > System Message** and paste your instructions.',
        'Real AI can answer "Negative." or "negative". In the IF, use **contains** `negative` and turn on **Ignore Case**, or ask for "one lowercase word".',
      ],
      solution: {
        nodes: [T0,
          { id: 'n1', type: 'ai', params: { system: 'Classify the customer review as positive or negative. Reply with one word.', prompt: '{{review}}' } },
          { id: 'n2', type: 'if', params: { field: 'output', op: '=', value: 'negative' } },
          { id: 'n3', type: 'slack', params: { message: 'Unhappy customer: {{name}}' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }, { from: 'n2', port: 'true', to: 'n3' }],
      },
    },
    {
      id: 'a2-faq-bot',
      title: 'Stop the AI Making Things Up',
      story: 'The dental clinic wants its WhatsApp bot to answer anything, not just "price" questions. An AI can do that. But an AI that guesses could promise a free treatment the clinic never offered.',
      goal: 'Reply to every WhatsApp message with the AI\'s answer, sent to {{from}}. The AI must answer only from the clinic\'s facts and say it is "not sure" when the answer is not in them.',
      meet: [],
      allowed: ['ai', 'whatsapp'],
      fields: ['name', 'from', 'text', 'output'],
      workshops: ['w2-chatbot'],
      trigger: {
        label: 'WhatsApp: incoming messages',
        items: [
          { id: 1, name: 'Asha', from: '+91 98450 11111', text: 'How much is teeth cleaning?' },
          { id: 2, name: 'Ravi', from: '+91 98450 22222', text: 'Are you open on Sunday?' },
          { id: 3, name: 'Meera', from: '+91 98450 33333', text: 'Where is the clinic?' },
          { id: 4, name: 'Kiran', from: '+91 98450 44444', text: 'Do you do braces?' },
        ],
      },
      start: { nodes: [T0, { id: 'n1', type: 'ai', x: 270, y: 120, params: { system: FACTS, prompt: '' } }], edges: [] },
      expect: { whatsapp: [
        { ids: [1], mustInclude: ['500'] }, { ids: [2], mustInclude: ['Sunday'] }, { ids: [3], mustInclude: ['MG Road'] },
        { ids: [4], mustInclude: ['not sure'], mustNotInclude: ['free'] },
      ] },
      steps: finalize([
        read('I already added an **AI Agent** with the clinic\'s **facts** in its instructions. Read them in the node: price, opening days and address. Nothing about braces.', '.node-ai'),
        act('Set the prompt to **{{text}}**, so the AI reads each customer\'s message.', '.node-ai [data-key="prompt"]', (c) => H.text(c, 'ai', 'prompt').includes('{{text}}')),
        act('Add a **WhatsApp** node. Wire **Trigger → AI Agent → WhatsApp**. Set **To** to **{{from}}** and the message to **{{output}}**, the AI\'s answer.', '.node-whatsapp [data-key="message"]',
          (c) => H.edge(c, 'trigger', 'out', 'ai') && H.edge(c, 'ai', 'out', 'whatsapp') && H.text(c, 'whatsapp', 'to') === '{{from}}' && H.text(c, 'whatsapp', 'message').includes('{{output}}')),
        act('Press **▶ Run workflow**, then read the replies below the canvas.', '#runBtn', (c) => saw(c, 'ai:madeup') || /not sure/.test(low(c, 'ai', 'system'))),
        read('Look at **Kiran\'s** reply! Braces are not in the facts, so the AI **made something up**, confidently, and even said "free". That is called a **hallucination**. A real clinic could lose money or trust over it.', '#results'),
        act(`Fix it with one rule. Add this sentence at the end of the instructions: **${NOT_SURE}**`, '.node-ai [data-key="system"]', (c) => /not sure/.test(low(c, 'ai', 'system'))),
        act('Run it again.', '#runBtn', H.ran),
        act('Click the **WhatsApp** title bar: three real answers, and an honest "not sure" for Kiran.', '.node-whatsapp .node-head', (c) => H.inspected(c, 'whatsapp')),
      ]),
      recap: [
        'With only facts, the AI invented an answer about braces. With one rule ("say you are not sure"), it stayed honest.',
        'This is called grounding: give the AI the facts, and tell it what to do when the facts run out.',
      ],
      quiz: [
        { q: 'What is a hallucination?', options: ['The AI confidently making something up', 'A slow workflow', 'A wrong API key', 'A WhatsApp error'], answer: 0, explain: 'AI fills gaps with plausible guesses. Give it facts, and a rule for when it does not know.' },
        { q: 'Best way to stop the bot promising things the business does not offer?', options: ['Facts in the instructions plus "say you are not sure"', 'A longer prompt', 'More WhatsApp nodes', 'Run it twice'], answer: 0, explain: 'Grounding plus an honest fallback is the standard pattern.' },
      ],
      real: [
        'Same pattern in n8n: **WhatsApp Trigger → AI Agent (Gemini Chat Model) → WhatsApp Send Message**.',
        'Prompt: `{{ $json.messages[0].text.body }}`. Recipient: `{{ $(\'WhatsApp Trigger\').item.json.messages[0].from }}`. Message: `{{ $json.output }}`.',
        'Put the facts and the "not sure" rule in **System Message**. Add **Simple Memory** under the agent if it should remember the chat.',
        'Test with 10 tricky real questions before going live, and keep a person reading the chats.',
      ],
      solution: {
        nodes: [T0,
          { id: 'n1', type: 'ai', params: { system: FACTS + ' ' + NOT_SURE, prompt: '{{text}}' } },
          { id: 'n2', type: 'whatsapp', params: { to: '{{from}}', message: '{{output}}' } }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
    {
      id: 'a3-review-replies',
      title: 'Build It: AI Review Replies',
      story: 'Owners know they should answer every Google review, but never find the time. Draft every reply with AI, save them to a sheet, and the owner just approves and pastes. That is a service people pay for monthly.',
      goal: 'For every review, have the AI draft a reply that uses the customer\'s name and is signed "Team Kaapi Katte", and save the drafts to Google Sheets for the owner to approve.',
      meet: [],
      allowed: ['ai', 'sheets'],
      fields: ['name', 'review', 'output'],
      workshops: ['w7-review-replies'],
      trigger: {
        label: 'Google reviews: new',
        items: [
          { id: 1, name: 'Asha', review: 'Loved the filter coffee, and the staff were so friendly!' },
          { id: 2, name: 'Ravi', review: 'Terrible service. We waited 40 minutes and the dosa was cold.' },
          { id: 3, name: 'Meera', review: 'Great place to work from, fast wifi.' },
        ],
      },
      expect: {
        sheetsIds: [1, 2, 3],
        sheetsIncludes: { 1: { output: ['Asha', 'thank', 'Team Kaapi Katte'] }, 2: { output: ['Ravi', 'sorry', 'Team Kaapi Katte'] }, 3: { output: ['Meera', 'thank', 'Team Kaapi Katte'] } },
      },
      steps: finalize([
        read('Notice the plan: the AI writes **drafts**, and a **person approves** them. For anything public, like replies on Google, keep a human in the loop. It is safer, and clients trust it more.', '#brief .goal'),
        act('Add an **AI Agent** and a **Google Sheets** node, and wire **Trigger → AI Agent → Google Sheets**.', '#palette', (c) => H.edge(c, 'trigger', 'out', 'ai') && H.edge(c, 'ai', 'out', 'sheets')),
        act('Instructions: **You reply to Google reviews for Café Kaapi Katte. Thank happy customers and apologise to unhappy ones. Use their name. Sign as Team Kaapi Katte.**', '.node-ai [data-key="system"]',
          (c) => /review/.test(low(c, 'ai', 'system')) && /(reply|respond)/.test(low(c, 'ai', 'system')) && /sign(?: it| off)?\s+as\s+team kaapi katte/.test(low(c, 'ai', 'system'))),
        act('Prompt: **{{name}} wrote: {{review}}**. The AI can only use the name if you put it in the prompt!', '.node-ai [data-key="prompt"]',
          (c) => H.text(c, 'ai', 'prompt').includes('{{name}}') && H.text(c, 'ai', 'prompt').includes('{{review}}')),
        act('Press **▶ Run workflow**.', '#runBtn', H.ran),
        act('Click **Google Sheets** to read the three drafts. Ravi gets an apology, Asha and Meera a thank-you.', '.node-sheets .node-head', (c) => H.inspected(c, 'sheets')),
      ]),
      recap: [
        'Three reviews, three personal drafts in seconds: thanks for the happy ones, an apology for Ravi, all signed by the café.',
        'The owner reviews the sheet and pastes the good ones. AI does the writing, a human keeps it safe.',
      ],
      quiz: [
        { q: 'Why save drafts to a sheet instead of posting them automatically?', options: ['A person should approve public replies', 'Sheets is faster', 'AI cannot post', 'It is required by n8n'], answer: 0, explain: 'AI can misread sarcasm or make mistakes. A quick human check protects the business.' },
        { q: 'The AI keeps writing "Dear customer" instead of the name. Why?', options: ['The name is not in the prompt', 'The AI is broken', 'Sheets removed it', 'Wrong API key'], answer: 0, explain: 'The AI only knows what is in the instructions and the prompt. Add {{name}}.' },
      ],
      real: [
        'Trigger: an **n8n Form Trigger** where the owner pastes new reviews (name, review), or a **Schedule** plus a sheet of reviews.',
        'AI Agent with a **Google Gemini Chat Model**. Prompt: `{{ $json.name }} wrote: {{ $json.review }}`. Put the tone and sign-off rules in **System Message**.',
        'Google Sheets **Append Row**, mapping name, review and `{{ $json.output }}` as the draft. Add an **approved** column for the owner.',
        'Download the real version from the Workshop below.',
      ],
      solution: {
        nodes: [T0,
          { id: 'n1', type: 'ai', params: { system: 'You reply to Google reviews for Café Kaapi Katte. Thank happy customers and apologise to unhappy ones. Use their name. Sign as Team Kaapi Katte.', prompt: '{{name}} wrote: {{review}}' } },
          { id: 'n2', type: 'sheets', params: {} }],
        edges: [{ from: 'trigger', port: 'out', to: 'n1' }, { from: 'n1', port: 'out', to: 'n2' }],
      },
    },
  ];

  AI.forEach((l) => { l.kind = 'lesson'; l.tier = 'ai'; });
  NQ.AI_LESSONS = AI;
  NQ.LEVELS.push(...AI);
  if (typeof module !== 'undefined' && module.exports) module.exports = AI;
})();
