// Party Mode – programledarröst (talsyntes) på storbilden.
//  • Microsoft Azure via Edge Function "tts" (svenska neurala röster Sofie, Mattias, Hillevi).
//    Varje text läses in en gång och sparas – samma fråga eller fras kostar bara första gången.
//  • Saknas Azure-nyckeln eller svarar tjänsten inte: webbläsarens inbyggda svenska röst.
//
//  Voice.say(text, { interrupt })   läs upp (köas efter det som redan läses, interrupt = avbryt först)
//  Voice.prefetch(text | [texts])   läs in i förväg så att uppläsningen startar direkt
//  Voice.stop()                     tyst
//  Voice.mode / Voice.setMode('off' | 'sofie' | 'mattias' | 'hillevi')   sparas i webbläsaren
//  Voice.button(el)                 knapp som växlar röst (Av → Sofie → Mattias → Hillevi)
// Bakgrundsmusiken (js/party-gameshow.js) sänks medan rösten pratar. Följer Party Modes ljudknapp.
(function (root) {
  const MODES = ['off', 'sofie', 'mattias', 'hillevi'];
  const LABEL = { off: 'Av', sofie: 'Sofie', mattias: 'Mattias', hillevi: 'Hillevi' };
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let mode = MODES.includes(store.get('hv-voice')) ? store.get('hv-voice') : 'sofie';
  let cloud = true;                 // false när Azure-nyckeln saknas → bara webbläsarens röst
  const urls = new Map();           // röst|text → Promise<url|null>
  let queue = [], playing = null, gen = 0;
  const subs = [];
  const soundOn = () => !root.PartyFX || PartyFX.sound !== false;
  const sb = () => root.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
  // emojis och symboler läses inte upp
  const clean = t => String(t || '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').trim();

  function fetchUrl(text) {
    const k = mode + '|' + text;
    if (urls.has(k)) return urls.get(k);
    const p = (async () => {
      if (!cloud || !sb()) return null;
      try {
        const { data, error } = await sb().functions.invoke('tts', { body: { text, voice: mode } });
        if (error) return null;
        if (data && data.code === 'no_key') { cloud = false; return null; }
        return (data && data.url) || null;
      } catch (e) { return null; }
    })();
    urls.set(k, p);
    p.then(u => { if (!u) urls.delete(k); });   // försök igen nästa gång
    return p;
  }
  function prefetch(t) { if (mode === 'off') return; (Array.isArray(t) ? t : [t]).map(clean).filter(Boolean).forEach(fetchUrl); }

  // ---------- webbläsarens röst (reserv) ----------
  let bVoice = null;
  function pickBrowserVoice() {
    if (!root.speechSynthesis) return null;
    const v = speechSynthesis.getVoices().filter(x => /^sv(-|_|$)/i.test(x.lang));
    const score = x => (/natural|neural|premium|enhanced|förbättrad/i.test(x.name) ? 4 : 0) + (/google/i.test(x.name) ? 2 : 0) + (/alva|klara|sofie|hillevi|mattias/i.test(x.name) ? 1 : 0) + (x.localService ? 0 : 1);
    bVoice = v.sort((a, b) => score(b) - score(a))[0] || null;
    return bVoice;
  }
  if (root.speechSynthesis) { pickBrowserVoice(); speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', pickBrowserVoice); }
  function browserSay(text) {
    return new Promise(res => {
      if (!root.speechSynthesis) return res();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'sv-SE'; if (bVoice || pickBrowserVoice()) u.voice = bVoice;
      u.rate = 1.03; u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
      setTimeout(res, 2000 + text.length * 120);   // säkerhetsnät om onend aldrig kommer
    });
  }

  // ---------- kö och uppspelning ----------
  const duck = on => { if (root.GameShow) GameShow.duck(on, 'voice'); };
  async function pump() {
    if (playing || !queue.length) return;
    const my = gen, item = queue.shift();
    playing = item;
    duck(true);
    try {
      const url = await item.url;
      if (my !== gen) return;
      if (url) {
        await new Promise(res => {
          const a = new Audio(url); item.el = a;
          a.onended = a.onerror = () => res();
          a.play().catch(() => res());
        });
      } else if (my === gen) await browserSay(item.text);
    } finally {
      if (my === gen) {
        playing = null;
        if (queue.length) pump(); else { duck(false); subs.forEach(f => { try { f(); } catch (e) {} }); }
      }
      item.done();
    }
  }
  function say(text, opts = {}) {
    const t = clean(text);
    if (!t || mode === 'off' || !soundOn()) return Promise.resolve();
    if (opts.interrupt) stop();
    return new Promise(done => { queue.push({ text: t, url: fetchUrl(t), done }); pump(); });
  }
  function stop() {
    gen++;
    queue.forEach(q => q.done()); queue = [];
    if (playing) { if (playing.el) { try { playing.el.pause(); } catch (e) {} } playing.done(); playing = null; }
    if (root.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) {}
    duck(false);
  }
  function setMode(m) { if (!MODES.includes(m)) return; mode = m; store.set('hv-voice', m); if (m === 'off') stop(); }
  const btns = [];
  const drawAll = () => btns.forEach(el => { el.textContent = `🗣️ ${LABEL[mode]}`; el.title = 'Programledarröst – tryck för att byta (Av, Sofie, Mattias, Hillevi)'; el.setAttribute('aria-pressed', String(mode !== 'off')); });
  function button(el) {
    btns.push(el);
    el.addEventListener('click', () => { setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]); drawAll(); if (mode !== 'off') say(`Hej! Jag heter ${LABEL[mode]} och leder spelet.`, { interrupt: true }); });
    drawAll();
  }

  root.Voice = { say, prefetch, stop, setMode, button, get mode() { return mode; }, get busy() { return !!playing || queue.length > 0; }, onIdle(f) { subs.push(f); } };
})(window);
