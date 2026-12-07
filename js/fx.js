/* Node Quest FX: tiny synthesized sounds, confetti, XP rank. No assets, no libraries. */
(function () {
  const NQ = (window.NQ = window.NQ || {});
  let sfxOn = true;
  try { sfxOn = localStorage.getItem('nodequest-sfx') !== '0'; } catch (e) {}
  let ac = null;
  const ctx = () => { try { return ac || (ac = new (window.AudioContext || window.webkitAudioContext)()); } catch (e) { return null; } };

  function tone(freq, start, dur, type, vol) {
    const c = ctx(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, c.currentTime + start);
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, c.currentTime + start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    o.connect(g); g.connect(c.destination);
    o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.05);
  }
  const seq = (notes, type, vol, gap) => notes.forEach((f, i) => tone(f, i * (gap || 0.09), 0.22, type, vol));
  const S = {
    pop: () => { tone(520, 0, 0.1, 'triangle', .18); tone(780, .05, .12, 'triangle', .14); },
    link: () => seq([660, 990], 'sine', .14, .07),
    run: () => { tone(220, 0, .25, 'sawtooth', .05); tone(440, .08, .25, 'sawtooth', .05); },
    step: () => seq([784, 1047], 'triangle', .16, .08),
    win: () => seq([523, 659, 784, 1047, 1319], 'square', .08, .1),
    bad: () => { tone(180, 0, .22, 'sawtooth', .09); tone(140, .12, .3, 'sawtooth', .09); },
  };
  NQ.sfx = (name) => { if (sfxOn && S[name]) S[name](); };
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

  /* Nody, the mascot */
  NQ.nody = function (cls) {
    const d = document.createElement('div');
    d.className = 'nody ' + (cls || '');
    d.innerHTML = '<svg viewBox="0 0 80 80" aria-hidden="true">' +
      '<line x1="40" y1="6" x2="40" y2="16" stroke="#ff6d5a" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="6" r="4" fill="#ffd27a" class="nody-bulb"/>' +
      '<rect x="10" y="16" width="60" height="52" rx="22" fill="#ff6d5a"/><rect x="16" y="24" width="48" height="36" rx="16" fill="#2a1f24"/>' +
      '<g class="nody-eyes"><ellipse cx="30" cy="40" rx="6" ry="8" fill="#fff"/><ellipse cx="50" cy="40" rx="6" ry="8" fill="#fff"/>' +
      '<circle cx="31" cy="41" r="3" fill="#1a1d26"/><circle cx="51" cy="41" r="3" fill="#1a1d26"/></g>' +
      '<path class="nody-mouth" d="M32 53 Q40 59 48 53" stroke="#3ddc97" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="21" cy="52" r="3.5" fill="#ff9a8c" opacity=".7"/><circle cx="59" cy="52" r="3.5" fill="#ff9a8c" opacity=".7"/></svg>';
    return d;
  };
})();
