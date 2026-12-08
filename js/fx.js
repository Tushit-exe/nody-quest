/* Node Quest FX: soft synthesized sounds, confetti, XP rank, and the Nody mascot. */
(function () {
  const NQ = (window.NQ = window.NQ || {});
  let sfxOn = true;
  try { sfxOn = localStorage.getItem('nodequest-sfx') !== '0'; } catch (e) {}
  // One shared output chain: everything goes through a soft low-pass and a compressor,
  // so no sound is harsh and they all sit at the same gentle level.
  let ac = null, out = null, echo = null;
  function ctx() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    const master = ac.createGain(); master.gain.value = 0.55;
    const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 4200; soft.Q.value = 0.4;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 4;
    master.connect(soft); soft.connect(comp); comp.connect(ac.destination);
    out = master;
    // a short, quiet echo for the chimes (a feedback delay), so wins ring instead of stopping dead
    const d = ac.createDelay(1); d.delayTime.value = 0.13;
    const fb = ac.createGain(); fb.gain.value = 0.28;
    const wet = ac.createGain(); wet.gain.value = 0.32;
    d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(master);
    echo = d;
    return ac;
  }
  // a note with a soft attack and a natural decay; glide bends the pitch, bell adds a quiet upper partial
  function note(freq, at, dur, opts) {
    const c = ctx(); if (!c) return;
    const o = opts || {};
    const t = c.currentTime + (at || 0);
    const peak = o.vol || 0.2;
    const voices = [[freq, 1]];
    if (o.bell) voices.push([freq * 2.76, 0.18], [freq * 5.4, 0.05]);
    for (const [f, mix] of voices) {
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.glide) osc.frequency.exponentialRampToValueAtTime(f * o.glide, t + dur * 0.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak * mix, t + (o.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(out);
      if (o.echo && echo) g.connect(echo);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
  }
  // a breath of filtered noise: the "tick" of a tap, or a whoosh when it sweeps
  function air(at, dur, from, to, vol) {
    const c = ctx(); if (!c) return;
    const t = c.currentTime + (at || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(t); src.stop(t + dur + 0.02);
  }
  const S = {
    // a small rounded "tock" for taps and new nodes
    pop: () => { note(880, 0, 0.09, { glide: 0.68, vol: 0.22 }); air(0, 0.025, 3000, 2000, 0.05); },
    // two soft notes a fifth apart: the wire clicked into place
    link: () => { note(660, 0, 0.12, { vol: 0.12 }); note(990, 0.06, 0.16, { vol: 0.1 }); },
    // a gentle rising whoosh as the workflow starts
    run: () => { air(0, 0.32, 500, 2400, 0.07); note(392, 0.04, 0.22, { vol: 0.05, glide: 1.5, attack: 0.05 }); },
    // a small bell chime when a step is done
    step: () => { note(784, 0, 0.35, { bell: true, vol: 0.13, echo: true }); note(1175, 0.08, 0.45, { bell: true, vol: 0.11, echo: true }); },
    // a warm C-E-G-C arpeggio that rings out
    win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.085, 0.7 + i * 0.1, { bell: true, vol: 0.12, echo: true })),
    // a soft low thud, no buzz
    bad: () => { note(170, 0, 0.16, { glide: 0.55, vol: 0.3, type: 'sine' }); note(120, 0.09, 0.18, { glide: 0.7, vol: 0.18 }); },
  };
  NQ.sfx = (name) => { if (sfxOn && S[name]) { try { S[name](); } catch (e) { /* audio blocked or unsupported */ } } };
  NQ.sfxEnabled = () => sfxOn;
  NQ.setSfx = (v) => { sfxOn = v; try { localStorage.setItem('nodequest-sfx', v ? '1' : '0'); } catch (e) {} };

  /* confetti */
  NQ.confetti = function (big, origin) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:99';
    cv.width = innerWidth; cv.height = innerHeight;
    document.body.appendChild(cv);
    const g = cv.getContext('2d');
    const cols = ['#ff6d5a', '#ffd27a', '#3ddc97', '#6aa8ff', '#c78bff'];
    const n = big ? 160 : 40;
    const ox = origin ? origin.x : innerWidth / 2, oy = origin ? origin.y : innerHeight * 0.35;
    const ps = Array.from({ length: n }, () => ({
      x: ox, y: oy, vx: (Math.random() - 0.5) * (big ? 16 : 9), vy: -Math.random() * (big ? 14 : 8) - 3,
      s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      c: cols[(Math.random() * cols.length) | 0], life: 0,
    }));
    (function frame() {
      g.clearRect(0, 0, cv.width, cv.height);
      let alive = 0;
      ps.forEach((p) => {
        p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life++;
        if (p.y < cv.height + 20 && p.life < 140) {
          alive++; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
          g.globalAlpha = Math.max(0, 1 - p.life / 140); g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
        }
      });
      if (alive) requestAnimationFrame(frame); else cv.remove();
    })();
  };

  /* ranks from XP (100 per cleared level) */
  const RANKS = ['Rookie', 'Node Newbie', 'Wire Wizard', 'Flow Hacker', 'Automation Ace', 'n8n Master'];
  NQ.rank = function (cleared, total, extraXp) {
    const xp = cleared * 100 + (extraXp || 0);
    const step = Math.max(1, Math.ceil(total / (RANKS.length - 1)));
    const idx = Math.min(RANKS.length - 1, Math.floor(cleared / step));
    return { xp, name: RANKS[idx], pct: total ? Math.round((cleared / total) * 100) : 0 };
  };

  /* Nody, the mascot: the live OriginKit "blobs" avatar seeded with "Mi", shaped and coloured by NODY_LOOK (js/vendor/originkit-avatar.js).
     It blinks, follows the pointer and reacts to taps; each one draws on its own WebGL canvas, and
     browsers allow only a few of those, so each place Nody appears reuses one element (slot). */
  const MI_STILL = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g fill="#ff6d5a"><path d="M80.12 50.67C80.12 82.9 80.12 82.9 49.73 82.9C19.35 82.9 19.35 82.9 19.35 50.67C19.35 18.44 19.35 18.44 49.73 18.44C80.12 18.44 80.12 18.44 80.12 50.67Z"/></g><g fill="#000000"><path d="M45.69 50.82C46.51 56.32 46.33 57.05 44.14 57.38C41.95 57.7 41.57 57.05 40.75 51.55C39.94 46.06 40.11 45.32 42.31 45C44.5 44.67 44.88 45.32 45.69 50.82Z"/><path d="M63.05 49.51C63.97 54.48 63.82 55.15 61.73 55.54C59.64 55.93 59.26 55.35 58.34 50.38C57.42 45.41 57.57 44.74 59.66 44.35C61.75 43.96 62.13 44.54 63.05 49.51Z"/></g></svg>');
  // a square ("Boxy") blob in the game's coral accent: shape 2 of 15, squareness 85 percent, no tilt
  const NODY_LOOK = '{"shape.pick":0.1,"body.n":0.85,"body.rot":0.5,"color:hue":16739674}';
  const SIZES = { small: 46, huge: 130 };
  const slots = {};
  NQ.nody = function (cls, slot) {
    if (slot && slots[slot]) return slots[slot];
    const d = document.createElement('div');
    d.className = 'nody ' + (cls || '');
    const size = SIZES[cls] || 54;
    const av = document.createElement('originkit-avatar');
    av.setAttribute('type', 'blobs');
    av.setAttribute('name', 'Mi');
    av.setAttribute('overrides', NODY_LOOK);
    av.setAttribute('size', String(size));
    av.setAttribute('label', 'Nody');
    // the still picture shows until the live one loads, or if it cannot
    const img = document.createElement('img');
    img.src = MI_STILL; img.alt = ''; img.width = size; img.height = size; img.className = 'nody-still';
    av.append(img);
    d.append(av);
    if (slot) slots[slot] = d;
    return d;
  };
})();
