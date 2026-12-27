/* Part-time jobs on /jobs/. The list comes from SETL's jobs-feed function, the same one the
   app uses (landed-app: src/lib/job-feed.ts and src/components/job-feed-card.tsx; keep the two in step).
   Adzuna's rules: open to everyone, their label and link on every job, and never a count of jobs on screen.
   Every word shown comes from the page, so it is translated. Job text is only ever set as text, never as HTML. */
(function () {
  var root = document.querySelector('[data-jobs]');
  var card = document.getElementById('job-card');
  var api = document.body.getAttribute('data-api');
  if (!root || !card || !api || !window.fetch) return;
  var list = root.querySelector('[data-jobs-list]');
  var kindsBox = root.querySelector('[data-jobs-kinds]');
  var msg = root.querySelector('[data-jobs-msg]');
  var blocks = Array.prototype.slice.call(list.querySelectorAll('[data-jobs-after]'));
  var words = {};
  document.querySelectorAll('[data-jobs-words] [data-w]').forEach(function (el) { words[el.getAttribute('data-w')] = el.textContent; });
  var KINDS = ['food', 'retail', 'cleaning', 'hotel', 'warehouse', 'animals', 'events', 'service'];
  var CITIES = ['auckland', 'hamilton'];
  var jobs = [];
  var city = '';
  var kind = '';

  function kindOf(job) {
    var title = job.title.toLowerCase();
    var all = title + ' ' + job.company.toLowerCase();
    if (/animal|\bpets?\b|kennel|spca/.test(title)) return 'animals';
    if (/clean|housekeep|laundry|room attendant/.test(title)) return 'cleaning';
    if (/wait(er|ress|ing|staff)|barista|bartender|\bbar\b|caf[eé]|kitchen|dish|food|beverage|hospitality|catering|takeaway/.test(title)) return 'food';
    if (/ambassador|\bevents?\b|usher/.test(title)) return 'events';
    if (/porter|valet|hotel|concierge/.test(title)) return 'hotel';
    // "The Warehouse" is a chain of shops, not a warehouse.
    if (/sales|retail|\bshop|merchandis|checkout|cashier|supermarket|the warehouse/.test(all)) return 'retail';
    if (/warehouse|pack(er|ing)|pick(er|ing)|store ?person|night ?fill/.test(title)) return 'warehouse';
    return 'service';
  }
  // Ads often open with a heading or a reference number: start at the first real words, or show nothing.
  var LABELS = /^(\*|job description|description|introduction|about (the|this) (role|opportunity|position|job)|the (role|opportunity)|position summary|overview|who are we\??|here’s where you come in)[\s:.–-]*/i;
  function cleanAbout(raw) {
    var text = String(raw || '').trim();
    for (var i = 0; i < 4 && LABELS.test(text); i += 1) text = text.replace(LABELS, '').trim();
    if (/^job (identification|id|category|number)\b/i.test(text) || /\bR-\d{4,}\b/.test(text.slice(0, 60))) return '';
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
  }
  function isJob(job) {
    return !!job && ['id', 'city', 'title', 'company', 'place', 'url'].every(function (key) { return typeof job[key] === 'string'; }) &&
      /^https:\/\/([a-z0-9-]+\.)*adzuna\.co\.nz\//i.test(job.url);
  }
  function daysOld(posted) {
    var at = Date.parse(posted);
    return isNaN(at) ? null : Math.max(0, Math.floor((Date.now() - at) / 86400000));
  }
  function icon(svg, name) { svg.querySelector('use').setAttribute('href', '#job-i-' + name); }
  function fill(el, selector, text) {
    var target = el.querySelector(selector);
    if (text) target.textContent = text;
    else target.hidden = true;
  }

  function cardFor(job) {
    var el = card.content.firstElementChild.cloneNode(true);
    var days = daysOld(job.posted);
    var when = days === null ? '' : days === 0 ? words.today : days === 1 ? words.yesterday : words.ago.replace('{count}', days);
    var hours = job.hours === 'casual' ? words.casual : job.hours === 'part' ? words.part : '';
    fill(el, '.job-kind', words[job.kind]);
    el.querySelector('.job-new').hidden = days === null || days > 3;
    icon(el.querySelector('.job-ico'), job.kind);
    fill(el, '.job-title', job.title);
    fill(el, '.job-company', job.company);
    fill(el, '.job-place', job.place);
    fill(el, '.job-pay', job.pay);
    if (hours) el.querySelector('.job-hours dd').textContent = hours;
    else el.querySelector('.job-hours').hidden = true;
    if (when) el.querySelector('.job-posted dd').textContent = when;
    else el.querySelector('.job-posted').hidden = true;
    el.querySelector('.job-facts').hidden = !hours && !when;
    fill(el, '.job-about', cleanAbout(job.about));
    var see = el.querySelector('.job-see');
    see.href = job.url;
    see.setAttribute('aria-label', see.textContent + ': ' + job.title);
    return el;
  }

  function kindButton(name, chosen) {
    var el = document.createElement('button');
    el.type = 'button';
    el.setAttribute('aria-pressed', String(chosen));
    el.addEventListener('click', function () { kind = name; draw(); remember(); });
    el.className = 'jobs-kind';
    var ring = document.createElement('span');
    ring.className = 'jobs-kind-ring';
    ring.setAttribute('aria-hidden', 'true');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'use'));
    icon(svg, name || 'all');
    ring.appendChild(svg);
    var label = document.createElement('span');
    label.textContent = words[name || 'all'];
    el.appendChild(ring);
    el.appendChild(label);
    return el;
  }

  // The choice stays in the address, so /jobs/?city=hamilton&type=food can be shared.
  function remember() {
    var query = [];
    if (city) query.push('city=' + city);
    if (kind) query.push('type=' + kind);
    try { history.replaceState(null, '', location.pathname + (query.length ? '?' + query.join('&') : '') + location.hash); } catch (e) {}
  }

  function draw() {
    var here = jobs.filter(function (job) { return !city || job.city === city; });
    var kinds = KINDS.filter(function (name) { return here.some(function (job) { return job.kind === name; }); });
    if (kinds.indexOf(kind) < 0) kind = '';
    var shown = here.filter(function (job) { return !kind || job.kind === kind; });
    var focused = kindsBox.contains(document.activeElement) ? Array.prototype.indexOf.call(kindsBox.children, document.activeElement) : -1;
    var scrolled = kindsBox.scrollLeft;
    kindsBox.textContent = '';
    if (kinds.length > 1) [''].concat(kinds).forEach(function (name) { kindsBox.appendChild(kindButton(name, name === kind)); });
    kindsBox.scrollLeft = scrolled;
    if (focused >= 0 && kindsBox.children[focused]) kindsBox.children[focused].focus();
    document.querySelectorAll('[data-jobs-cities] [data-city]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-city') === city));
    });
    list.textContent = '';
    shown.forEach(function (job) { list.appendChild(cardFor(job)); });
    blocks.forEach(function (block) {
      var cards = list.querySelectorAll('.job');
      var before = cards[Number(block.getAttribute('data-jobs-after'))];
      list.insertBefore(block, before || null);
    });
    msg.hidden = shown.length > 0;
  }

  var asked = new URLSearchParams(location.search);
  if (CITIES.indexOf(asked.get('city')) >= 0) city = asked.get('city');
  if (KINDS.indexOf(asked.get('type')) >= 0) kind = asked.get('type');
  document.querySelectorAll('[data-jobs-cities] [data-city]').forEach(function (button) {
    button.addEventListener('click', function () { city = button.getAttribute('data-city'); draw(); remember(); });
  });

  fetch(api.replace(/\/$/, '') + '/functions/v1/jobs-feed')
    .then(function (res) { return res.ok ? res.json() : { jobs: [] }; })
    .catch(function () { return { jobs: [] }; })
    .then(function (body) {
      jobs = (Array.isArray(body.jobs) ? body.jobs : []).filter(isJob);
      jobs.forEach(function (job) { job.kind = kindOf(job); });
      draw();
    });
})();
