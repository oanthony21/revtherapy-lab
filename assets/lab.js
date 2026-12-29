/* Rev.Therapy Garage Lab: animated schematic diagrams.
   One <figure class="lab-anim"> per page holds one or more SVGs, a JSON block
   (steps + part info), the caption and the controls. Everything that moves is
   declared on the SVG itself:
     path.guide[data-stream]   particles flowing along the path (JSON options)
     [data-spin="cx cy deg/s"] rotating part
     [data-dash="px/s period"] moving dashes (shafts, belts)
     [data-engine="cycles/s"]  group of .piston + .burn (optional data-order)
     [data-gauge="cx cy a0 a1"] needle swept from angle a0 to a1
     [data-opacity="drive lo hi"] opacity follows a drive
   Steps can also set named drives ("set": {"soak": 1}); data.init gives their
   start values. A stream with "hot" colours and "heat":"drive" shifts toward them.
   An article can add its own simulation: window.labHook = {step(stepObj, i), tick(dt, D, G)}
   (defined by a <script> in its partial); tick runs every frame, step on each step change.
   Any of them can carry data-drive="engine|turbo|super". Without a throttle
   (data.throttle absent) every drive is 1 and things run at constant speed. */
(function () {
  var fig = document.querySelector('.lab-anim');
  if (!fig) return;
  var svgs = [].slice.call(fig.querySelectorAll('svg'));
  var data = JSON.parse(fig.querySelector('script[type="application/json"]').textContent);
  var steps = data.steps, info = data.parts, useThr = !!data.throttle;
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cap = fig.querySelector('.cap-text'), num = fig.querySelector('.cap-num');
  var playBtn = fig.querySelector('.play'), dots = fig.querySelectorAll('.dot');
  var panel = fig.querySelector('.part-info'), chips = fig.querySelectorAll('.chip');
  var floor = fig.querySelector('.floor');
  function all(sel) { var r = []; svgs.forEach(function (s) { r = r.concat([].slice.call(s.querySelectorAll(sel))); }); return r; }

  /* ---------- drives (throttle model) ---------- */
  var D = { engine: 1, turbo: 1, super: 1, thr: 1 }, tA = 0.2, tB = 0.2;
  if (useThr) { D.thr = D.engine = D.super = D.turbo = 0.2; }
  var target = 0.2, manual = false;
  var G = {}, init = data.init || {}, TAU = data.tau || 0.9;
  Object.keys(init).forEach(function (k) { D[k] = G[k] = init[k]; });
  function stepDrives(dt) {
    Object.keys(G).forEach(function (k) { D[k] += (G[k] - D[k]) * Math.min(1, dt / TAU); });
    if (!useThr) return;
    var thr = manual ? 1 : target;
    D.thr = thr;
    D.engine += (0.25 + 0.75 * thr - D.engine) * Math.min(1, dt / 0.25);
    D.super += (thr - D.super) * Math.min(1, dt / 0.15);          // tied to the crank: near-instant
    var k = thr > tB ? 0.75 : 0.45;                                  // turbo: two lags = slow S-shaped spool
    tA += (thr - tA) * Math.min(1, dt / k);
    tB += (tA - tB) * Math.min(1, dt / k);
    D.turbo = tB;
  }
  function mult(el) {
    var n = el.getAttribute('data-drive');
    if (!n) return useThr ? 0.2 + 0.8 * D.engine : 1;
    if (!(n in G) && !useThr) return 1;
    return 0.2 + 0.8 * D[n];
  }
  function lerp(a, b, t) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), o = '#';
    [16, 8, 0].forEach(function (sh) { var v = Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t); o += (v < 16 ? '0' : '') + v.toString(16); });
    return o;
  }

  /* ---------- particles ---------- */
  function sample(path, n) {
    var L = path.getTotalLength(), pts = [];
    for (var i = 0; i <= n; i++) { var p = path.getPointAtLength(L * i / n); pts.push([p.x, p.y]); }
    return pts;
  }
  function anchors(path, pts) {
    var a = (path.getAttribute('data-anchors') || '').trim();
    if (!a) return [];
    return a.split(' ').map(function (xy) {
      var c = xy.split(',').map(Number), best = 0, bd = 1e9;
      pts.forEach(function (p, i) { var d = (p[0] - c[0]) * (p[0] - c[0]) + (p[1] - c[1]) * (p[1] - c[1]); if (d < bd) { bd = d; best = i; } });
      return best / (pts.length - 1);
    });
  }
  var streams = [];
  svgs.forEach(function (svg) {
    var layer = svg.querySelector('.particles, #particles');
    [].forEach.call(svg.querySelectorAll('path.guide[data-stream]'), function (path) {
      var s = JSON.parse(path.getAttribute('data-stream'));
      s.el = path; s.pts = sample(path, 500); s.marks = anchors(path, s.pts); s.dots = []; s.phase = 0;
      for (var i = 0; i < s.n; i++) {
        var c = document.createElementNS(NS, 'circle');
        layer.appendChild(c);
        s.dots.push({ el: c, off: i / s.n + (Math.sin(i * 12.9898) * 0.5) * 0.6 / s.n });
      }
      streams.push(s);
    });
  });
  function place(s) {
    var last = s.pts.length - 1;
    s.dots.forEach(function (d) {
      var f = ((d.off + s.phase) % 1 + 1) % 1;
      var p = s.pts[Math.round(f * last)], k = 0;
      while (k < s.marks.length && f > s.marks[k]) k++;
      d.el.setAttribute('cx', p[0].toFixed(1));
      d.el.setAttribute('cy', p[1].toFixed(1));
      var col = s.colors[Math.min(k, s.colors.length - 1)];
      if (s.hot && s.heat in D) col = lerp(col, s.hot[Math.min(k, s.hot.length - 1)], Math.max(0, Math.min(1, D[s.heat])));
      d.el.setAttribute('fill', col);
      d.el.setAttribute('opacity', s.ops[Math.min(k, s.ops.length - 1)]);
      d.el.setAttribute('r', (s.r * s.sizes[Math.min(k, s.sizes.length - 1)]).toFixed(2));
    });
  }

  /* ---------- moving parts ---------- */
  var spins = all('[data-spin]').map(function (el) { var v = el.getAttribute('data-spin').split(' ').map(Number); return { el: el, cx: v[0], cy: v[1], rate: v[2], a: 0 }; });
  var dashes = all('[data-dash]').map(function (el) { var v = el.getAttribute('data-dash').split(' ').map(Number); return { el: el, rate: v[0], period: v[1], o: 0 }; });
  var engines = all('[data-engine]').map(function (g) {
    var order = (g.getAttribute('data-order') || '').split(' ').filter(Boolean).map(Number);
    var ps = [].slice.call(g.querySelectorAll('.piston')), bs = [].slice.call(g.querySelectorAll('.burn'));
    if (!order.length) order = ps.map(function (_, i) { return i; });
    return { el: g, rate: +g.getAttribute('data-engine'), ps: ps, bs: bs, order: order, ph: 0 };
  });
  var fades = all('[data-opacity]').map(function (el) { var v = el.getAttribute('data-opacity').split(' '); return { el: el, d: v[0], lo: +v[1], hi: +v[2] }; });
  var gauges = all('[data-gauge]').map(function (el) { var v = el.getAttribute('data-gauge').split(' ').map(Number); return { el: el, cx: v[0], cy: v[1], a0: v[2], a1: v[3] }; });

  function advance(dt) {
    streams.forEach(function (s) { s.phase += dt * s.speed * mult(s.el); });
    spins.forEach(function (s) { s.a = (s.a + dt * s.rate * mult(s.el)) % 360; });
    dashes.forEach(function (d) { d.o = (d.o - dt * d.rate * mult(d.el)) % d.period; });
    engines.forEach(function (e) { e.ph += dt * e.rate * 2 * Math.PI * mult(e.el); });
  }
  function draw() {
    streams.forEach(place);
    spins.forEach(function (s) { s.el.setAttribute('transform', 'translate(' + s.cx + ' ' + s.cy + ') rotate(' + s.a.toFixed(1) + ')'); });
    dashes.forEach(function (d) { d.el.setAttribute('stroke-dashoffset', d.o.toFixed(1)); });
    engines.forEach(function (e) {
      var n = e.ps.length;
      e.ps.forEach(function (p, i) {
        var ph = e.ph + e.order.indexOf(i) * 2 * Math.PI / n;
        p.setAttribute('transform', 'translate(0 ' + (Math.cos(ph) * 18 + 4).toFixed(1) + ')');
        if (e.bs[i]) e.bs[i].setAttribute('opacity', (Math.pow(Math.max(0, -Math.cos(ph)), 6) * 0.9).toFixed(2));
      });
    });
    gauges.forEach(function (g) {
      var n = g.el.getAttribute('data-drive') || 'engine';
      var d = (n in G || useThr) ? D[n] : 1;
      g.el.setAttribute('transform', 'rotate(' + (g.a0 + (g.a1 - g.a0) * d).toFixed(1) + ' ' + g.cx + ' ' + g.cy + ')');
    });
  }

  function drawFades() { fades.forEach(function (f) { var v = D[f.d] == null ? 0 : D[f.d]; f.el.setAttribute('opacity', (f.lo + (f.hi - f.lo) * v).toFixed(3)); }); }

  /* ---------- steps + parts ---------- */
  var step = 0, playing = !reduce.matches, last = performance.now(), stepT = 0, visible = true, selected = null;
  function stepMs() { return steps[step].ms || 3000; }
  function highlight(list) {
    all('.part').forEach(function (g) {
      var on = !list.length || list.indexOf(g.getAttribute('data-part')) > -1;
      g.classList.toggle('dim', !on);
      g.classList.toggle('hl', !!list.length && on);
    });
  }
  function showStep(i) {
    step = (i + steps.length) % steps.length; stepT = 0; selected = null;
    cap.innerHTML = steps[step].text;
    num.textContent = (step + 1) + ' / ' + steps.length;
    dots.forEach(function (d, k) { d.setAttribute('aria-current', k === step ? 'step' : 'false'); });
    chips.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
    panel.hidden = true;
    if (steps[step].throttle != null) target = steps[step].throttle;
    var st = steps[step].set || {};
    Object.keys(st).forEach(function (k) { G[k] = st[k]; if (!(k in D)) D[k] = st[k]; });
    highlight(steps[step].parts);
    if (window.labHook && window.labHook.step) window.labHook.step(steps[step], step);
  }
  function setPlaying(p) {
    playing = p;
    playBtn.setAttribute('aria-label', p ? 'Pause animation' : 'Play animation');
    playBtn.classList.toggle('paused', !p);
    last = performance.now();
    if (p) requestAnimationFrame(loop);
  }
  function selectPart(id) {
    if (!info[id]) return;
    setPlaying(false);
    selected = id;
    highlight([id]);
    chips.forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.part === id ? 'true' : 'false'); });
    panel.querySelector('b').textContent = info[id][0];
    panel.querySelector('p').textContent = info[id][1];
    panel.hidden = false;
  }

  var running = false;
  function loop(now) {
    if (!(playing || manual) || !visible) { running = false; return; }
    running = true;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (playing) { stepT += dt * 1000; if (stepT > stepMs()) showStep(step + 1); }
    stepDrives(dt); if (window.labHook) window.labHook.tick(dt, D, G); advance(dt); draw(); drawFades();
    requestAnimationFrame(loop);
  }
  function kick() { if (!running) { last = performance.now(); requestAnimationFrame(loop); } }

  playBtn.addEventListener('click', function () { if (!playing && selected) showStep(step); setPlaying(!playing); });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { showStep(k); if (!playing) { stepDrives(0); draw(); } }); });
  chips.forEach(function (c) { c.addEventListener('click', function () { selectPart(c.dataset.part); }); });
  all('.part').forEach(function (g) {
    g.addEventListener('click', function () { selectPart(g.getAttribute('data-part')); });
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectPart(g.getAttribute('data-part')); } });
  });
  fig.addEventListener('keydown', function (e) {
    if (e.target.closest && (e.target.closest('.part') || e.target.closest('.floor'))) return;
    if (e.key === 'ArrowRight') showStep(step + 1);
    if (e.key === 'ArrowLeft') showStep(step - 1);
  });

  /* "Hold to floor it": throttle to 100 % while held, then back. */
  if (floor) {
    var on = function (e) { if (e) e.preventDefault(); if (manual) return; manual = true; floor.classList.add('on'); setPlaying(false); highlight([]); panel.hidden = true; cap.innerHTML = data.floor_text || ''; kick(); };
    var off = function () { if (!manual) return; manual = false; floor.classList.remove('on'); target = 0.2; manual = false;
      // let the drives settle for a moment so the turbo can be seen spinning down
      var t0 = performance.now(); (function settle(now) { var dt = Math.min(0.05, (now - last) / 1000); last = now; stepDrives(dt); advance(dt); draw(); if (!playing && !manual && now - t0 < 2500) requestAnimationFrame(settle); })(performance.now()); };
    floor.addEventListener('pointerdown', on);
    floor.addEventListener('pointerup', off); floor.addEventListener('pointerleave', off); floor.addEventListener('pointercancel', off);
    floor.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) on(e); });
    floor.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') off(); });
    floor.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible && playing) kick(); }).observe(fig);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && playing) kick(); });
  if (reduce.addEventListener) reduce.addEventListener('change', function () { setPlaying(!reduce.matches); });

  // first frame: particles spread along their paths even with motion off
  showStep(0);
  if (useThr) { D.engine = 0.4; D.super = D.turbo = tA = tB = target; }
  Object.keys(G).forEach(function (k) { D[k] = G[k]; });
  if (window.labHook) window.labHook.tick(0, D, G);
  advance(0); draw(); drawFades();
  setPlaying(playing);
})();

/* Small looping figures inside articles: <svg data-pulses="cycle-seconds px-per-second">
     path.guide[data-t]   pulses at these fractions of the cycle; data-r size, data-w strength,
                          data-from hides them before that distance (px),
                          data-coll="px s" makes them reach that distance after s seconds
     path[data-strip="x y w h"]  arrival trace: one spike each time a pulse reaches its data-coll point */
(function () {
  var NS = 'http://www.w3.org/2000/svg', reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  [].forEach.call(document.querySelectorAll('svg[data-pulses]'), function (svg) {
    var v = svg.getAttribute('data-pulses').split(' ').map(Number), T = v[0], V = v[1], t = T * 3.1, last = 0, on = false;
    var layer = document.createElementNS(NS, 'g'), P = [], arr = [];
    var guides = [].slice.call(svg.querySelectorAll('path.guide[data-t]'));
    guides[guides.length - 1].parentNode.insertBefore(layer, guides[guides.length - 1].nextSibling);
    guides.forEach(function (g) {
      var L = g.getTotalLength(), pts = [], n = 300, c = (g.getAttribute('data-coll') || '0 0').split(' ').map(Number);
      for (var i = 0; i <= n; i++) { var p = g.getPointAtLength(L * i / n); pts.push([p.x, p.y]); }
      var life = c[1] ? c[1] + (L - c[0]) / V : L / V;
      g.getAttribute('data-t').split(' ').map(Number).forEach(function (f) {
        if (c[1]) arr.push(f * T + c[1]);
        for (var k = 0; k < Math.ceil(life / T); k++) {
          var o = document.createElementNS(NS, 'circle');
          o.setAttribute('r', g.getAttribute('data-r')); o.setAttribute('fill', '#ff7a1a'); layer.appendChild(o);
          P.push({ o: o, t0: f * T, k: k, pts: pts, L: L, c: c, from: +(g.getAttribute('data-from') || 0), w: +(g.getAttribute('data-w') || 1) });
        }
      });
    });
    var strip = svg.querySelector('[data-strip]'), S = strip && strip.getAttribute('data-strip').split(' ').map(Number);
    function draw() {
      P.forEach(function (p) {
        var a = ((t - p.t0) % T + T) % T + p.k * T, d = p.c[1] ? (a < p.c[1] ? a / p.c[1] * p.c[0] : p.c[0] + (a - p.c[1]) * V) : a * V;
        var show = d <= p.L && d >= p.from, q = p.pts[Math.min(300, Math.max(0, Math.round(d / p.L * 300)))];
        p.o.setAttribute('cx', q[0].toFixed(1)); p.o.setAttribute('cy', q[1].toFixed(1)); p.o.setAttribute('opacity', show ? p.w : 0);
      });
      if (!strip) return;
      var s = '';
      for (var x = 0; x <= S[2]; x += 3) {
        var at = t - (1 - x / S[2]) * 2 * T, y = 0;
        arr.forEach(function (a) { var e = ((at - a) % T + 1.5 * T) % T - T / 2; y += Math.exp(-e * e / (2 * 0.0011 * T)); });
        s += (x ? 'L' : 'M') + (S[0] + x) + ',' + (S[1] - Math.min(1, y) * S[3]).toFixed(1);
      }
      strip.setAttribute('d', s);
    }
    function loop(now) { if (!on || document.hidden) { on = false; return; } t += Math.min(0.05, (now - last) / 1000); last = now; draw(); requestAnimationFrame(loop); }
    function go() { if (!on && !reduce.matches) { on = true; last = performance.now(); requestAnimationFrame(loop); } }
    draw();
    var seen = false;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) go(); else on = false; }).observe(svg);
    else { seen = true; go(); }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && seen) go(); });
  });
})();

/* Video cover inside an article: the TikTok player only loads when it's tapped */
[].forEach.call(document.querySelectorAll('.avid-play'), function (b) {
  b.addEventListener('click', function () {
    var i = document.createElement('iframe');
    i.src = b.dataset.src; i.title = b.dataset.title; i.allow = 'fullscreen; encrypted-media'; i.allowFullscreen = true; i.className = 'avid-play';
    b.replaceWith(i); if (window.umami) umami.track('lab-article-video-play');
  });
});
