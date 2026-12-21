/* Rev.Therapy Garage Lab: animated schematic diagrams.
   One <figure class="lab-anim"> per page holds the SVG, a JSON block with
   steps + part info, the caption and the controls. */
(function () {
  var fig = document.querySelector('.lab-anim');
  if (!fig) return;
  var svg = fig.querySelector('svg');
  var data = JSON.parse(fig.querySelector('script[type="application/json"]').textContent);
  var steps = data.steps, info = data.parts;
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cap = fig.querySelector('.cap-text'), num = fig.querySelector('.cap-num');
  var playBtn = fig.querySelector('.play'), dots = fig.querySelectorAll('.dot');
  var panel = fig.querySelector('.part-info'), chips = fig.querySelectorAll('.chip');
  var STEP_MS = 3000;

  /* ---------- particles ---------- */
  function sample(path, n) {
    var L = path.getTotalLength(), pts = [];
    for (var i = 0; i <= n; i++) { var p = path.getPointAtLength(L * i / n); pts.push([p.x, p.y]); }
    return pts;
  }
  function anchorFractions(path, pts) {
    var a = (path.getAttribute('data-anchors') || '').trim();
    if (!a) return [];
    return a.split(' ').map(function (xy) {
      var c = xy.split(',').map(Number), best = 0, bd = 1e9;
      pts.forEach(function (p, i) { var d = (p[0] - c[0]) * (p[0] - c[0]) + (p[1] - c[1]) * (p[1] - c[1]); if (d < bd) { bd = d; best = i; } });
      return best / (pts.length - 1);
    });
  }
  var layer = svg.querySelector('#particles');
  var streams = [
    // id, count, speed (fraction/s), colour by segment
    { id: 'gIn', n: 46, speed: 0.085, r: 4.2, colors: ['#8fbff5', '#3d9bff', '#62b4ff'], ops: [0.55, 1, 0.95], sizes: [0.8, 1.15, 1.05] },
    { id: 'gEx', n: 34, speed: 0.11, r: 4.6, colors: ['#ff7a1a', '#9a5a32'], ops: [1, 0.6], sizes: [1.15, 0.85] },
    { id: 'gWg', n: 5, speed: 0.12, r: 3.6, colors: ['#ff7a1a'], ops: [0.7], sizes: [0.9] }
  ];
  streams.forEach(function (s) {
    var path = svg.getElementById ? svg.getElementById(s.id) : svg.querySelector('#' + s.id);
    s.pts = sample(path, 500);
    s.marks = anchorFractions(path, s.pts);
    s.dots = [];
    for (var i = 0; i < s.n; i++) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('r', s.r);
      layer.appendChild(c);
      s.dots.push({ el: c, off: i / s.n + (Math.random() - 0.5) * 0.6 / s.n });
    }
  });
  function seg(s, f) { var k = 0; while (k < s.marks.length && f > s.marks[k]) k++; return k; }
  function place(s, t) {
    var last = s.pts.length - 1;
    s.dots.forEach(function (d) {
      var f = ((d.off + t * s.speed) % 1 + 1) % 1;
      var p = s.pts[Math.round(f * last)], k = seg(s, f);
      d.el.setAttribute('cx', p[0].toFixed(1));
      d.el.setAttribute('cy', p[1].toFixed(1));
      d.el.setAttribute('fill', s.colors[k]);
      d.el.setAttribute('opacity', s.ops[k]);
      d.el.setAttribute('r', (s.r * s.sizes[k]).toFixed(2));
    });
  }

  /* ---------- rotating parts ---------- */
  var wC = svg.querySelector('#wC'), wT = svg.querySelector('#wT'), shaft = svg.querySelector('#shaftSpin');
  var pistons = svg.querySelectorAll('.piston'), burns = svg.querySelectorAll('.burn');
  function mech(t) {
    var a = (t * 540) % 360;
    wT.setAttribute('transform', 'translate(760 150) rotate(' + a.toFixed(1) + ')');
    wC.setAttribute('transform', 'translate(520 150) rotate(' + a.toFixed(1) + ')');
    shaft.setAttribute('stroke-dashoffset', (-t * 60 % 18).toFixed(1));
    var order = [0, 2, 3, 1];
    pistons.forEach(function (p, i) {
      var ph = t * 2.2 * Math.PI + order.indexOf(i) * Math.PI / 2;
      p.setAttribute('transform', 'translate(0 ' + (Math.cos(ph) * 18 + 4).toFixed(1) + ')');
      var fire = Math.max(0, -Math.cos(ph)); // near top
      burns[i].setAttribute('opacity', (Math.pow(fire, 6) * 0.9).toFixed(2));
    });
  }

  /* ---------- steps + parts ---------- */
  var step = 0, playing = !reduce.matches, last = performance.now(), stepT = 0, t = 0, visible = true, selected = null;
  function highlight(list) {
    svg.querySelectorAll('.part').forEach(function (g) {
      var on = !list.length || list.indexOf(g.getAttribute('data-part')) > -1;
      g.classList.toggle('dim', !on);
      g.classList.toggle('hl', !!list.length && on);
    });
  }
  function showStep(i) {
    step = (i + steps.length) % steps.length; stepT = 0; selected = null;
    cap.textContent = steps[step].text;
    num.textContent = (step + 1) + ' / ' + steps.length;
    dots.forEach(function (d, k) { d.setAttribute('aria-current', k === step ? 'step' : 'false'); });
    chips.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
    panel.hidden = true;
    highlight(steps[step].parts);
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

  function loop(now) {
    if (!playing || !visible) return;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt; stepT += dt * 1000;
    if (stepT > STEP_MS) showStep(step + 1);
    streams.forEach(function (s) { place(s, t); });
    mech(t);
    requestAnimationFrame(loop);
  }

  playBtn.addEventListener('click', function () { if (!playing && selected) showStep(step); setPlaying(!playing); });
  dots.forEach(function (d, k) { d.addEventListener('click', function () { showStep(k); }); });
  chips.forEach(function (c) { c.addEventListener('click', function () { selectPart(c.dataset.part); }); });
  svg.querySelectorAll('.part').forEach(function (g) {
    g.addEventListener('click', function () { selectPart(g.getAttribute('data-part')); });
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectPart(g.getAttribute('data-part')); } });
  });
  fig.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('.part')) return;
    if (e.key === 'ArrowRight') showStep(step + 1);
    if (e.key === 'ArrowLeft') showStep(step - 1);
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting; last = performance.now();
      if (visible && playing) requestAnimationFrame(loop);
    }).observe(fig);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && playing) { last = performance.now(); requestAnimationFrame(loop); } });
  reduce.addEventListener && reduce.addEventListener('change', function () { setPlaying(!reduce.matches); });

  // initial frame: particles spread along the paths even when motion is off
  streams.forEach(function (s) { place(s, 0); });
  mech(0);
  showStep(0);
  setPlaying(playing);
})();
