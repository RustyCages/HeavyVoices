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
  let cloud = true, cloudOk = false;   // cloudOk = Azure har svarat med ljud                 // false när Azure-nyckeln saknas → bara webbläsarens röst
  const urls = new Map();           // röst|text → Promise<url|null>
  let queue = [], playing = null, gen = 0;
  const subs = [];
  const soundOn = () => !root.PartyFX || PartyFX.sound !== false;
  const sb = () => root.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
  // emojis och symboler läses inte upp
  const clean = t => String(t || '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').trim();

  // lang: 'en' för engelska frågor (frågesport på originalspråk eller ej översatt) – annars svenska
  function fetchUrl(text, lang) {
    const en = lang === 'en';
    const k = mode + '|' + (en ? 'en|' : '') + text;
    if (urls.has(k)) return urls.get(k);
    const p = (async () => {
      if (!cloud || !sb()) return null;
      try {
        const { data, error } = await sb().functions.invoke('tts', { body: { text, voice: mode, lang: en ? 'en' : 'sv' } });
        if (error) return null;
        if (data && data.code === 'no_key') { cloud = false; return null; }
        if (data && data.url) cloudOk = true;
        return (data && data.url) || null;
      } catch (e) { return null; }
    })();
    urls.set(k, p);
    p.then(u => { if (!u) urls.delete(k); });   // försök igen nästa gång
    return p;
  }
  // ---------- uttalslista (tabell party_pronunciations, medlem/party-uttal.html) ----------
  // "Guns N' Roses" → "gans en råuses" innan den svenska rösten läser. Gäller inte engelska frågor.
  let lex = [], lexP = null;
  const rxEsc = x => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const apos = x => String(x).replace(/[’‘`´]/g, "'");
  function loadLex(force) {
    if (lexP && !force) return lexP;
    lexP = (async () => {
      const c = sb(); if (!c) return;
      try {
        const { data, error } = await c.from('party_pronunciations').select('term, say');
        if (error) return;
        lex = (data || []).filter(r => r.term && r.say).sort((a, b) => b.term.length - a.term.length)
          .map(r => ({ re: new RegExp('(?<![\\p{L}\\p{N}])' + rxEsc(apos(r.term).trim()) + '(?![\\p{L}\\p{N}])', 'giu'), say: r.say }));
      } catch (e) {}
    })();
    return lexP;
  }
  function applyLex(t) { let x = apos(t); lex.forEach(r => { x = x.replace(r.re, r.say); }); return x; }
  function prepare(t, lang) { return lang === 'en' ? Promise.resolve(t) : loadLex().then(() => applyLex(t)); }

  function prefetch(t, lang) { if (mode === 'off') return; (Array.isArray(t) ? t : [t]).map(clean).filter(Boolean).forEach(x => prepare(x, lang).then(y => fetchUrl(y, lang))); }

  // ---------- webbläsarens röst (reserv) ----------
  // Bästa gratisröst: Microsoft Edge har Microsofts neurala röster ("Online (Natural)"), Chrome har Googles,
  // Mac/iPhone har förbättrade röster som kan laddas ner i systeminställningarna.
  // Välj röst efter valet Sofie/Mattias/Hillevi. Har enheten röster med de namnen (Microsoft Edge) används de.
  // Annars: en mansröst till Mattias och en annan kvinnoröst till Hillevi om det finns – och har enheten bara
  // en svensk röst (vanligt i Chrome och på iPhone) skiljs de åt med röstläget (mörkare/ljusare).
  const MALE = /oskar|bengt|mattias|ryan|daniel|arthur|george|thomas|male|\bman\b/i;
  const FEMALE = /alva|klara|sofie|hillevi|hedvig|sonia|libby|serena|kate|samantha|female|\bwoman\b/i;
  function pickBrowserVoice(lang) {
    if (!root.speechSynthesis) return null;
    const re = lang === 'en' ? /^en(-|_|$)/i : /^sv(-|_|$)/i;
    const q = x => (/natural|neural|premium|enhanced|förbättrad/i.test(x.name) ? 8 : 0) + (/google/i.test(x.name) ? 2 : 0)
      + (lang === 'en' && /en-GB/i.test(x.lang) ? 1 : 0) + (x.localService ? 0 : 1);
    const v = speechSynthesis.getVoices().filter(x => re.test(x.lang)).sort((a, b) => q(b) - q(a));
    if (!v.length) return null;
    const m = mode === 'off' ? 'sofie' : mode;
    const named = v.find(x => new RegExp(m, 'i').test(x.name));
    if (named && lang !== 'en') return { voice: named, pitch: 1 };
    const males = v.filter(x => MALE.test(x.name)), females = v.filter(x => !MALE.test(x.name));
    if (m === 'mattias') return males[0] ? { voice: males[0], pitch: 1 } : { voice: v[0], pitch: 0.72 };
    if (m === 'hillevi') return females[1] ? { voice: females[1], pitch: 1.05 } : { voice: females[0] || v[0], pitch: 1.22 };
    return { voice: females[0] || v[0], pitch: 1 };
  }
  if (root.speechSynthesis) { try { speechSynthesis.getVoices(); } catch (e) {} }
  function browserSay(text, lang) {
    return new Promise(res => {
      if (!root.speechSynthesis) return res();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'en' ? 'en-GB' : 'sv-SE';
      const pick = pickBrowserVoice(lang);
      if (pick) { u.voice = pick.voice; u.pitch = pick.pitch; }
      u.rate = 1.03; u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
      setTimeout(res, 2000 + text.length * 120);   // säkerhetsnät om onend aldrig kommer
    });
  }
  // vilken röst som faktiskt används (visas när man byter)
  function describe() {
    if (mode === 'off') return 'Av';
    if (cloud && cloudOk) return `${LABEL[mode]} (Azure)`;
    const p = pickBrowserVoice('sv');
    if (!p) return `${LABEL[mode]} – ingen svensk röst i webbläsaren`;
    const nm = p.voice.name.replace(/^Microsoft\s+/i, '').replace(/\s*-\s*Swedish.*$/i, '');
    return `${LABEL[mode]}: ${nm}${p.pitch < 0.95 ? ' (mörkare)' : p.pitch > 1.1 ? ' (ljusare)' : ''}`;
  }

  // Azure-ljudet spelas genom samma Web Audio-kanal som musiken (js/party-gameshow.js). På iPhone
  // fungerar den efter första tryckningen, medan ett nytt <audio> efter en väntan ofta blockeras.
  const decoded = new Map();
  async function playUrl(url, item, my) {
    const out = root.GameShow && GameShow.output && GameShow.output();
    if (out) {
      try {
        let buf = decoded.get(url);
        if (!buf) { const ab = await (await fetch(url)).arrayBuffer(); buf = await new Promise((ok, no) => out.ctx.decodeAudioData(ab, ok, no)); decoded.set(url, buf); }
        if (my !== gen) return true;
        if (out.ctx.state === 'suspended') await out.ctx.resume().catch(() => {});
        return await new Promise(res => {
          const src = out.ctx.createBufferSource(), g = out.ctx.createGain();
          g.gain.value = 1.4; src.buffer = buf; src.connect(g); g.connect(out.dest);
          item.el = { pause() { try { src.stop(); } catch (e) {} } };
          src.onended = () => res(true);
          src.start();
        });
      } catch (e) { /* faller tillbaka på <audio> */ }
    }
    return new Promise(res => {
      const a = new Audio(url); item.el = a;
      a.onended = () => res(true); a.onerror = () => res(false);
      a.play().catch(() => res(false));
    });
  }
  // iPhone/Safari: talsyntesen måste "låsas upp" av en tryckning innan den får prata på egen hand
  let unlocked = false;
  const unlock = () => {
    if (unlocked) return; unlocked = true;
    try { if (root.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) {}
    try { if (root.GameShow && GameShow.output) GameShow.output(); } catch (e) {}
  };
  ['pointerdown', 'touchend', 'keydown'].forEach(e => root.addEventListener(e, unlock, { capture: true, once: false, passive: true }));
  // Chrome på Android läser inte upp medan fliken ligger i bakgrunden – fortsätt när den syns igen
  document.addEventListener('visibilitychange', () => { if (!document.hidden && root.speechSynthesis && speechSynthesis.paused) speechSynthesis.resume(); });

  // ---------- kö och uppspelning ----------
  const duck = on => { if (root.GameShow) GameShow.duck(on, 'voice'); };
  async function pump() {
    if (playing || !queue.length) return;
    const my = gen, item = queue.shift();
    playing = item;
    duck(true);
    try {
      await item.ready;
      const url = await item.url;
      if (my !== gen) return;
      if (url) {
        const ok = await playUrl(url, item, my);
        if (!ok && my === gen) await browserSay(item.text, item.lang);
      } else if (my === gen) await browserSay(item.text, item.lang);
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
    return new Promise(done => {
      const item = { text: t, lang: opts.lang, done };
      item.ready = (opts.raw ? Promise.resolve(t) : prepare(t, opts.lang)).then(x => { item.text = x; item.url = fetchUrl(x, opts.lang); });
      queue.push(item); pump();
    });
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
    el.addEventListener('click', () => {
      setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]); drawAll();
      if (mode !== 'off') say(`Hej! Jag heter ${LABEL[mode]} och leder spelet.`, { interrupt: true }).then(() => { el.title = 'Röst: ' + describe(); });
      if (typeof root.toast === 'function') root.toast('🗣️ ' + describe(), 2500);
    });
    drawAll();
  }

  root.Voice = { describe, say, reloadLex: () => loadLex(true), applyLex: t => loadLex().then(() => applyLex(clean(t))), prefetch, stop, setMode, button, get mode() { return mode; }, get busy() { return !!playing || queue.length > 0; }, onIdle(f) { subs.push(f); } };
})(window);
