(function () {
  var root = document.documentElement;
  root.classList.add('cl-js');
  var KEY = 'setl-arrival-checklist-v1';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.cl-item input[type=checkbox]'));
  var stages = Array.prototype.slice.call(document.querySelectorAll('.cl-stage'));
  if (!boxes.length) return;

  // Place the stars
  Array.prototype.forEach.call(document.querySelectorAll('.cl-stars i'), function (s) {
    s.style.left = s.getAttribute('data-x') + '%';
    s.style.top = s.getAttribute('data-y') + '%';
    s.style.animationDelay = s.getAttribute('data-d') + 's';
  });

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function save() {
    var o = {};
    boxes.forEach(function (b) { if (b.checked) o[b.id] = 1; });
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }
  var saved = load();
  boxes.forEach(function (b) { if (saved[b.id]) b.checked = true; });

  var doneEl = document.getElementById('cl-done');
  var totalEl = document.getElementById('cl-total');
  var bar = document.querySelector('.cl-bar b');
  var barPlane = document.querySelector('.cl-bar i');
  var progress = document.querySelector('.cl-progress');
  var landed = document.querySelector('.cl-landed');
  var landedMsg = document.querySelector('.cl-landed-msg');
  var wasComplete = null;

  function update() {
    var done = 0;
    stages.forEach(function (st) {
      var bs = st.querySelectorAll('input[type=checkbox]');
      var n = 0;
      Array.prototype.forEach.call(bs, function (b) { if (b.checked) n++; });
      done += n;
      var c = st.querySelector('.cl-count');
      if (c) c.textContent = n + ' of ' + bs.length;
      st.classList.toggle('is-done', n === bs.length && bs.length > 0);
    });
    var total = boxes.length;
    var pct = Math.round(done / total * 100);
    if (doneEl) doneEl.textContent = done;
    if (totalEl) totalEl.textContent = total;
    if (bar) bar.style.width = pct + '%';
    if (barPlane) barPlane.style.left = pct + '%';
    var complete = done === total;
    if (progress) progress.classList.toggle('is-complete', complete);
    if (landed) landed.classList.toggle('is-complete', complete);
    if (landedMsg) {
      landedMsg.textContent = complete
        ? 'All 16 steps done. You\u2019re ready for New Zealand.'
        : (total - done) + (total - done === 1 ? ' step' : ' steps') + ' to go before you land.';
    }
    if (complete && wasComplete === false) confetti();
    wasComplete = complete;
  }

  function confetti() {
    if (reduce) return;
    var box = document.createElement('div');
    box.className = 'cl-confetti';
    var colours = ['#0a5bff', '#12a150', '#f47b20', '#8a5cf6', '#ffcc00'];
    for (var i = 0; i < 90; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100) + '%';
      p.style.background = colours[i % colours.length];
      p.style.animationDelay = (Math.random() * 0.6) + 's';
      p.style.setProperty('--dx', (Math.random() * 200 - 100) + 'px');
      p.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 3600);
  }

  boxes.forEach(function (b) {
    b.addEventListener('change', function () { save(); update(); });
  });
  var reset = document.querySelector('.cl-reset');
  if (reset) reset.addEventListener('click', function () {
    boxes.forEach(function (b) { b.checked = false; });
    save(); update();
  });
  update();

  // Stops arrive as you scroll
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -15% 0px', threshold: 0.1 });
    stages.forEach(function (s) { io.observe(s); });
  } else {
    stages.forEach(function (s) { s.classList.add('is-in'); });
  }

  // The route fills and the plane follows as you scroll
  var journey = document.querySelector('.cl-journey');
  var routeFill = document.querySelector('.cl-route b');
  var routePlane = document.querySelector('.cl-route i');
  var ticking = false;
  function onScroll() {
    ticking = false;
    if (!journey || !routeFill) return;
    var r = journey.getBoundingClientRect();
    var h = r.height - 20;
    var mid = window.innerHeight * 0.55;
    var y = Math.max(0, Math.min(h, mid - r.top));
    routeFill.style.height = y + 'px';
    if (routePlane) routePlane.style.top = y + 'px';
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
})();
