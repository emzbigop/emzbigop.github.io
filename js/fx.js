// Cinematic background + interactive effects. No dependencies.
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function isLight() {
    var t = root.getAttribute('data-theme');
    if (t) return t === 'light';
    return window.matchMedia('(prefers-color-scheme: light)').matches;
  }

  function layer(cls, tag) {
    var el = document.createElement(tag || 'div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    return el;
  }

  /* ================= background canvas ================= */
  var canvas = layer('bg-canvas', 'canvas');
  layer('bg-vignette');
  layer('bg-grain');
  var glow = finePointer && !reduce ? layer('cursor-glow') : null;
  var progress = layer('scroll-progress');

  var ctx = canvas.getContext('2d');
  var off = document.createElement('canvas');
  var octx = off.getContext('2d');
  var W = 0, H = 0, dpr = 1;

  // Slow-moving coloured light sources (the "aurora").
  var BLOBS = [
    { c: [70, 110, 255], r: 0.55, ax: 0.36, ay: 0.30, sx: 0.00011, sy: 0.00014, p: 0.0, d: 0.6, a: 1 },
    { c: [139, 92, 246], r: 0.50, ax: 0.40, ay: 0.34, sx: 0.00009, sy: 0.00012, p: 2.1, d: 0.9, a: 1 },
    { c: [6, 182, 212],  r: 0.44, ax: 0.38, ay: 0.32, sx: 0.00013, sy: 0.00008, p: 4.2, d: 0.4, a: 0.9 },
    { c: [236, 72, 153], r: 0.34, ax: 0.30, ay: 0.38, sx: 0.00007, sy: 0.00011, p: 1.0, d: 1.1, a: 0.6 }
  ];

  // Star / dust particles with depth (z) for parallax.
  var MAX_STARS = 220;
  var stars = [];
  for (var i = 0; i < MAX_STARS; i++) {
    stars.push({
      x: Math.random(), y: Math.random(),
      z: 0.2 + Math.random() * 0.8,
      tp: Math.random() * Math.PI * 2,
      ts: 0.5 + Math.random() * 1.5,
      ox: 0, oy: 0
    });
  }
  var streaks = [];
  var nextStreak = 3000;

  var pointer = { x: -9999, y: -9999, sx: -9999, sy: -9999, active: false, nx: 0.5, ny: 0.5, snx: 0.5, sny: 0.5 };
  var lightT = isLight() ? 1 : 0;
  var lightTarget = lightT;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    off.width = Math.max(1, Math.ceil(W / 4));
    off.height = Math.max(1, Math.ceil(H / 4));
    if (reduce) draw(0);
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function draw(t) {
    var sy = window.scrollY || 0;
    lightT += (lightTarget - lightT) * (reduce ? 1 : 0.06);
    pointer.snx += (pointer.nx - pointer.snx) * 0.04;
    pointer.sny += (pointer.ny - pointer.sny) * 0.04;
    pointer.sx += (pointer.x - pointer.sx) * 0.18;
    pointer.sy += (pointer.y - pointer.sy) * 0.18;

    // ---- aurora, drawn small and scaled up for a soft, cheap blur ----
    octx.setTransform(off.width / W, 0, 0, off.height / H, 0, 0);
    octx.clearRect(0, 0, W, H);
    var blobAlpha = lerp(0.34, 0.17, lightT);
    var scrollShift = Math.min(sy / Math.max(H, 1), 3) * H * 0.08;
    for (var b = 0; b < BLOBS.length; b++) {
      var o = BLOBS[b];
      var R = Math.max(W, H) * o.r;
      var x = W * (0.5 + o.ax * Math.sin(t * o.sx + o.p)) - (pointer.snx - 0.5) * 120 * o.d;
      var y = H * (0.5 + o.ay * Math.cos(t * o.sy + o.p * 1.3)) - (pointer.sny - 0.5) * 90 * o.d - scrollShift * o.d;
      var a = blobAlpha * o.a;
      var g = octx.createRadialGradient(x, y, 0, x, y, R);
      var rgb = o.c[0] + ',' + o.c[1] + ',' + o.c[2];
      g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      g.addColorStop(0.45, 'rgba(' + rgb + ',' + a * 0.4 + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      octx.fillStyle = g;
      octx.fillRect(x - R, y - R, R * 2, R * 2);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // ---- stars ----
    var sr = Math.round(lerp(225, 40, lightT)), sg = Math.round(lerp(232, 60, lightT)), sb = Math.round(lerp(255, 120, lightT));
    var starAlpha = lerp(1, 0.45, lightT);
    var n = Math.min(MAX_STARS, Math.round((W * H) / 8000));
    var REPEL = 130, LINK = 150;
    var px = pointer.sx, py = pointer.sy;
    for (var s = 0; s < n; s++) {
      var st = stars[s];
      var x2 = st.x * W + (0.5 - pointer.snx) * 60 * st.z;
      var y2 = st.y * H - (sy * 0.12 + t * 0.006) * st.z + (0.5 - pointer.sny) * 40 * st.z;
      y2 = ((y2 % H) + H) % H;

      var dx = x2 - px, dy = y2 - py, d2 = dx * dx + dy * dy;
      var tx = 0, ty = 0, d = 0;
      if (pointer.active && d2 < LINK * LINK) {
        d = Math.sqrt(d2) || 1;
        if (d < REPEL) {
          var f = (1 - d / REPEL) * 26 * st.z;
          tx = (dx / d) * f; ty = (dy / d) * f;
        }
      }
      st.ox += (tx - st.ox) * 0.08;
      st.oy += (ty - st.oy) * 0.08;
      x2 += st.ox; y2 += st.oy;

      var tw = 0.55 + 0.45 * Math.sin(t * 0.002 * st.ts + st.tp);
      var al = (0.2 + 0.65 * st.z) * tw * starAlpha;
      ctx.fillStyle = 'rgba(' + sr + ',' + sg + ',' + sb + ',' + al + ')';
      ctx.beginPath();
      ctx.arc(x2, y2, st.z * 1.4 + 0.2, 0, Math.PI * 2);
      ctx.fill();

      if (pointer.active && d && d < LINK) {
        ctx.strokeStyle = 'rgba(' + sr + ',' + sg + ',' + sb + ',' + (1 - d / LINK) * 0.28 * starAlpha + ')';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    }

    // ---- shooting stars (dark mode only) ----
    if (!reduce && t > nextStreak && lightT < 0.5) {
      var ang = 0.35 + Math.random() * 0.3;
      var sp = 0.9 + Math.random() * 0.6;
      streaks.push({ x: Math.random() * W * 0.8, y: Math.random() * H * 0.4, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, born: t, life: 900 });
      nextStreak = t + 5000 + Math.random() * 7000;
    }
    for (var k = streaks.length - 1; k >= 0; k--) {
      var sk = streaks[k];
      var age = t - sk.born;
      if (age > sk.life) { streaks.splice(k, 1); continue; }
      var hx = sk.x + sk.vx * age, hy = sk.y + sk.vy * age;
      var tl = 140;
      var fade = Math.sin((age / sk.life) * Math.PI) * (1 - lightT);
      var lg = ctx.createLinearGradient(hx, hy, hx - sk.vx * tl, hy - sk.vy * tl);
      lg.addColorStop(0, 'rgba(255,255,255,' + 0.9 * fade + ')');
      lg.addColorStop(1, 'rgba(160,190,255,0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - sk.vx * tl, hy - sk.vy * tl);
      ctx.stroke();
    }
  }

  function loop(t) {
    draw(t);
    if (glow) glow.style.transform = 'translate(' + pointer.sx + 'px,' + pointer.sy + 'px)';
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  if (reduce) draw(0); else requestAnimationFrame(loop);

  window.addEventListener('pointermove', function (e) {
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (!pointer.active) { pointer.sx = e.clientX; pointer.sy = e.clientY; }
    pointer.nx = e.clientX / W; pointer.ny = e.clientY / H;
    pointer.active = true;
    if (glow) glow.classList.add('on');
  }, { passive: true });
  document.addEventListener('pointerleave', function () {
    pointer.active = false;
    if (glow) glow.classList.remove('on');
  });

  // React to the theme toggle and OS theme changes.
  function themeChanged() {
    lightTarget = isLight() ? 1 : 0;
    if (reduce) draw(0);
  }
  new MutationObserver(themeChanged).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', themeChanged);

  /* ================= scroll: header, progress, hero parallax ================= */
  var header = document.querySelector('header');
  var heroWrap = document.querySelector('.hero .wrap');
  var ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY || 0;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
    if (header) header.classList.toggle('scrolled', y > 8);
    if (heroWrap && !reduce) {
      var p = Math.min(y / 600, 1);
      heroWrap.style.transform = 'translateY(' + y * 0.25 + 'px)';
      heroWrap.style.opacity = String(1 - p * 0.9);
    }
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  /* ================= reveal on scroll ================= */
  var revealSel = [
    '.hero .wrap > *', 'section h2', '.section-note', '.prose p',
    '.card', '.skill', '.link-pill',
    '.resume-head', '.resume-summary', '.entry', '.skill-list > div'
  ].join(',');
  var revealEls = document.querySelectorAll(revealSel);
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) {
      var idx = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.style.setProperty('--d', Math.min(idx, 6) * 90 + 'ms');
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  /* ================= active nav link ================= */
  var navLinks = document.querySelectorAll('.nav-links a[href^="#"]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    navLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = byId[en.target.id];
        if (!a) return;
        if (en.isIntersecting) {
          navLinks.forEach(function (l) { l.classList.remove('is-active'); });
          a.classList.add('is-active');
        } else {
          a.classList.remove('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(byId).forEach(function (id) {
      var sec = document.getElementById(id);
      if (sec) navIO.observe(sec);
    });
  }

  if (!finePointer || reduce) return;

  /* ================= card tilt + spotlight ================= */
  document.querySelectorAll('.card, .skill').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      el.style.setProperty('--mx', x + 'px');
      el.style.setProperty('--my', y + 'px');
      el.style.setProperty('--rx', ((0.5 - y / r.height) * 7).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((x / r.width - 0.5) * 9).toFixed(2) + 'deg');
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });

  /* ================= magnetic buttons ================= */
  document.querySelectorAll('.btn, .theme-toggle, .link-pill').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      var dx = e.clientX - (r.left + r.width / 2);
      var dy = e.clientY - (r.top + r.height / 2);
      el.style.setProperty('--tx', (dx * 0.22).toFixed(1) + 'px');
      el.style.setProperty('--ty', (dy * 0.3).toFixed(1) + 'px');
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--tx', '0px');
      el.style.setProperty('--ty', '0px');
    });
  });
})();
