# ⬡ Node Quest

**Learn workflow automation by playing. Then build things people pay for.**

### ▶ [Play it free at nodyquest.tushitaudi.com](https://nodyquest.tushitaudi.com)

Node Quest is a free browser game that teaches n8n-style automation from zero: triggers, IF nodes and expressions, then calling APIs with keys, AI agents, and real money-making builds like a lead finder and a WhatsApp bot. Nody the robot walks you through every step, an AI helper called Master answers questions, and a checker reviews the workflows you build in real n8n. No sign-up, no build step, no dependencies.

![Academy with Nody the guide](docs/academy.png)

## What's inside

| Part | What you do |
| --- | --- |
| **Academy** (8 lessons) | Nody walks you through every node. Each step is checked live against what you actually build, then you get a recap and a quiz. |
| **Practice** (5 levels) | Puzzles with a goal and no hand-holding. A hint is available. |
| **Master Level** (3 bosses) | Chained IFs, merged paths, stamped data. Triage Desk, VIP Treatment, Final Boss. |
| **n8n Pro** (6 lessons) | Unlocks after the Academy. Talk to other apps with the **HTTP Request** node against a pretend API (`api.nodyquest.test`): GET and POST, URLs and query parameters, status codes (200, 201, 400, 401, 404, 405) and **API keys**. Then build two things you can sell: a **Lead Finder** (businesses with no website) and a **WhatsApp auto-reply bot**. Each lesson shows the matching settings in real n8n and links to the real workflow. |
| **More Skills** (7 levels) | The **Switch** and **Merge** nodes, then puzzles that build real habits: **🔧 Fix it** (debug a broken workflow from its error messages) and **🔮 Predict the output** (read a workflow and call the result before it runs). |
| **AI Agents** (3 lessons) | The **AI Agent** node with a pretend, predictable AI: instructions vs prompt, putting the item's data in the prompt, stopping **hallucinations** with facts plus "say you are not sure", and an **AI review-reply** build with a human approving drafts. |
| **Arena** | A new **daily challenge** and endless **random challenges**. Random data, a timer, and 1 to 3 stars. |
| **Workshop** | Real builds with a downloadable **n8n workflow (.json)**, a setup checklist and a "how to sell this" card. Lead Finder, AI Chatbot, Appointment Bot, WhatsApp Auto-Reply Bot, Google Places Lead Finder, Instant New-Lead Alert, AI Review Replies. Each page has **✅ Check my n8n version**. |
| **🩺 Workflow Doctor** (❓ Help) | Paste or open a workflow copied or exported from real n8n. It gets a score from 0 to 100 and plain-English findings: keys typed into fields (masked in the report), broken or missing lines, game-style `{{name}}` and Fixed-mode `{{ }}` expressions, web requests without retry, open webhooks, missing error alerts, IF branches that go nowhere. Setup still to finish (`PASTE_` placeholders, accounts to connect) is listed separately and costs no points. **🪄 Fix it for me** repairs the safe things and gives you a fixed `.json` to import. Findings link to the lesson that teaches the fix, or to Ask Master. Runs in the browser; nothing is uploaded. |
| **{ } Expression style** (⚙ Settings) | Shows every expression the real n8n way, `{{ $json.name }}`, or the short game way, `{{name}}`. Both work when you type them. On by default in the advanced tracks. |
| **📸 n8n guide** (❓ Help) | A picture guide (simplified drawings of the n8n editor) for importing a workflow (paste or Import from File, credentials, placeholders, Execute, Activate) and exporting one (Download, copy nodes, what a file does not contain). Every picture has an "Ask Master about this step" button. |
| **Certificate** | Clear every core level and download a certificate image. |

**The top bar** is one row: the **level button** (track and level, with ‹ › to step back and forward) opens every track and level with your progress and what unlocks each one; then your rank, a **⛶ full view** button (or press **F**), **❓ Help** (Workflow Doctor, n8n picture guide, glossary, replay intro) and **⚙ Settings** (sound effects, Nody's voice, expression style, reset progress). Every menu item says what it does. New players get a one-time pointer to all three.

Also: a data inspector (see what went into and out of every node), confetti and XP ranks.

### AI Agents: the AI only knows what you tell it
![An AI Agent lesson: Nody explains the run, and the inspector shows what the AI read and answered](docs/ai-agents.png)

### Real builds to sell, ready to import into n8n
![The AI Review Replies Workshop build with download, picture guide and checker buttons](docs/workshop.png)

### 🩺 Workflow Doctor: check, score and fix the workflow you built in real n8n
![The workflow checker flagging placeholders and missing accounts](docs/checker.png)

It reads the JSON only, so it cannot run the workflow or spot logic mistakes: treat the score as a health check, not a guarantee.

### A picture guide for importing and exporting
![The n8n picture guide](docs/guide.png)

### Master Level and Arena
![Master level](docs/master.png)
![Arena](docs/arena.png)

## Run it

```
git clone https://github.com/Tushit-exe/node-quest.git
cd node-quest
open index.html        # or just double-click it
npm test               # 105 tests, Node 18+
```

It is built for laptops and desktops (you drag nodes on a canvas), so it shows a notice on small screens.

## Voice narration (Google Gemini TTS)

The game ships without audio files and falls back to your browser's built-in voice. For the real thing, generate natural Google voices once and commit them:

```
GEMINI_API_KEY=your_key node tools/generate-voice.js Kore
```

This writes `audio/<lesson>-<step>.wav` for every lesson step (Node 18+, resumable, skips existing files). The game then plays those files automatically and nobody needs a key to hear them. Pass another voice name to change the voice. If the model name changes, set `TTS_MODEL`.

## Ask Master (AI helper) and putting the game online

**Master** is a chat button in the bottom-right corner. Players ask about the lesson they're on or the workflow they built, and Master answers in plain words with the technical term in brackets. He refuses anything unrelated to the quest. On puzzle levels he gives hints, not full answers.

It runs on Google Gemini through a tiny server function (`api/ask.js`), so your API key is never sent to players' browsers. That's why Master only works once the site is online, not when you open `index.html` from your computer.

### Go live at nodyquest.tushitaudi.com (Vercel, free)

1. **Put the code on GitHub** (if it isn't already): create a repository and push this folder.
2. **Make a free Gemini key** at <https://aistudio.google.com/apikey>. No billing needed. (A Google AI Pro subscription doesn't change API limits; the API has its own free tier.)
3. **Create a free Vercel account** at <https://vercel.com> and sign in with GitHub.
4. **Import the project**: *Add New → Project*, pick the repository, leave every build setting empty (it's a plain static site) and press *Deploy*.
5. **Add the key**: *Project → Settings → Environment Variables* and add
   - `GEMINI_API_KEY` = your key
   - (optional) `GEMINI_MODEL` if you want a different model than `gemini-3.5-flash-lite`

   Then go to *Deployments* and press *Redeploy* so the key is picked up.
6. **Add the subdomain**: *Project → Settings → Domains*, type `nodyquest.tushitaudi.com` and press *Add*. Vercel shows a **CNAME** record.
7. **Add that record where tushitaudi.com's DNS lives** (the company you bought the domain from, or Cloudflare if you use it):
   - Type `CNAME`
   - Name `nodyquest`
   - Value: the target Vercel shows (usually `cname.vercel-dns.com`)

   It usually works within minutes, sometimes up to a few hours. Vercel adds HTTPS by itself.

Your main site on tushitaudi.com is not affected; only the `nodyquest` subdomain points to Vercel.

If you ever serve the game from another address, add it to `ALLOWED_ORIGINS` (comma-separated) in Vercel, because Master refuses questions coming from other websites. Each visitor can ask about 20 questions per 10 minutes.

### Staying free

Master is set up to run on Gemini's **free tier**, with no billing:

- He uses `gemini-3.5-flash-lite`, the model with the most free requests per day (around 500; Flash only gets 20). Other Flash models are backups.
- If someone asks the same first question on the same step, the answer comes from memory and uses no quota.
- If the day's free quota runs out, Master says he's resting until tomorrow and the chat answers from the game's own guidebook (glossary, node cards, your current step). Quotas reset daily at midnight Pacific time.

Free-tier requests may be used by Google to improve its products, so the chat panel only sends the lesson and the workflow on the canvas, never anything personal.

## Analytics

Each level has its own address (`/play/<level-id>`, rewritten to the game by `vercel.json`), so Vercel Web Analytics shows how many people reach each level: where learners drop off. It uses no cookies and collects no personal data. Turn it on once in the Vercel dashboard: project **node-quest** > **Analytics** > **Enable**. The script tag is already in `index.html`.

## Workshop honesty

The Workshop workflows are written to the n8n import format and checked for structure by the test suite, but import them into a real n8n and run them once before selling anything. Node versions and model names change over time; the checklists say where to look.

## How it works

- `js/engine.js` runs a workflow graph (topological order, cycle detection, per-node input/output capture) and checks results by behaviour, not by matching one fixed solution.
- `js/lessons.js`, `js/levels.js`, `js/master.js` are data: story, goal, live step checks, reference solution.
- `js/arena.js` generates seeded challenges and computes the expected answer by running a reference workflow, so every challenge is solvable (the tests try 1,200 of them).
- `js/mockai.js` is the pretend AI: it only sees the prompt, and makes things up when facts and a "not sure" rule are missing, like real AI. `js/skills.js` and `js/ai.js` hold the More Skills and AI Agents tracks.
- `js/doctor.js` is the Workflow Doctor: it reviews and scores workflows pasted from real n8n, and repairs the safe things.
- `js/mockapi.js` is the pretend API the HTTP Request node talks to (no real internet), with real status codes; `js/pro.js` holds the n8n Pro lessons.
- `js/workshop.js` builds the n8n JSON; `js/guide.js` draws the import and export picture guide as inline SVG.
- `js/app.js`, `js/fx.js`, `js/voice.js` are the UI, sounds/confetti/mascot, and narration.
- `js/ask.js` is the Ask Master chat; `api/ask.js` is the server function that holds the Gemini key and Master's rules.

Vanilla HTML, CSS and JavaScript. No framework.

## Roadmap

- Loop Over Items, Code and error-workflow lessons
- Real n8n screenshots in the picture guide
- More Workshop builds (content autopilot, invoice reminders)
- Hindi and Kannada narration

## Licence

MIT. Unofficial fan project, not affiliated with n8n, Slack or Google.
