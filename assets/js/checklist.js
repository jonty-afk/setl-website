// Arrival checklist: ticks are kept in this browser only.
(function () {
  var KEY = 'setl-arrival-checklist-v1';
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.cl-item input'));
  if (!boxes.length) return;
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  boxes.forEach(function (b) { if (saved[b.id]) b.checked = true; });

  function update() {
    var done = 0;
    document.querySelectorAll('.cl-card').forEach(function (card) {
      var bs = card.querySelectorAll('.cl-item input');
      var n = 0;
      bs.forEach(function (b) { if (b.checked) n++; });
      done += n;
      var txt = n + ' of ' + bs.length;
      var c = card.querySelector('.cl-count');
      if (c) c.textContent = txt;
      var stop = document.querySelector('.cl-stop[data-for="' + card.id + '"]');
      if (stop) {
        stop.querySelector('.cl-count').textContent = txt;
        stop.classList.toggle('is-done', n === bs.length);
      }
    });
    var total = boxes.length;
    document.getElementById('cl-done').textContent = done;
    document.getElementById('cl-total').textContent = total;
    document.querySelector('.cl-bar span').style.width = Math.round(done / total * 100) + '%';
    document.querySelector('.cl-progress').classList.toggle('is-complete', done === total);
  }

  function save() {
    var s = {};
    boxes.forEach(function (b) { if (b.checked) s[b.id] = 1; });
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  }

  boxes.forEach(function (b) { b.addEventListener('change', function () { save(); update(); }); });
  var reset = document.querySelector('.cl-reset');
  if (reset) reset.addEventListener('click', function () {
    boxes.forEach(function (b) { b.checked = false; });
    save(); update();
  });
  update();
})();
