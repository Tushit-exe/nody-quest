/* Nody Quest pretend AI: a small, predictable stand-in for a chat model, so AI lessons can be checked.
   It behaves like real AI in the ways that matter for beginners:
   - it only knows what is in the instructions (system message) and the prompt,
   - if the prompt does not contain the item's data, it answers blindly,
   - if it lacks a fact and was not told to admit it, it confidently makes something up (a hallucination). */
(function () {
  'use strict';
  const g = typeof window !== 'undefined' ? window : globalThis;
  const NQ = (g.NQ = g.NQ || {});

  const STOP = new Set(('a an the is are was were be do does did you your we our us i me my it its of to in on at for and or but if with ' +
    'what when where how which who whom why can could would should will there this that these those have has please hi hello hey ' +
    'any some about tell know want get much many also just only than then them they their from by as so too very am pm').split(' '));
  const words = (t) => String(t).toLowerCase().replace(/[^a-z0-9₹\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies)$/, 'y').replace(/(?<=[a-z]{3})s$/, ''));

  const NEG = ['bad', 'terrible', 'worst', 'rude', 'cold', 'late', 'slow', 'dirty', 'awful', 'disappointed', 'disappointing', 'refund', 'never', 'horrible', 'poor', 'waited', 'broken', 'wrong', 'overpriced', 'unhappy'];
  const POS = ['great', 'love', 'loved', 'amazing', 'excellent', 'friendly', 'best', 'delicious', 'fast', 'clean', 'recommend', 'good', 'wonderful', 'perfect', 'happy', 'thank', 'thanks', 'helpful', 'fantastic', 'nice'];
  function sentiment(text) {
    const w = String(text).toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/);
    let score = 0;
    for (const x of w) { if (NEG.includes(x)) score--; if (POS.includes(x)) score++; }
    return score < 0 ? 'negative' : score > 0 ? 'positive' : 'neutral';
  }

  // sentences of the system message that are facts, not rules about how to behave
  const RULE = /\b(you are|answer|reply|respond|only|if |never|always|classify|write|keep it|be (friendly|polite|short))/i;
  const sentences = (t) => String(t).split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

  NQ.mockAI = function mockAI(system, prompt) {
    const sys = String(system || '');
    const low = sys.toLowerCase();
    const text = String(prompt || '').trim();

    // 1. classify sentiment: "positive or negative"
    if (/positive/.test(low) && /negative/.test(low)) {
      const s = sentiment(text);
      return { mode: 'classify', output: s === 'neutral' ? (/neutral/.test(low) ? 'neutral' : 'positive') : s };
    }

    // 2. reply to a review
    if (/review/.test(low) && /(reply|respond)/.test(low)) {
      const s = sentiment(text);
      const name = (/^\s*([A-Z][a-z]+)\s+(wrote|said|says)\b/.exec(text) || /\bname:\s*([A-Z][a-z]+)/i.exec(text) || [])[1];
      const hi = name ? `Dear ${name}, ` : 'Hi, ';
      const sign = (/sign(?: it| off)?\s+as\s+([^.\n]+)/i.exec(sys) || [])[1];
      const end = sign ? ` - ${sign.trim()}` : '';
      if (s === 'negative') return { mode: 'review', output: `${hi}we are really sorry about your experience. Please message us so we can make it right.${end}` };
      return { mode: 'review', output: `${hi}thank you so much for the kind words! We hope to see you again soon.${end}` };
    }

    // 3. answer questions from the facts in the instructions
    if (/(answer|reply|respond)/.test(low)) {
      const facts = sentences(sys).filter((x) => !RULE.test(x));
      const q = new Set(words(text));
      let best = null, bestScore = 0;
      for (const f of facts) {
        const score = words(f).filter((w) => q.has(w)).length;
        if (score > bestScore) { best = f; bestScore = score; }
      }
      if (best) return { mode: 'answer', output: best };
      if (/(not sure|don'?t know|do not know|unsure)/.test(low)) {
        return { mode: 'answer', output: "Sorry, I'm not sure about that. A team member will reply to you soon." };
      }
      // no fact and no rule to admit it: the AI makes something up, confidently
      return { mode: 'answer', madeUp: true, output: 'Yes, of course! We do that every day, and it is free this week.' };
    }

    // 4. anything else: a polite, generic answer
    return { mode: 'other', output: text ? `Sure! Here is my answer about "${text.slice(0, 60)}".` : 'I did not receive any text to work on.' };
  };
  NQ.mockSentiment = sentiment;

  if (typeof module !== 'undefined' && module.exports) module.exports = NQ.mockAI;
})();
