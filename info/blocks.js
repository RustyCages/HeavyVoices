// Heavy Voices – block-renderare. Delas av den publika info-sajten (info.js) och förhandsgranskningen i admin/hemsida.html.
// Tar en lista block (JSON) och ger HTML. All text escapas; HTML från textblock rensas med ctx.clean (DOMPurify).
(function (g) {
  'use strict';
  var YT = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;
  var VM = /^(?:https?:\/\/)?(?:www\.)?vimeo\.com\/(?:video\/)?(\d{6,12})/;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(d) { try { return new Date(d).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Stockholm' }); } catch (e) { return ''; } }
  function safeImg(u) { return /^https:\/\//i.test(u || '') ? String(u) : ''; }
  function safeLink(u) {
    u = String(u || '').trim();
    if (/^https:\/\/[^\s]+$/i.test(u) || /^mailto:[^\s]+$/i.test(u)) return u;
    if (/^(\?[^\s]*|\.\/[^\s]*|\/(?!\/)[^\s]*)$/.test(u)) return u;
    return '';
  }
  // Tecken som kan bryta sig ut ur url('…') kodas procent-vis innan texten escapas
  function cssUrl(u) { return esc(String(u).replace(/['"()\\\s<>]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); })); }
  function videoSrc(u) {
    u = String(u || '').trim();
    var m = YT.exec(u); if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1];
    m = VM.exec(u); if (m) return 'https://player.vimeo.com/video/' + m[1];
    return '';
  }
  function oneOf(v, list, def) { return list.indexOf(v) >= 0 ? v : def; }

  function postCard(p) {
    var img = safeImg(p.image_url);
    return '<a class="post-card" href="?n=' + encodeURIComponent(p.slug) + '">' +
      (img ? '<div class="img" style="background-image:url(\'' + cssUrl(img) + '\')" role="img" aria-label=""></div>' : '') +
      '<div class="body"><span class="date">' + esc(fmtDate(p.published_at)) + '</span><h3>' + esc(p.title) + '</h3>' +
      (p.excerpt ? '<p>' + esc(p.excerpt) + '</p>' : '') + '</div></a>';
  }

  function btn(text, url, style) {
    var href = safeLink(url);
    if (!text || !href) return '';
    var ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return '<a class="btn ' + (style === 'outline' ? 'btn-outline' : 'btn-primary') + '" href="' + esc(href) + '"' + ext + '>' + esc(text) + '</a>';
  }

  var R = {
    hero: function (b) {
      var img = safeImg(b.image), h = oneOf(b.height, ['s', 'm', 'l'], 'm'), al = oneOf(b.align, ['left', 'center'], 'center');
      return '<section class="blk blk-hero h-' + h + ' a-' + al + (img ? ' has-img' : '') + '"' + (img ? ' style="background-image:url(\'' + cssUrl(img) + '\')"' : '') + '><div class="blk-hero-in">' +
        (b.showLogo ? '<picture><source srcset="img/logo.webp" type="image/webp"><img class="logo" src="img/logo.png" alt="Heavy Voices" width="640" height="493"></picture>' : '') +
        (b.title ? '<h1>' + esc(b.title) + '</h1>' : '') +
        (b.sub ? '<p class="sub">' + esc(b.sub) + '</p>' : '') +
        (b.btnText ? '<p class="btn-row">' + btn(b.btnText, b.btnUrl, 'primary') + '</p>' : '') + '</div></section>';
    },
    text: function (b, c) {
      var al = oneOf(b.align, ['left', 'center', 'right'], 'left'), inner = '<div class="content t-' + al + '">' + c.clean(b.html) + '</div>';
      return '<section class="blk blk-text">' + (b.card ? '<div class="article">' + inner + '</div>' : inner) + '</section>';
    },
    image: function (b) {
      var u = safeImg(b.url); if (!u) return '';
      var w = oneOf(b.width, ['small', 'wide', 'full'], 'wide'), im = '<img src="' + esc(u) + '" alt="' + esc(b.alt) + '" loading="lazy">', l = safeLink(b.link);
      if (l) im = '<a href="' + esc(l) + '"' + (/^https?:/i.test(l) ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + im + '</a>';
      return '<figure class="blk blk-image w-' + w + '">' + im + (b.caption ? '<figcaption>' + esc(b.caption) + '</figcaption>' : '') + '</figure>';
    },
    textimage: function (b, c) {
      var u = safeImg(b.url), side = oneOf(b.side, ['left', 'right'], 'right');
      return '<section class="blk blk-textimage s-' + side + (u ? '' : ' no-img') + '"><div class="content">' + c.clean(b.html) + '</div>' +
        (u ? '<div class="ti-img"><img src="' + esc(u) + '" alt="' + esc(b.alt) + '" loading="lazy"></div>' : '') + '</section>';
    },
    columns: function (b, c) {
      var cols = (Array.isArray(b.cols) ? b.cols : []).slice(0, 3);
      if (!cols.length) return '';
      return '<section class="blk blk-columns n-' + cols.length + '">' + cols.map(function (h) { return '<div class="content">' + c.clean(h) + '</div>'; }).join('') + '</section>';
    },
    button: function (b) {
      var al = oneOf(b.align, ['left', 'center', 'right'], 'center'), h = btn(b.text, b.url, b.style);
      return h ? '<p class="blk blk-btn a-' + al + '">' + h + '</p>' : '';
    },
    video: function (b) {
      var s = videoSrc(b.url); if (!s) return '';
      return '<figure class="blk blk-video"><div class="ratio"><iframe src="' + esc(s) + '" title="' + esc(b.caption || 'Video') + '" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>' +
        (b.caption ? '<figcaption>' + esc(b.caption) + '</figcaption>' : '') + '</figure>';
    },
    gallery: function (b) {
      var imgs = (Array.isArray(b.images) ? b.images : []).filter(function (i) { return i && safeImg(i.url); });
      if (!imgs.length) return '';
      var n = oneOf(String(b.cols), ['2', '3', '4'], '3');
      return '<section class="blk blk-gallery n-' + n + '">' + imgs.map(function (i) {
        return '<a href="' + esc(safeImg(i.url)) + '" target="_blank" rel="noopener noreferrer"><img src="' + esc(safeImg(i.url)) + '" alt="' + esc(i.alt) + '" loading="lazy"></a>';
      }).join('') + '</section>';
    },
    news: function (b, c) {
      var cnt = Math.max(1, Math.min(12, parseInt(b.count, 10) || 6)), posts = (c.posts || []).slice(0, cnt);
      return '<section class="blk blk-news">' + (b.title ? '<h2>' + esc(b.title) + '</h2>' : '') +
        (posts.length ? '<div class="posts">' + posts.map(postCard).join('') + '</div>' + ((c.posts || []).length > cnt || posts.length >= cnt ? '<a class="more" href="?nyheter">Alla nyheter →</a>' : '') : '<p class="muted">Inga nyheter än.</p>') + '</section>';
    },
    divider: function (b) {
      return '<div class="blk blk-divider sp-' + oneOf(b.space, ['s', 'm', 'l'], 'm') + '">' + (b.line === false ? '' : '<hr>') + '</div>';
    }
  };

  function render(blocks, ctx) {
    ctx = ctx || {};
    if (!ctx.clean) ctx.clean = function (h) { return esc(String(h || '').replace(/<[^>]*>/g, ' ')); };
    return (Array.isArray(blocks) ? blocks : []).map(function (b) {
      try { return b && R[b.type] ? R[b.type](b, ctx) : ''; } catch (e) { return ''; }
    }).join('');
  }

  g.HVBlocks = { render: render, postCard: postCard, esc: esc, fmtDate: fmtDate, safeImg: safeImg, safeLink: safeLink, videoSrc: videoSrc,
    hasNews: function (blocks) { return Array.isArray(blocks) && blocks.some(function (b) { return b && b.type === 'news'; }); } };
})(window);
