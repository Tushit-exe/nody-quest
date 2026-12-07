/* Node Quest voice: plays pre-generated Gemini TTS clips (audio/<id>.wav),
   falls back to the browser's built-in speech if a clip is missing. */
(function () {
  const NQ = (window.NQ = window.NQ || {});
  let muted = false;
  try { muted = localStorage.getItem('nodequest-muted') === '1'; } catch (e) {}
  let audio = null;

  // Same id scheme the generator uses: lessonId-stepIndex
  NQ.clipId = (lessonId, i) => `${lessonId}-${i}`;
  const plain = (t) => String(t).replace(/\*\*|`|\{\{|\}\}/g, '').replace(/\s+/g, ' ').trim();
  NQ.plainText = plain;

  function stop() {
    if (audio) { audio.pause(); audio = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }
  // Pick the least robotic voice the browser has (Google / neural / enhanced ones).
  function bestVoice() {
    const vs = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^en/i.test(v.lang));
    const score = (v) => {
      const n = v.name;
      let sc = 0;
      if (/natural|neural|online/i.test(n)) sc += 6;
      if (/google/i.test(n)) sc += 5;
      if (/premium|enhanced/i.test(n)) sc += 4;
      if (/samantha|ava|serena|daniel|karen|moira|aria|jenny|guy/i.test(n)) sc += 3;
      if (/en-IN|en-GB|en-US/i.test(v.lang)) sc += 1;
      if (/espeak|compact|zira|david|mark/i.test(n)) sc -= 4;
      return sc;
    };
    return vs.sort((a, b) => score(b) - score(a))[0] || null;
  }
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => {};
  function fallback(text) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(plain(text).replace(/!/g, '.'));
    const v = bestVoice();
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = 1.0; u.pitch = 1.05;
    u.onstart = () => document.body.classList.add('speaking');
    u.onend = u.onerror = () => document.body.classList.remove('speaking');
    speechSynthesis.speak(u);
  }
  NQ.speak = function (id, text) {
    stop();
    if (muted) return;
    audio = new Audio(`audio/${id}.wav`);
    audio.addEventListener('play', () => document.body.classList.add('speaking'));
    audio.addEventListener('ended', () => document.body.classList.remove('speaking'));
    audio.addEventListener('error', () => { audio = null; fallback(text); });
    audio.play().catch(() => { audio = null; fallback(text); });
  };
  NQ.stopVoice = stop;
  NQ.isMuted = () => muted;
  NQ.setMuted = (m) => {
    muted = m;
    try { localStorage.setItem('nodequest-muted', m ? '1' : '0'); } catch (e) {}
    if (m) stop();
  };
})();
