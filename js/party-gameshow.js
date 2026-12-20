// Party Mode – TV-leksmusik: bakgrundsmusik och jinglar i klassisk frågesport-/TV-lek-stil.
// Allt syntetiseras i webbläsaren (Web Audio) – egna melodier, inga ljudfiler och inga upphovsrättsskyddade teman.
//
//  GameShow.bed('think' | 'light' | 'travel')  bakgrundsmusik i loop (byter mjukt om en annan spelas).
//    Har admin laddat upp riktig musik för stilen (Party → 🎵 TV-leksmusik) spelas den i stället för syntmusiken.
//  GameShow.level(0…1)                          spänning: tätare puls och ljusare klang (t.ex. högre upp på miljonstegen)
//  GameShow.duck(true/false)                    sänk musiken medan ett låtklipp spelas
//  GameShow.stopBed()                           tona ut
//  GameShow.sting(namn)                         jingel: start, correct, wrong, buzz, reveal, lock, next, timeup, win, whistle, tick
// Följer Party Modes ljudknapp (PartyFX.sound).
(function (root) {
  let ctx = null, master = null, bedBus = null, fxBus = null, noiseBuf = null;
  const soundOn = () => !root.PartyFX || PartyFX.sound !== false;
  function audio() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
    // iPhone: spela även när ringknappen står på ljudlöst (Safari 16.4+)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = soundOn() ? 1 : 0;
    master.connect(comp); comp.connect(ctx.destination);
    bedBus = ctx.createGain(); bedBus.gain.value = 0; bedBus.connect(master);
    fxBus = ctx.createGain(); fxBus.gain.value = 0.9; fxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // webbläsare startar ljud först efter en tryckning
    const unlock = () => { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); };
    ['pointerdown', 'keydown', 'touchend'].forEach(e => root.addEventListener(e, unlock, true));
    setInterval(() => { const want = soundOn() ? 1 : 0; if (master.gain.value !== want) master.gain.setTargetAtTime(want, ctx.currentTime, 0.05); }, 400);
    return ctx;
  }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);          // MIDI-nummer → Hz

  // ---------- byggstenar ----------
  function tone(t, midi, dur, o = {}) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || hz(midi), t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibDepth || 6; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur + 0.3); }
    const a = o.attack ?? 0.01, r = o.release ?? 0.08, v = o.vol ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, dur - r));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || 0.7; osc.connect(f); node = f; }
    node.connect(g); g.connect(o.dest || fxBus);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function noise(t, dur, o = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = o.filter || 'highpass'; f.frequency.value = o.freq || 6000; f.Q.value = o.q || 0.7;
    const v = o.vol ?? 0.1;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(o.dest || fxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function kick(t, vol = 0.5, dest) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.setValueAtTime(110, t); osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g); g.connect(dest || fxBus); osc.start(t); osc.stop(t + 0.25);
  }
  const chord = (t, notes, dur, o) => notes.forEach((n, i) => tone(t, n, dur, Object.assign({}, o, { detune: (i - 1) * 4 })));

  // ---------- bakgrundsmusik ----------
  // Varje stil: tempo och en funktion som spelar ett 16-delssteg (bar = takt, s = steg 0–15).
  const BEDS = {
    // spänd tänkarmusik (frågesport): a-moll, hjärtslag, pulserande bas och tickande klocka
    think: { bpm: 92, play(t, bar, s, lv, dest) {
      const prog = [[45, 57, 60, 64], [41, 57, 60, 65], [38, 57, 62, 65], [40, 56, 59, 64]][bar % 4];
      if (s % 2 === 0) tone(t, prog[0], 0.2, { type: 'sawtooth', lp: 380 + lv * 900, vol: s % 8 === 0 ? 0.2 : 0.13, dest });
      if (s === 0) chord(t, prog.slice(1), this.spb * 4 * 0.98, { type: 'triangle', vol: 0.035, attack: 0.4, release: 0.6, dest });
      if (s === 0 || s === 3) kick(t, s === 0 ? 0.32 : 0.2, dest);
      if (s % (lv > 0.5 ? 1 : 2) === 0) noise(t, 0.035, { freq: 8000, vol: s % 4 === 0 ? 0.05 : 0.025, dest });
      if (bar % 4 === 3 && s === 12) tone(t, 76 + Math.round(lv * 3), 0.5, { type: 'sine', vol: 0.05, release: 0.4, dest });
    } },
    // lekfull "programledarmusik" (rit- och mimleken): C-dur, gående bas, studsande ackord och en liten melodi
    light: { bpm: 124, play(t, bar, s, lv, dest) {
      const b = bar % 4;
      const bass = [[36, 40, 43, 45], [41, 45, 48, 50], [43, 47, 50, 52], [36, 43, 40, 36]][b];
      const ch = [[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]][b];
      if (s % 4 === 0) tone(t, bass[s / 4], 0.24, { type: 'triangle', vol: 0.3, dest });
      if (s % 4 === 2) chord(t, ch, 0.1, { type: 'square', lp: 1800, vol: 0.025, dest });
      if (s % 2 === 0) noise(t, 0.04, { freq: 5000, filter: 'bandpass', q: 1.2, vol: s % 4 === 2 ? 0.04 : 0.02, dest });
      const mel = [[76, 0, 79, 0, 81, 79, 76, 0], [74, 0, 76, 0, 72, 0, 0, 0], [79, 81, 79, 76, 74, 0, 72, 0], [74, 0, 76, 0, 79, 0, 0, 0]][b];
      const m = s % 2 === 0 ? mel[s / 2] : 0;
      if (m && Math.floor(bar / 4) % 2 === 0) tone(t, m, 0.16, { type: 'triangle', vol: 0.06, release: 0.1, dest });
    } },
    // resmusik (Ledtrådarna): tåg-tjoff i D-dur med bas och en liten slinga
    travel: { bpm: 112, play(t, bar, s, lv, dest) {
      const b = bar % 4;
      const root = [38, 43, 45, 38][b];
      const ch = [[62, 66, 69], [62, 67, 71], [61, 64, 69], [62, 66, 69]][b];
      noise(t, 0.06, { freq: 2600, filter: 'bandpass', q: 0.9, vol: s % 4 === 2 ? 0.06 : 0.022, dest });
      if (s === 0 || s === 6 || s === 8 || s === 14) tone(t, s < 8 ? root : root + 7, 0.22, { type: 'triangle', vol: 0.28, dest });
      if (s === 0) chord(t, ch, this.spb * 4 * 0.95, { type: 'sine', vol: 0.03, attack: 0.3, release: 0.5, dest });
      if (b === 2 && s % 2 === 0 && s < 8) tone(t, [78, 81, 83, 81][s / 2], 0.18, { type: 'triangle', vol: 0.055, dest });
    } },
  };
  Object.values(BEDS).forEach(B => { B.spb = 60 / B.bpm; B.step = B.spb / 4; });   // sekunder per taktslag / per 16-del

  // ---------- uppladdad musik (Party → 🎵 TV-leksmusik, Storage heavy-voices-stems/party/gameshow-<stil>/) ----------
  // Finns det filer för stilen spelas en av dem (slumpvis) i stället för syntmusiken.
  const DIRS = { think: 'party/gameshow-think', light: 'party/gameshow-light', travel: 'party/gameshow-travel' };
  const files = {}; let filesP = null;
  function loadFiles() {
    if (filesP) return filesP;
    if (root.GAMESHOW_NO_FILES) return (filesP = Promise.resolve());   // mobilerna: bara jinglar
    filesP = (async () => {
      const sb = root.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
      if (!sb) return;
      try {
        const { data: { session } } = await sb.auth.getSession(); if (!session) return;
        await Promise.all(Object.keys(DIRS).map(async k => {
          const { data, error } = await sb.storage.from('heavy-voices-stems').list(DIRS[k], { limit: 50 });
          if (error) return;
          const paths = (data || []).filter(f => f.id && /\.(mp3|m4a|aac|ogg|wav|webm)$/i.test(f.name) && Number((f.metadata && f.metadata.size) || 0) > 0).map(f => DIRS[k] + '/' + f.name);
          if (!paths.length) return;
          const { data: signed } = await sb.storage.from('heavy-voices-stems').createSignedUrls(paths, 3600 * 6);
          files[k] = (signed || []).map(x => x.signedUrl).filter(Boolean);
        }));
      } catch (e) {}
    })();
    return filesP;
  }
  let track = null;            // { el, src, gain } när uppladdad musik spelas
  function playFile(url) {
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.loop = true; el.src = url; el.preload = 'auto';
    // genom Web Audio, så att volym/ducking fungerar även på iPhone
    const src = ctx.createMediaElementSource(el), g = ctx.createGain();
    g.gain.value = 0; src.connect(g); g.connect(bedBus);
    bedBus.gain.cancelScheduledValues(ctx.currentTime); bedBus.gain.setValueAtTime(1, ctx.currentTime);
    const t = { el, src, gain: g };
    el.play().then(() => g.gain.setTargetAtTime(ducked ? 0.15 : 0.7, ctx.currentTime, 0.5)).catch(() => {
      const h = () => { root.removeEventListener('pointerdown', h, true); if (track === t) el.play().then(() => g.gain.setTargetAtTime(ducked ? 0.15 : 0.7, ctx.currentTime, 0.5)).catch(() => {}); };
      root.addEventListener('pointerdown', h, true);
    });
    return t;
  }
  function stopTrack(ms) {
    if (!track) return;
    const t = track; track = null;
    t.gain.gain.cancelScheduledValues(ctx.currentTime);
    t.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, ms / 4000);
    setTimeout(() => { try { t.el.pause(); t.el.removeAttribute('src'); t.el.load(); t.src.disconnect(); t.gain.disconnect(); } catch (e) {} }, ms + 300);
  }
  loadFiles();

  let cur = null, timer = null, nextT = 0, stepN = 0, lvl = 0, ducked = false, bedVol = 0.55, bedGain = null;
  function schedule() {
    if (!cur || !ctx) return;
    const B = BEDS[cur];
    while (nextT < ctx.currentTime + 0.25) {
      const bar = Math.floor(stepN / 16), s = stepN % 16;
      try { B.play(nextT, bar, s, lvl, bedGain); } catch (e) {}
      nextT += B.step; stepN++;
    }
  }
  let wantStyle = null;
  async function bed(style) {
    if (!BEDS[style] || !audio()) return;
    if (cur === style && (timer || track)) return;
    wantStyle = style;
    await loadFiles();
    if (wantStyle !== style) return;            // hann bytas/stoppas medan filerna hämtades
    stopBed(400, true);
    cur = style;
    const list = files[style] || [];
    if (list.length) { track = playFile(list[Math.floor(Math.random() * list.length)]); return; }
    stepN = 0; nextT = ctx.currentTime + 0.12;
    bedGain = ctx.createGain(); bedGain.gain.value = 0; bedGain.connect(bedBus);
    bedBus.gain.cancelScheduledValues(ctx.currentTime);
    bedBus.gain.setValueAtTime(1, ctx.currentTime);
    bedGain.gain.setTargetAtTime(ducked ? 0.12 : bedVol, ctx.currentTime, 0.4);
    timer = setInterval(schedule, 60); schedule();
  }
  function stopBed(ms = 1200, internal) {
    if (!internal) wantStyle = null;
    if (ctx) stopTrack(ms);
    if (!ctx || !bedGain) { cur = null; return; }
    const g = bedGain; bedGain = null;
    clearInterval(timer); timer = null; cur = null;
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, ms / 4000);
    setTimeout(() => { try { g.disconnect(); } catch (e) {} }, ms + 600);
  }
  const duckers = new Set();     // flera kan sänka samtidigt (låtklipp, programledarröst)
  function duck(on, src = 'clip') {
    if (on) duckers.add(src); else duckers.delete(src);
    ducked = duckers.size > 0; on = ducked;
    if (ctx && bedGain) bedGain.gain.setTargetAtTime(on ? 0.12 : bedVol, ctx.currentTime, 0.25);
    if (ctx && track) track.gain.gain.setTargetAtTime(on ? 0.15 : 0.7, ctx.currentTime, 0.25);
  }
  function level(v) { lvl = Math.max(0, Math.min(1, +v || 0)); }

  // ---------- jinglar ----------
  const STINGS = {
    // fanfar när en omgång/spelet börjar
    start(t) {
      const brass = { type: 'sawtooth', lp: 2400, vol: 0.09, attack: 0.02, release: 0.08 };
      [[67, 0], [67, 0.12], [72, 0.24], [76, 0.4]].forEach(([n, d]) => chord(t + d, [n, n - 12], 0.14, brass));
      chord(t + 0.56, [72, 76, 79, 84], 0.9, Object.assign({}, brass, { vol: 0.07, release: 0.5 }));
      kick(t + 0.56, 0.4); noise(t + 0.56, 0.9, { freq: 5000, vol: 0.07 });
    },
    // rätt svar: snabb klockspelsuppgång
    correct(t) { [72, 76, 79, 84].forEach((n, i) => { tone(t + i * 0.07, n, 0.45, { type: 'triangle', vol: 0.14, release: 0.35 }); tone(t + i * 0.07, n + 12, 0.3, { vol: 0.05 }); }); },
    // fel svar: nedåtgående "wah-wah"
    wrong(t) {
      [[55, 0], [54, 0.28], [53, 0.56]].forEach(([n, d]) => tone(t + d, n, 0.3, { type: 'sawtooth', lp: 1100, vol: 0.2, vib: 7, vibDepth: 4 }));
      tone(t + 0.84, 52, 0.75, { type: 'sawtooth', lp: 1100, vol: 0.2, vib: 6, vibDepth: 9, release: 0.4 });
    },
    // buzzer: någon tryckte in
    buzz(t) { tone(t, 0, 0.35, { type: 'square', freq: 196, lp: 2200, vol: 0.12 }); tone(t, 0, 0.35, { type: 'square', freq: 207, lp: 2200, vol: 0.08 }); },
    // trumvirvel + cymbal (avslöjande)
    reveal(t) {
      for (let i = 0; i < 18; i++) noise(t + i * (0.07 - i * 0.002), 0.05, { filter: 'bandpass', freq: 1800, q: 0.8, vol: 0.05 + i * 0.004 });
      const hit = t + 1.0;
      kick(hit, 0.5); noise(hit, 1.4, { freq: 4500, vol: 0.12 });
      chord(hit, [60, 64, 67, 72], 0.7, { type: 'sawtooth', lp: 2000, vol: 0.05, release: 0.4 });
    },
    // låst svar: hjärtslag och stigande ton
    lock(t) {
      kick(t, 0.45); kick(t + 0.22, 0.3); kick(t + 0.9, 0.45); kick(t + 1.12, 0.3);
      tone(t, 0, 1.6, { type: 'sawtooth', freq: 110, glide: 220, lp: 700, vol: 0.06, attack: 0.3, release: 0.3 });
    },
    // kort "pling" när något nytt visas (ny fråga, ny ledtråd)
    next(t) { tone(t, 79, 0.22, { type: 'triangle', vol: 0.1 }); tone(t + 0.09, 84, 0.35, { type: 'triangle', vol: 0.1, release: 0.25 }); },
    // tiden ute: gong
    timeup(t) { [1, 2.76, 5.4].forEach((m, i) => tone(t, 0, 2.2, { freq: 98 * m, vol: [0.22, 0.08, 0.04][i], attack: 0.005, release: 2 })); },
    // vinst: lång fanfar
    win(t) {
      STINGS.start(t);
      const brass = { type: 'sawtooth', lp: 2800, vol: 0.07, attack: 0.02, release: 0.1 };
      [[72, 1.4], [76, 1.55], [79, 1.7], [84, 1.85]].forEach(([n, d]) => chord(t + d, [n, n - 12], 0.14, brass));
      chord(t + 2.0, [72, 76, 79, 84, 88], 1.6, Object.assign({}, brass, { release: 0.8 }));
      kick(t + 2.0, 0.5); noise(t + 2.0, 1.6, { freq: 4500, vol: 0.1 });
    },
    // tågvissla (Ledtrådarna: nytt resmål)
    whistle(t) { [0, 0.5].forEach(d => { tone(t + d, 0, 0.4, { freq: 740, vol: 0.1, attack: 0.04 }); tone(t + d, 0, 0.4, { freq: 932, vol: 0.08, attack: 0.04 }); noise(t + d, 0.4, { filter: 'bandpass', freq: 2000, vol: 0.02 }); }); },
    tick(t) { noise(t, 0.04, { freq: 3000, filter: 'bandpass', q: 2, vol: 0.5 }); tone(t, 96, 0.05, { type: 'square', lp: 4000, vol: 0.05 }); },
  };
  function sting(name) {
    if (!STINGS[name] || !soundOn() || !audio()) return;
    try { STINGS[name](ctx.currentTime + 0.03); } catch (e) {}
  }

  // för programledarrösten (js/party-voice.js): samma ljudkanal, så att den fungerar på iPhone efter första tryckningen
  function output() { return audio() ? { ctx, dest: fxBus } : null; }
  root.GameShow = { bed, stopBed, duck, level, sting, output, get playing() { return cur; } };
  // (för tester: GameShow._ctx)
  Object.defineProperty(root.GameShow, '_ctx', { get: () => ctx });
})(window);
