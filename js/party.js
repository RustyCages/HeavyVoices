// Party Mode – delad kod för medlem/party.html, medlem/party-quiz.html och party-läget i Röstövning.
//  • requirePartyAccess(): admin alltid, medlemmar bara när admin öppnat Party Mode (party_settings)
//  • PartyFX: konfetti (canvas, inga bibliotek). Riktiga fyrverkerier = uppladdade videor (se party.html)
// Kräver supabase-config.js + auth.js.

// ---------- Gäståtkomst: Party Mode utan konto, med kod eller länk (/party/?kod=ABC123) ----------
// Körs sidan som den installerade appen Party Mode? (start_url i party/party.webmanifest har ?app=party, se js/install-app.js)
function isPartyApp() {
  try {
    const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
    const a = new URLSearchParams(location.search).get('app');
    if (a) sessionStorage.setItem('hv-app', a);   // följer med när man går vidare till en annan sida i appen
    return standalone && sessionStorage.getItem('hv-app') === 'party';
  } catch (e) { return false; }
}
const PartyGuest = {
  KEY: 'hv-party-code',
  // koden ur adressen (?kod=) eller den som sparats i den här fliken
  code() {
    try {
      const u = new URLSearchParams(location.search).get('kod');
      if (u && u.trim()) { sessionStorage.setItem(this.KEY, u.trim().toUpperCase()); history.replaceState(null, '', location.pathname + location.hash); }
      return sessionStorage.getItem(this.KEY) || (isPartyApp() && localStorage.getItem(this.KEY)) || '';
    } catch (e) { return ''; }
  },
  async check(code) {
    if (!code) return false;
    this.offline = false;
    try { const { data, error } = await supabaseClient.rpc('party_guest_check', { p_code: code }); if (error) this.offline = true; return !error && data === true; } catch (e) { this.offline = true; return false; }
  },
  // i appen sparas koden på enheten så att man slipper skriva den varje gång – den kontrolleras ändå vid varje start
  save(code) { try { sessionStorage.setItem(this.KEY, code.toUpperCase()); if (isPartyApp()) localStorage.setItem(this.KEY, code.toUpperCase()); } catch (e) {} },
  forget() { try { sessionStorage.removeItem(this.KEY); if (!this.offline) localStorage.removeItem(this.KEY); } catch (e) {} },
  // rubrik som följer med anrop till edge functions (översättning av quizfrågor)
  headers() { const c = this.code(); return window.HV_GUEST && c ? { 'x-party-code': c } : {}; },
  // i gästläge ska länkar "tillbaka" gå till gästsidan i stället för medlemssidorna
  install() {
    window.HV_GUEST = true;
    document.documentElement.classList.add('party-guest');
    document.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const h = a.getAttribute('href');
      if (h === '/medlem/' || h === '/medlem/party.html' || h === '/medlem/index.html') { e.preventDefault(); location.href = '/party/'; }
    }, true);
  }
};

// ---------- "Party Mode" under loggan på alla Partysidor (hoppar över startsidorna som redan har rubriken) ----------
(function () {
  function add() {
    const header = document.querySelector('.site-header');
    if (!header || document.querySelector('.party-brand') || /^\/(medlem\/party\.html|party\/(index\.html)?)$/.test(location.pathname)) return;   // startsidorna har redan rubriken
    if (!document.getElementById('partyBrandCss')) {
      const st = document.createElement('style'); st.id = 'partyBrandCss';
      st.textContent = '.party-brand{text-align:center;margin:-0.2rem 0 0.6rem;line-height:1}.party-brand a{display:inline-block;font-family:"Roboto Condensed",sans-serif;font-weight:700;font-size:1.05rem;letter-spacing:.28em;text-transform:uppercase;color:#e5e7eb;text-decoration:none;padding:.15rem .5rem}.party-brand a span{color:var(--accent,#E5A968)}.party-brand a:hover{color:#fff}';
      document.head.appendChild(st);
    }
    const d = document.createElement('div'); d.className = 'party-brand';
    d.innerHTML = '<a href="/medlem/party.html" aria-label="Party Mode – startsida">Party <span>Mode</span></a>';
    header.insertAdjacentElement('afterend', d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();

async function requirePartyAccess() {
  let session = null;
  try { session = (await supabaseClient.auth.getSession()).data.session; } catch (e) {}
  if (!session) {
    // Ingen inloggning: släpp in gäster med giltig kod
    if (await PartyGuest.check(PartyGuest.code())) {
      PartyGuest.install();
      return { member: null, isAdmin: false, enabled: true, tableOk: true, guest: true };
    }
    PartyGuest.forget();
    window.location.href = '/party/';
    return null;
  }
  const member = await requireAuth();
  if (!member) return null;
  const isAdmin = isSongEditor(member); // admin + stämledare
  let enabled = false, tableOk = true;
  const { data, error } = await supabaseClient.from('party_settings').select('members_enabled').eq('id', 1).maybeSingle();
  if (error) tableOk = false; else enabled = !!(data && data.members_enabled);
  if (!isAdmin && !enabled) { window.location.href = '/medlem/'; return null; }
  return { member, isAdmin, enabled, tableOk };
}

(function (root) {
  let soundOn = true;
  try { soundOn = localStorage.getItem('hv-party-sound') !== '0'; } catch (e) {}
  const COLORS = ['#E5A968', '#f0be86', '#ffffff', '#ff4d4d', '#ff8a3d', '#ffd166', '#c084fc', '#60a5fa'];
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let canvas = null, ctx = null, W = 0, H = 0, dpr = 1, raf = null, last = 0;
  let confetti = [];

  function ensureCanvas() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'party-fx';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '2000' });
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }
  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- partiklar ----------
  function addConfetti(n, fromTop) {
    for (let i = 0; i < n; i++) {
      confetti.push(fromTop
        ? { x: rnd(0, W), y: rnd(-H * 0.6, -10), vx: rnd(-30, 30), vy: rnd(60, 160), rot: rnd(0, 6.28), vr: rnd(-6, 6), w: rnd(6, 11), h: rnd(9, 16), c: pick(COLORS), sway: rnd(0, 6.28), age: 0, life: 9 }
        : { x: W / 2 + rnd(-40, 40), y: H * 0.65, vx: rnd(-520, 520), vy: rnd(-900, -350), rot: rnd(0, 6.28), vr: rnd(-8, 8), w: rnd(6, 11), h: rnd(9, 16), c: pick(COLORS), sway: rnd(0, 6.28), age: 0, life: 7 });
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    ctx.clearRect(0, 0, W, H);
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.age += dt;
      if (c.age > c.life || c.y > H + 30) { confetti.splice(i, 1); continue; }
      c.vy = Math.min(c.vy + 600 * dt, 170); c.vx *= 0.97; c.sway += dt * 3;
      c.x += (c.vx + Math.sin(c.sway) * 40) * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
      ctx.globalAlpha = Math.min(1, (c.life - c.age) * 1.5);
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.scale(1, Math.abs(Math.cos(c.sway * 1.3)) * 0.8 + 0.2);
      ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (confetti.length) raf = requestAnimationFrame(frame);
    else { raf = null; ctx.clearRect(0, 0, W, H); }
  }
  function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  const PartyFX = {
    // ljudinställning (används av fyrverkerivideorna i party.html)
    setSound(on) { soundOn = !!on; },
    get sound() { return soundOn; },
    unlockAudio() {},
    // konfettiregn uppifrån (rain) eller en kanonsmäll från mitten
    confetti(n = 160, rain = true) { ensureCanvas(); addConfetti(reduced() ? Math.min(n, 50) : n, rain); run(); },
    stop() { confetti = []; },
    // Loopa ett <audio> med kort ut- och intoning vid skarven (i stället för audio.loop, som hackar).
    // opt: { start = 0, len (sekunder, annars hela filen), fade = 0.35, volume = audio.volume }
    // Stannar av sig själv när ljudet tas bort (removeAttribute('src')); stop() avslutar direkt.
    // På iPhone går volymen inte att ändra från en webbsida – där blir det en loop utan toning.
    fadeLoop(a, opt = {}) {
      const F = opt.fade || 0.35, base = opt.volume != null ? opt.volume : a.volume, start = opt.start || 0;
      let stopped = false;
      a.loop = false;
      const end = () => opt.len ? Math.min(start + opt.len, a.duration || Infinity) : (a.duration || 0);
      const restart = () => { if (stopped) return; try { a.volume = 0; } catch (e) {} a.currentTime = start; if (a.paused || a.ended) a.play().catch(() => {}); };
      const onEnded = () => restart();
      a.addEventListener('ended', onEnded);
      const iv = setInterval(() => {
        if (stopped) return;
        if (!a.getAttribute('src') && !a.currentSrc) { api.stop(); return; }
        if (a.paused || !(end() > 0)) return;
        const t = a.currentTime, toEnd = end() - t, fromStart = t - start;
        let v = base;
        if (toEnd < F) v = base * Math.max(0, toEnd / F);
        else if (fromStart >= 0 && fromStart < F) v = base * Math.min(1, fromStart / F);   // (före start = sökningen gick inte – spela ändå)
        try { a.volume = Math.max(0, Math.min(1, v)); } catch (e) {}
        if (toEnd <= 0.05) restart();
      }, 30);
      const api = { stop() { if (stopped) return; stopped = true; clearInterval(iv); a.removeEventListener('ended', onEnded); try { a.volume = base; } catch (e) {} } };
      return api;
    },
  };
  root.PartyFX = PartyFX;
})(window);

// ---------- PartyMedia: uppladdad fyrverkerivideo, fyrverkeriljud och musik (Party-startsidans adminruta) ----------
//  • PartyMedia.lobbyMusic(true/false): lugn musik i bakgrunden innan spelen startar
//  • PartyMedia.celebrate(): när någon vinner – fyrverkerivideo, smällar, musik och konfetti
// Filerna ligger i Storage (heavy-voices-stems/party/…) och kräver inloggning; gäster får bara konfetti.
(function (root) {
  const BUCKET = 'heavy-voices-stems';
  const DIRS = { video: 'party/fireworks', sound: 'party/fireworks-sound', music: 'party/intro-music' };
  const RE = { video: /\.(mp4|webm|mov|m4v)$/i, sound: /\.(mp3|m4a|aac|ogg|wav|webm)$/i, music: /\.(mp3|m4a|aac|ogg|wav|webm)$/i };
  // iPhone/iPad låter inte sidan ändra volymen – där spelas ingen bakgrundsmusik
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const BG_VOL = 0.25;
  const urls = { video: [], sound: [], music: [] };
  let loading = null;

  function load() {
    if (loading) return loading;
    loading = (async () => {
      const sb = typeof supabaseClient !== 'undefined' ? supabaseClient : null; if (!sb) return;
      try {
        const { data: { session } } = await sb.auth.getSession();
        if (!session) return;
        await Promise.all(Object.keys(DIRS).map(async k => {
          const { data, error } = await sb.storage.from(BUCKET).list(DIRS[k], { limit: 100 });
          if (error) return;
          const paths = (data || []).filter(f => f.id && RE[k].test(f.name) && Number((f.metadata && f.metadata.size) || 0) > 0).map(f => DIRS[k] + '/' + f.name);
          if (!paths.length) return;
          const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600 * 6);
          urls[k] = (signed || []).map(x => x.signedUrl).filter(Boolean);
        }));
      } catch (e) { /* ingen media – bara konfetti */ }
    })();
    return loading;
  }
  const pick = k => urls[k].length ? urls[k][Math.floor(Math.random() * urls[k].length)] : null;
  function ramp(a, to, ms, then) {
    if (!a) return;
    if (IOS) { if (to === 0) { a.pause(); if (then) then(); } return; }
    const from = a.volume, t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step); else if (then) then();
    };
    requestAnimationFrame(step);
  }
  // spela nu, eller vid första tryckningen om webbläsaren blockerar ljud
  function playSoon(a, onStart) {
    a.play().then(onStart).catch(() => {
      const h = () => { window.removeEventListener('pointerdown', h, true); a.play().then(onStart).catch(() => {}); };
      window.addEventListener('pointerdown', h, true);
    });
  }

  let bg = null, bgWanted = false;
  async function lobbyMusic(on) {
    bgWanted = !!on;
    if (!on) { if (bg) { const a = bg; bg = null; ramp(a, 0, 900, () => a.pause()); } return; }
    if (show) show.close();   // tillbaka till start efter en vinst – fyrverkerierna tonas ut
    if (bg || IOS || !root.PartyFX || !PartyFX.sound) return;
    await load();
    const u = pick('music');
    if (!u || bg || !bgWanted) return;
    const a = new Audio(u); a.loop = true; a.volume = 0; bg = a;
    playSoon(a, () => { if (bg === a) ramp(a, BG_VOL, 1500); });
  }

  let show = null;
  async function celebrate() {
    if (root.PartyFX) PartyFX.confetti(320, true);
    lobbyMusic(false);
    await load();
    if (show) show.close(true);
    const sound = root.PartyFX ? PartyFX.sound : true;
    const v = pick('video'), s = sound ? pick('sound') : null, m = sound ? pick('music') : null;
    if (!v && !s && !m) return;
    const audios = [];
    if (s) { const a = new Audio(s); a.loop = true; a.volume = 0.9; audios.push(a); playSoon(a); }
    if (m) { const a = new Audio(m); a.volume = 0.7; audios.push(a); playSoon(a); }
    let wrap = null, btn = null;
    if (v) {
      wrap = document.createElement('div');
      // videon ligger bakom sidans innehåll (som en bakgrund) så att vinnartexten syns ovanpå
      Object.assign(wrap.style, { position: 'fixed', inset: '0', zIndex: '-1', pointerEvents: 'none', opacity: '0', transition: 'opacity 0.8s ease', background: '#000' });
      wrap.innerHTML = `<video muted playsinline autoplay style="width:100%;height:100%;object-fit:cover"></video>`;
      document.body.appendChild(wrap);
      btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = '✕ Stäng fyrverkerierna';
      btn.setAttribute('style', 'position:fixed;z-index:2100;top:max(0.8rem,env(safe-area-inset-top));right:0.8rem;background:rgba(0,0,0,0.6);color:#fff;border:1px solid rgba(255,255,255,0.25);padding:0.35rem 0.8rem;border-radius:999px;font-size:0.85rem');
      document.body.appendChild(btn);
      const vid = wrap.querySelector('video');
      vid.src = v; vid.muted = true;
      vid.play().then(() => { wrap.style.opacity = '1'; }).catch(() => { wrap.style.opacity = '1'; });
      vid.addEventListener('ended', () => close());
      btn.addEventListener('click', () => close());
    }
    let closed = false;
    function close(now) {
      if (closed) return; closed = true;
      if (wrap) { wrap.style.opacity = '0'; const w = wrap; setTimeout(() => w.remove(), now ? 0 : 900); }
      if (btn) btn.remove();
      audios.forEach(a => ramp(a, 0, now ? 50 : 1500, () => a.pause()));
      if (show && show.close === close) show = null;
    }
    show = { close };
    if (!v) setTimeout(() => close(), 25000);   // bara ljud: tona ut efter en stund
  }

  root.PartyMedia = { load, lobbyMusic, celebrate };

  // Party-ikoner: linjeikoner i samma stil som huvudmenyerna (24×24, currentColor).
  // <span class="ico" data-icon="mic"></span> fylls i automatiskt; PartyIcons.svg('mic') ger själva SVG:n.
  const ICONS = {
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
    quiz: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
    tv: '<rect width="20" height="15" x="2" y="7" rx="2"/><path d="m17 2-5 5-5-5"/>',
    radio: '<rect x="2" y="7" width="20" height="14" rx="2"/><circle cx="7.5" cy="14" r="3"/><circle cx="16.5" cy="14" r="3"/><path d="M7 7V4h10v3"/><path d="M11 10.5h2"/>',
    draw: '<path d="M21.17 6.81a1 1 0 0 0-3.98-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
    mime: '<path d="M4 4h16v6a8 8 0 0 1-16 0z"/><path d="M8.5 9h.01M15.5 9h.01"/><path d="M9 14c1.8 1.4 4.2 1.4 6 0"/>',
    bingo: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/><circle cx="6" cy="6" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="18" cy="18" r="1" fill="currentColor"/>',
    buzz: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    bluff: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M9.5 8.5a2.5 2.5 0 0 1 4.8 1c0 1.5-2.3 2-2.3 3"/><path d="M12 15h.01"/>',
    tartbitar: '<path d="M3 20h18"/><path d="M4 20v-9l16-5v14"/><path d="M4 11h16"/><path d="M4 15.5h16"/>',
    tavlan: '<rect x="2" y="4" width="20" height="16" rx="1.5"/><path d="M2 9.5h20M2 15h20M8.7 4v16M15.3 4v16"/>',
    miljonar: '<path d="M3 21h4v-4h4v-4h4V9h4V5h2"/><path d="M3 21h18"/>',
    ledtradar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    tidslinje: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    game: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4M8 10v4"/><path d="M15 13h.01M18 11h.01"/>',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.game}</svg>`;
  const fillIcons = (rootEl) => (rootEl || document).querySelectorAll('[data-icon]:not([data-icon-done])').forEach(el => { el.innerHTML = svg(el.dataset.icon); el.dataset.iconDone = '1'; });
  root.PartyIcons = { svg, fill: fillIcons, has: (n) => !!ICONS[n] };

  // ---------- Storbild: guide för att visa Party Mode på tv via Apple TV (AirPlay) eller Chromecast ----------
  // Knappar med data-bigscreen öppnar guiden. Visar iPhone/iPad- eller Android-stegen först beroende på enhet.
  const BS = (() => {
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    const phone = ios || android;
    let wake = null, wantWake = false, el = null;
    const STEPS = {
      apple: { tab: '<b>iPhone / iPad</b> → Apple TV', steps: [
        'Se till att mobilen och Apple TV:n är på <b>samma wifi</b>.',
        'Öppna Party Mode i <b>Safari</b> och logga in.',
        'Dra ner <b>Kontrollcenter</b> från övre högra hörnet.',
        'Tryck på <b>Skärmdubblering</b> och välj din Apple TV. Ange koden som visas på tv:n första gången.',
        'Vänd mobilen till <b>liggande läge</b> så fyller sidan tv-rutan. Ljudet följer med till tv:n.',
      ], end: 'Avsluta: Kontrollcenter → Skärmdubblering → <b>Stoppa dubblering</b>.' },
      android: { tab: '<b>Android</b> → Chromecast', steps: [
        'Se till att mobilen och Chromecasten är på <b>samma wifi</b>.',
        'Dra ner <b>snabbinställningarna</b> och tryck på <b>Casta skärmen</b> (heter ibland Smart View eller Skärmdelning). Eller öppna <b>Google Home</b>-appen, välj Chromecasten och tryck <b>Casta min skärm</b>.',
        'Godkänn att skärmen delas.',
        'Öppna Party Mode i <b>Chrome</b> och vänd mobilen till <b>liggande läge</b>.',
        'Tryck på <b>Helskärm</b> nedan så försvinner adressfältet från tv:n.',
      ], end: 'Avsluta: dra ner snabbinställningarna och tryck <b>Koppla från</b>.' },
    };
    const TIPS = [
      'Mobilen som visar storbilden är också spelledarens kontroll – spela med på en annan mobil.',
      'Stäng av <b>automatisk skärmlåsning</b> eller använd knappen <b>Håll skärmen tänd</b> nedan, och slå på <b>Stör ej</b> så att aviseringar inte syns på tv:n.',
      'Ha gärna laddaren i – dubblering drar mycket batteri.',
      'Har tv:n en egen webbläsare (t.ex. Samsung eller LG)? Gå till <b>heavyvoices.se</b> på tv:n och logga in – då behövs ingen mobil för storbilden.',
    ];
    function html(which) {
      const tabs = Object.entries(STEPS).map(([k, v]) => `<button type="button" role="tab" data-bs-tab="${k}" aria-selected="${k === which}">${v.tab}</button>`).join('');
      const s = STEPS[which];
      const desk = !phone ? `<p class="bs-desk">Vid en dator: i Chrome, öppna menyn <b>⋮ → Casta…</b> och välj Chromecasten. På Mac kan du också dubblera skärmen till Apple TV via <b>Kontrollcenter → Skärmdubblering</b>.</p>` : '';
      return `<div class="bs-panel" role="dialog" aria-modal="true" aria-labelledby="bsTitle">
        <button type="button" class="bs-x" data-bs-close aria-label="Stäng">✕</button>
        <h2 class="party-section" id="bsTitle"><span>Visa på storbild</span></h2>
        <p class="bs-lead">Ingen dator? Visa Party Mode på tv:n genom att dubblera mobilens skärm.</p>
        ${desk}
        <div class="bs-tabs" role="tablist">${tabs}</div>
        <ol class="bs-steps">${s.steps.map(x => `<li><span>${x}</span></li>`).join('')}</ol>
        <p class="bs-end">${s.end}</p>
        <details class="bs-tips"><summary>Tips för en smidig kväll</summary><ul>${TIPS.map(x => `<li>${x}</li>`).join('')}</ul></details>
        <div class="bs-acts">
          ${document.fullscreenEnabled ? `<button type="button" class="btn-outline" data-bs-full>⛶ Helskärm</button>` : ''}
          ${'wakeLock' in navigator ? `<button type="button" class="btn-outline" data-bs-wake aria-pressed="${wantWake}">${wantWake ? '☀️ Skärmen hålls tänd' : '☀️ Håll skärmen tänd'}</button>` : ''}
          <button type="button" class="btn" data-bs-close>Klar</button>
        </div></div>`;
    }
    async function setWake(on) {
      wantWake = on;
      try {
        if (on && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
        if (!on && wake) { await wake.release(); wake = null; }
      } catch (e) { wantWake = false; }
    }
    document.addEventListener('visibilitychange', () => { if (wantWake && !wake && document.visibilityState === 'visible') setWake(true); });
    function render(which) { el.innerHTML = html(which); el.dataset.which = which; }
    function close() { if (el) { el.remove(); el = null; document.removeEventListener('keydown', onKey); } }
    function onKey(e) { if (e.key === 'Escape') close(); }
    function open() {
      close();
      el = document.createElement('div'); el.className = 'bs-modal';
      render(android ? 'android' : 'apple');
      el.addEventListener('click', async e => {
        const t = e.target;
        if (t === el || t.closest('[data-bs-close]')) return close();
        const tab = t.closest('[data-bs-tab]'); if (tab) return render(tab.dataset.bsTab);
        if (t.closest('[data-bs-full]')) { try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); } catch (_) {} return close(); }
        if (t.closest('[data-bs-wake]')) { await setWake(!wantWake); return render(el.dataset.which); }
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(el);
      const f = el.querySelector('.bs-tabs [aria-selected="true"]'); if (f) f.focus();
    }
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-bigscreen]'); if (b) { e.preventDefault(); open(); } });
    return { open };
  })();
  root.PartyBigScreen = BS;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fillIcons()); else fillIcons();

  // knappar på mobilens slutskärm (spel.html, spela.html, tidslinjen.html)
  // "Nytt spel" skickar händelsen hv-newgame som sidan lyssnar på (lämna rummet → kodformuläret)
  root.partyEndButtons = () => `<div class="end-acts"><button type="button" class="btn-outline" data-newgame>🎮 Nytt spel med ny kod</button><a class="btn btn-outline" href="/">🏠 Till Heavy Voices</a></div>
    <p class="end-hint">Startar frågeledaren en ny omgång kommer du med automatiskt.</p>`;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-newgame]');
    if (b) { e.preventDefault(); document.dispatchEvent(new CustomEvent('hv-newgame')); }
  });
})(window);
