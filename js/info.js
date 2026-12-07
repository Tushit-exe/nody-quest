/* Plain-language explanations of every node, plus the glossary. */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  NQ.NODE_INFO = {
    trigger: {
      icon: '⚡', title: 'Trigger',
      n8n: 'Webhook, Schedule, Form Trigger, Email Trigger…',
      analogy: 'A doorbell. Nothing happens until something rings it.',
      goesIn: 'Nothing. A trigger is where data first enters your workflow.',
      comesOut: 'One output carrying every item it received.',
      summary: 'Starts the workflow and hands over the first batch of items.',
      points: [
        'Every workflow starts with a trigger.',
        'Examples: a website form is submitted, a timer hits 9am, an email arrives.',
      ],
    },
    if: {
      icon: '🔀', title: 'IF',
      n8n: 'IF',
      analogy: 'A bouncer checking IDs. Some people are let in, the others are sent elsewhere.',
      goesIn: 'Items from the node before it.',
      comesOut: 'Two outputs: true (green) for items that pass the test, false (red) for the rest.',
      summary: 'Asks a yes/no question about each item and splits them into true and false.',
      points: [
        'Each item is tested on its own.',
        'Operators: > greater than · >= greater or equal · < less than · <= less or equal · = exactly equals · != not equal · contains.',
        'Text comparisons ignore capital letters. "Hubli" equals "hubli".',
        'An output with nothing connected simply drops its items.',
      ],
    },
    set: {
      icon: '✏️', title: 'Edit Fields',
      n8n: 'Edit Fields (Set)',
      analogy: 'A rubber stamp. Every document that passes through gets the same mark.',
      goesIn: 'Items from the node before it.',
      comesOut: 'The same items, with a field added or changed.',
      summary: 'Adds a new field or changes an existing one on every item.',
      points: [
        'The number of items stays the same.',
        'Use {{field}} in the value to copy data from the item itself.',
      ],
    },
    slack: {
      icon: '💬', title: 'Slack',
      n8n: 'Slack (Send a message)',
      analogy: 'A messenger who delivers a note for every item.',
      goesIn: 'Items from the node before it.',
      comesOut: 'Nothing. It is an action, so the path ends here.',
      summary: 'Sends one chat message for every item that arrives.',
      points: [
        'Leave the message empty to send all the fields.',
        'Use {{field}} to personalise the message.',
      ],
    },
    sheets: {
      icon: '📊', title: 'Google Sheets',
      n8n: 'Google Sheets (Append row)',
      analogy: 'A clerk writing each item into a ledger, one row per item.',
      goesIn: 'Items from the node before it.',
      comesOut: 'Nothing. It is an action, so the path ends here.',
      summary: 'Adds one row to a spreadsheet for every item. Each field becomes a column.',
      points: ['Great for logging and keeping records.'],
    },
    http: {
      icon: '🌐', title: 'HTTP Request',
      n8n: 'HTTP Request',
      analogy: 'A waiter. You place an order (the request) at the right table (the URL), and the waiter brings back what the kitchen made (the response).',
      goesIn: 'Items from the node before it. Expressions like {{city}} in the URL are filled in from each one.',
      comesOut: "The app's answer (the response). If it sends back a list, each entry becomes an item.",
      summary: 'Talks to any app that has an API: fetches data with GET, or sends data with POST.',
      points: [
        'Method: GET reads data, POST sends data to be saved.',
        'URL: the address of the app (find it in the app\'s API docs).',
        'API key: the secret password some apps ask for. In the game it goes in the "API key" box; in n8n it is a Header Auth credential (header x-api-key).',
        'Status codes: 200/201 = success, 400 = bad request, 401 = missing or wrong key, 404 = wrong address, 405 = wrong method.',
      ],
    },
    whatsapp: {
      icon: '🟢', title: 'WhatsApp',
      n8n: 'WhatsApp Business Cloud (Send Message)',
      analogy: 'A receptionist who replies on WhatsApp instantly, day and night.',
      goesIn: 'Items with a phone number and anything you want to say.',
      comesOut: 'Nothing. It is an action, so the path ends here.',
      summary: 'Sends one WhatsApp message per item. To and message can use expressions like {{from}} and {{name}}.',
      points: [
        'To: the phone number to message. Use {{from}} to reply to whoever wrote.',
        'Real n8n needs a free Meta developer app with WhatsApp added, plus an access token.',
      ],
    },
  };

  NQ.GLOSSARY = [
    ['Workflow', 'A chain of nodes that does a job automatically, from start to finish.'],
    ['Node', 'One box in your workflow. Each node does one thing.'],
    ['Trigger', 'The first node. It decides when the workflow starts (a form is sent, a timer rings…).'],
    ['Action', 'A node that does something in the outside world, like sending a message or saving a row.'],
    ['Item', 'One piece of data travelling through the workflow, shown as one row in a table (e.g. one customer).'],
    ['Field', 'One detail inside an item, shown as one column (e.g. name, city, amount).'],
    ['Input / Output', 'Input = the items that arrive at a node. Output = the items that leave it.'],
    ['Connection', 'The line between two nodes. Items travel along it from left to right.'],
    ['Branch', 'One of the paths a workflow can take after an IF node: true or false.'],
    ['Operator', 'The comparison used by an IF node, like > (greater than) or = (equals).'],
    ['Expression', 'A placeholder in double curly braces, like {{name}}, replaced by the real value for each item.'],
    ['Run', 'Starting the workflow once so you can see what it does. n8n calls this an execution.'],
    ['API', 'A door that one app opens for other apps, so they can ask it for data or send it data.'],
    ['HTTP Request', 'The n8n node that talks to any app with an API.'],
    ['URL', 'The address of the app (or one part of it), like https://api.example.com/orders.'],
    ['Method', 'What you want the app to do. GET = give me data. POST = here is data, save it.'],
    ['API key', 'A secret password made for apps. Keep it private. In n8n it lives in a credential.'],
    ['Credential', 'Where n8n safely stores a login or API key, so nodes can use it without showing it.'],
    ['Query parameter', 'A question added to the end of a URL after ?, like ?city=Pune&type=cafe.'],
    ['Request body', 'The data you send along with a POST, like a letter inside an envelope.'],
    ['Response', "The app's answer to your request. In n8n it becomes the next items."],
    ['Status code', 'A number in the answer that says how it went: 200 OK, 401 no key, 404 wrong address, 405 wrong method.'],
    ['Webhook', 'A web address n8n gives you. When another app sends data to it, your workflow starts.'],
    ['JSON', 'The text format apps use to swap data, and how n8n saves whole workflows (copy, paste, import).'],
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = NQ;
})();
