/* ══════════════════════════════════════════════════════════════════════════
   DAC SCROLL INTRO  ·  homepage only (index.html)
   ══════════════════════════════════════════════════════════════════════════
   How it works
     • The page opens on plain black with "Scroll down". The first bit of
       scrolling dissolves the black and the eye comes up out of it.
     • The intro video was cut into still frames (assets/intro/, made by
       scripts/make-intro-frames.mjs). A canvas pinned to the screen paints
       whichever frame matches how far down the page you are, so the film
       moves only when you scroll, forwards or backwards.
     • The frame follows the scroll through a short ease and blends between
       neighbouring frames, so a chunky mouse-wheel step still glides.
     • Headlines fade, blur and rise in at their own scroll ranges (set with
       data-range on each .dac-intro__beat in index.html).
     • After the film, the website is a sheet that slides up over it.

   Settings (length, the scroll->video timeline, on/off) live in the
   window.DAC_INTRO block in the <head> of index.html.
   Animations use Framer Motion's browser build (window.Motion).
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var C    = window.DAC_INTRO || {};
  var FR   = window.DAC_INTRO_FRAMES;
  var html = document.documentElement;
  var el   = document.getElementById('dacIntro');

  if (!C.on || !el || !FR) {
    html.classList.remove('dac-intro-on', 'dac-in-intro', 'dac-intro-jumping');
    if (el) el.parentNode.removeChild(el);
    return;
  }
  window.__dacIntroAlive = true;

  var M      = window.Motion || null;               // Framer Motion
  var stage  = el.querySelector('.dac-intro__stage');
  var cam    = el.querySelector('.dac-intro__cam');
  var canvas = document.getElementById('dacIntroCanvas');
  var ctx    = canvas.getContext('2d', { alpha: false });
  var black  = el.querySelector('.dac-intro__black');
  var hint   = el.querySelector('.dac-intro__hint');
  var hintIn = el.querySelector('.dac-intro__hint-in');
  var veil   = el.querySelector('.dac-intro__veil');
  var scrim  = el.querySelector('.dac-intro__scrim');
  var top    = el.querySelector('.dac-intro__top');
  var meta   = document.querySelector('meta[name="theme-color"]');
  var quiet  = C.jump || C.restore;                 // arrived mid-page: no fade-in of the opening

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIn(t)  { return t * t * t; }
  function smooth(t)  { return t * t * (3 - 2 * t); }
  function seg(p, a, b) { return b <= a ? (p >= b ? 1 : 0) : clamp((p - a) / (b - a), 0, 1); }

  /* ── 1. which frame set: tall phones get the 9:16 crop ──────────────── */
  var SET = (window.innerHeight > window.innerWidth * 1.05 && FR.mobile) ? FR.mobile : FR.desktop;
  var N   = SET.count;
  var imgs = new Array(N);
  var ok   = new Uint8Array(N);

  // DAC_INTRO.timeline is [scroll 0-1, video second]; turn seconds into frame numbers
  var TL = (C.timeline || [[0, 0], [1, 1e9]]).map(function (k) {
    return [k[0], clamp(k[1] * FR.fps / SET.step, 0, N - 1)];
  });
  function frameAt(p) {
    for (var i = 1; i < TL.length; i++) {
      if (p <= TL[i][0]) {
        var a = TL[i - 1], b = TL[i];
        return a[1] + (b[1] - a[1]) * ((p - a[0]) / ((b[0] - a[0]) || 1));
      }
    }
    return TL[TL.length - 1][1];
  }

  /* ── 2. loading: frame 0, then every 8th frame, then fill the gaps ─────
     The black opening screen covers this, so there's no loading animation. */
  var order = [], queued = new Uint8Array(N);
  [8, 4, 2, 1].forEach(function (stride, pass) {
    for (var i = 0; i < N; i += stride) if (!queued[i]) { queued[i] = 1; order.push(i); }
    if (!pass && !queued[N - 1]) { queued[N - 1] = 1; order.push(N - 1); }
  });
  var nextLoad = 0, active = 0, dirty = true;

  function pad3(n) { return ('00' + n).slice(-3); }
  function pump() {
    while (active < 8 && nextLoad < order.length) load(order[nextLoad++]);
  }
  function load(i) {
    active++;
    var im = new Image();
    im.decoding = 'async';
    im.onload  = function () { imgs[i] = im; ok[i] = 1; done(); };
    im.onerror = done;
    im.src = SET.path + pad3(i) + '.webp';
  }
  function done() { active--; dirty = true; wake(); pump(); }

  /* ── 3. headline beats ───────────────────────────────────────────────── */
  // Wraps each word of a headline in its own span so the words can stagger.
  function splitWords(h) {
    var nodes = [].slice.call(h.childNodes);
    h.textContent = '';
    nodes.forEach(function (n) {
      var s;
      if (n.nodeType === 3) {
        n.textContent.split(/(\s+)/).forEach(function (w) {
          if (!w) return;
          if (/^\s+$/.test(w)) { h.appendChild(document.createTextNode(' ')); return; }
          s = document.createElement('span'); s.className = 'x'; s.textContent = w; h.appendChild(s);
        });
      } else if (n.nodeType === 1 && n.tagName === 'BR') {
        h.appendChild(n);
      } else if (n.nodeType === 1 && n.tagName === 'EM') {
        // highlighted words: one <em> per word so they stagger too
        n.textContent.split(/\s+/).filter(Boolean).forEach(function (w, j) {
          if (j) h.appendChild(document.createTextNode(' '));
          var em = document.createElement('em'); em.textContent = w;
          s = document.createElement('span'); s.className = 'x'; s.appendChild(em); h.appendChild(s);
        });
      } else if (n.nodeType === 1) {
        s = document.createElement('span'); s.className = 'x'; s.appendChild(n); h.appendChild(s);
      }
    });
  }

  var beats = [].slice.call(el.querySelectorAll('.dac-intro__beat')).map(function (b) {
    var h = b.querySelector('.dac-intro__h');
    if (h) splitWords(h);
    [].slice.call(b.querySelectorAll('.dac-intro__eyebrow, .dac-intro__sub, .dac-intro__badge'))
      .forEach(function (n) { n.classList.add('x'); });
    return {
      el: b, parts: [].slice.call(b.querySelectorAll('.x')), shown: false, cache: [],
      r: (b.getAttribute('data-range') || '0 0 1 1').trim().split(/\s+/).map(Number)
    };
  });

  var veilO = -1;
  function updateBeats(p) {
    var most = 0;                                   // how visible the most visible headline is
    for (var k = 0; k < beats.length; k++) {
      var B = beats[k], r = B.r;
      var tin = seg(p, r[0], r[1]), tout = seg(p, r[2], r[3]);
      if (!(tin > 0 && tout < 1)) {
        if (B.shown) { B.shown = false; B.el.style.visibility = 'hidden'; }
        continue;
      }
      if (!B.shown) { B.shown = true; B.el.style.visibility = 'visible'; }
      most = Math.max(most, Math.min(tin, 1 - tout));
      var n = B.parts.length, S = .45;
      for (var i = 0; i < n; i++) {
        var off = n > 1 ? S * i / (n - 1) : 0;
        var e = easeOut(clamp(tin * (1 + S) - off, 0, 1));
        var x = easeIn(clamp(tout * (1 + S) - off, 0, 1));
        var css = 'opacity:' + (e * (1 - x)).toFixed(3) +
          ';transform:translate3d(0,' + ((1 - e) * .55 - x * .45).toFixed(3) + 'em,0)' +
          ';filter:blur(' + ((1 - e) * 10 + x * 8).toFixed(2) + 'px)';
        if (B.cache[i] !== css) { B.cache[i] = css; B.parts[i].style.cssText = css; }
      }
    }
    var vo = +most.toFixed(3);
    if (veil && vo !== veilO) { veilO = vo; veil.style.opacity = vo; }
  }

  /* ── 4. geometry + canvas ────────────────────────────────────────────── */
  var stageH = 0, animDist = 1, trackTop = 0, cw = 0, ch = 0;
  var fit = { x: 0, y: 0, w: 0, h: 0 };

  function measure() {
    stageH   = stage.offsetHeight || window.innerHeight;
    animDist = Math.max(1, el.offsetHeight - 2 * stageH);
    trackTop = el.getBoundingClientRect().top + window.scrollY;

    var cssW = stage.clientWidth || window.innerWidth, cssH = stage.clientHeight || window.innerHeight;
    var scale = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(cssW * scale), h = Math.round(cssH * scale);
    var cap = Math.max(cssW, SET.width * 1.6);       // no point painting far beyond the source size
    if (w > cap) { h = Math.round(h * cap / w); w = Math.round(cap); }
    if (w !== cw || h !== ch) {
      cw = canvas.width = w; ch = canvas.height = h;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    }
    var s = Math.max(cw / SET.width, ch / SET.height);
    fit.w = SET.width * s; fit.h = SET.height * s;
    fit.x = (cw - fit.w) / 2; fit.y = (ch - fit.h) / 2;
    dirty = true;
  }

  function nearest(i) {
    if (ok[i]) return i;
    for (var d = 1; d < N; d++) {
      if (i - d >= 0 && ok[i - d]) return i - d;
      if (i + d < N && ok[i + d]) return i + d;
    }
    return -1;
  }
  var drawnF = -1;
  function draw(f) {
    var i = Math.floor(f), t = f - i;
    var a = nearest(i);
    if (a < 0) return false;
    ctx.globalAlpha = 1;
    ctx.drawImage(imgs[a], fit.x, fit.y, fit.w, fit.h);
    if (t > .02 && i + 1 < N) {                     // blend towards the next frame for sub-frame smoothness
      var b = nearest(i + 1);
      if (b >= 0 && b !== a) {
        ctx.globalAlpha = t;
        ctx.drawImage(imgs[b], fit.x, fit.y, fit.w, fit.h);
        ctx.globalAlpha = 1;
      }
    }
    return true;
  }

  /* ── 5. the loop: scroll -> eased progress -> frame, text, camera ───── */
  var p = 0, running = false, lastT = 0, inIntro = null, loading = false;
  var mx = 0, my = 0, px = 0, py = 0;
  var camCss = '', scrimO = -1, blackO = -1, hintCss = '', topO = -1;
  var entered = quiet;                              // the logo + "Scroll down" have faded in

  function tick(now) {
    var dt = Math.min(64, (now - lastT) || 16); lastT = now;
    var s  = window.scrollY - trackTop;
    var pT = clamp(s / animDist, 0, 1);
    var c  = clamp((s - animDist) / stageH, 0, 1);   // 0..1 while the site slides over the film
    var offscreen = s > animDist + stageH + 2;

    if (!loading && !offscreen) { loading = true; pump(); }   // (mid-page arrivals load once you scroll up)
    if (offscreen) p = pT;
    else {
      p += (pT - p) * (1 - Math.exp(-dt / 120));       // the glide: ~120 ms behind your scroll
      if (Math.abs(pT - p) < .0004) p = pT;
    }

    if (!offscreen) {
      var f = frameAt(p);
      if (dirty || Math.abs(f - drawnF) > .01) { if (draw(f)) { drawnF = f; dirty = false; } }

      // the black opening dissolves into the eye over the first ~6% of the scroll
      var bo = +(1 - smooth(seg(p, .008, .06))).toFixed(3);
      if (bo !== blackO) { blackO = bo; black.style.opacity = bo; black.style.visibility = bo ? '' : 'hidden'; }

      // "Scroll down" drifts up and away as soon as you start
      var h = seg(p, 0, .022);
      var hc = 'opacity:' + (1 - h).toFixed(3) + ';transform:translate3d(0,' + (-h * 28).toFixed(1) + 'px,0)' +
               (h >= 1 ? ';visibility:hidden' : '');
      if (hc !== hintCss) { hintCss = hc; hint.style.cssText = hc; }

      px += (mx - px) * (1 - Math.exp(-dt / 260));
      py += (my - py) * (1 - Math.exp(-dt / 260));
      var sc = (1.04 + .05 * p) * (1 - .07 * c);
      var css = 'translate3d(' + px.toFixed(2) + 'px,' + py.toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ')';
      if (css !== camCss) { camCss = css; cam.style.transform = css; }

      var so = +(c * .78).toFixed(3);
      if (so !== scrimO) { scrimO = so; scrim.style.opacity = so; }

      updateBeats(p);

      if (entered) {                                  // logo fades out as the site slides over
        var tO = +(1 - c).toFixed(3);
        if (tO !== topO) { topO = tO; top.style.opacity = tO; }
      }
    } else {
      dirty = false;
    }

    // the site's nav, cookie bar and chat bubble come back once the sheet is nearly up
    var nowIn = s < animDist + stageH * .9;
    if (nowIn !== inIntro) {
      inIntro = nowIn;
      html.classList.toggle('dac-in-intro', nowIn);
      if (meta && C.themeColor) meta.setAttribute('content', nowIn ? '#05030a' : C.themeColor);
    }

    var settled = Math.abs(pT - p) < .0004 && Math.abs(mx - px) < .05 && Math.abs(my - py) < .05;
    if ((offscreen || settled) && !dirty) { running = false; return; }
    requestAnimationFrame(tick);
  }
  function wake() {
    if (running) return;
    running = true; lastT = performance.now();
    requestAnimationFrame(tick);
  }

  window.addEventListener('scroll', wake, { passive: true });
  var rz;
  window.addEventListener('resize', function () {
    clearTimeout(rz); rz = setTimeout(function () { measure(); wake(); }, 120);
  });
  if (window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', function (e) {
      if (!inIntro) return;
      mx = (e.clientX / window.innerWidth - .5) * -18;
      my = (e.clientY / window.innerHeight - .5) * -12;
      wake();
    }, { passive: true });
  }

  /* ── 6. opening: logo and "Scroll down" fade up on the black ────────── */
  if (quiet) {
    top.style.opacity = 1; hintIn.style.opacity = 1;
  } else if (M) {
    M.animate([top, hintIn], { opacity: [0, 1], y: [10, 0] },
      { duration: 1.2, delay: M.stagger(.25, { startDelay: .35 }), ease: [0.22, 0.61, 0.36, 1] })
      .finished.then(function () { entered = true; wake(); });
  } else {
    el.classList.add('no-motion');
    setTimeout(function () { entered = true; wake(); }, 1400);
  }

  /* ── 7. start ────────────────────────────────────────────────────────── */
  // Remember where the visitor is, so Reload and Back put them back there
  // (the browser can't: the page is still growing when it would try).
  var saveT;
  function savePos() { try { sessionStorage.setItem('dacIntroY', String(Math.round(window.scrollY))); } catch (e) {} }
  window.addEventListener('scroll', function () { clearTimeout(saveT); saveT = setTimeout(savePos, 200); }, { passive: true });
  window.addEventListener('pagehide', savePos);

  measure();
  if (!quiet) {
    loading = true; pump();
    window.scrollTo(0, 0);
  } else if (C.jump || C.restoreY > 0) {
    // Arriving from another DAC page, with #section in the URL, or after a
    // Reload/Back: wait for the site to render, then land on the hero, that
    // section, or the visitor's old spot - not on the film.
    var t0 = performance.now(), hash = '';
    try { if (C.jump) hash = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
    (function land() {
      measure();
      var target = hash ? document.getElementById(hash) : null;
      var want = C.jump ? siteTop() : C.restoreY;
      var ready = (hash ? !!target : true) &&
                  document.documentElement.scrollHeight >= want + window.innerHeight;
      if (!ready && performance.now() - t0 < 5000) return requestAnimationFrame(land);
      html.style.scrollBehavior = 'auto';
      if (target) target.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, want);
      html.style.scrollBehavior = '';
      p = clamp((window.scrollY - trackTop) / animDist, 0, 1); dirty = true;
      html.classList.remove('dac-intro-jumping');
      wake();
    })();
  }
  function siteTop() { return trackTop + animDist + stageH; }
  wake();
})();
