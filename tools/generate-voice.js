#!/usr/bin/env node
/* Generates narration WAV files with Gemini TTS into ./audio.
   Usage:  GEMINI_API_KEY=your_new_key node tools/generate-voice.js [voiceName]
   Resumable: skips clips that already exist. Needs Node 18+. */
const fs = require('fs');
const path = require('path');
global.window = global;
require('../js/engine.js'); require('../js/info.js'); require('../js/lessons.js'); require('../js/levels.js');
const NQ = global.NQ;
const key = process.env.GEMINI_API_KEY;
if (!key) { console.error('Set GEMINI_API_KEY first.'); process.exit(1); }
const voice = process.argv[2] || 'Kore';
const model = process.env.TTS_MODEL || 'gemini-3.8-flash-tts';
const out = path.join(__dirname, '..', 'audio');
fs.mkdirSync(out, { recursive: true });
const plain = (t) => String(t).replace(/\*\*|`|\{\{|\}\}/g, '').replace(/\s+/g, ' ').trim();

const clips = [];
for (const L of NQ.LEVELS.filter((l) => l.steps)) {
  L.steps.forEach((s, i) => clips.push([`${L.id}-${i}`, plain(s.text)]));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function wav(pcm) { // 24kHz mono 16-bit
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function synth(text) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = {
    contents: [{ parts: [{ text: `Say warmly and clearly, like a friendly teacher: ${text}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
    },
  };
  for (let a = 1; a <= 4; a++) {
    const r = await fetch(url, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) {
      const j = await r.json();
      const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
      if (!part) throw new Error('No audio in response');
      return Buffer.from(part.inlineData.data, 'base64');
    }
    if ([429, 500, 503].includes(r.status) && a < 4) { await sleep(3000 * a); continue; }
    throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  }
}

(async () => {
  let made = 0;
  for (const [id, text] of clips) {
    const file = path.join(out, `${id}.wav`);
    if (fs.existsSync(file)) continue;
    try { fs.writeFileSync(file, wav(await synth(text))); made++; console.log('ok', id); }
    catch (e) { console.error('fail', id, e.message); }
    await sleep(1500);
  }
  console.log(`Done. ${made} new clips, ${clips.length} total.`);
})();
