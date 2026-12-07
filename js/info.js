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
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = NQ;
})();
