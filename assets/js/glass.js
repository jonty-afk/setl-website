// Liquid glass level for this device, set before the page paints:
//   full: see-through glass on forms, chips and some buttons (newer phones, Macs and PCs)
//   lite: the same glass look without the blur (budget Android, Data Saver on)
//   none: solid colours (no blur support, or the visitor asked for less see-through)
// Add ?glass=full, ?glass=lite or ?glass=none to a page to see a level; ?glass=auto goes back.
(function () {
  var root = document.documentElement;
  var forced = null;
  try {
    var q = /[?&]glass=(full|lite|none|auto)\b/.exec(location.search);
    if (q) {
      if (q[1] === 'auto') sessionStorage.removeItem('setl-glass');
      else sessionStorage.setItem('setl-glass', q[1]);
    }
    forced = sessionStorage.getItem('setl-glass');
  } catch (e) {}

  function media(query) {
    return !!(window.matchMedia && window.matchMedia(query).matches);
  }

  var tier = 'full';
  if (forced) {
    tier = forced;
  } else {
    var canBlur =
      !!(window.CSS && CSS.supports) &&
      (CSS.supports('backdrop-filter', 'blur(2px)') || CSS.supports('-webkit-backdrop-filter', 'blur(2px)'));
    var n = navigator;
    var saveData = !!(n.connection && n.connection.saveData);
    // deviceMemory only exists in Chrome-based browsers, which is where the slow phones are.
    // Safari and Firefox do not report it, and they handle glass well.
    var lowEnd = typeof n.deviceMemory === 'number' && (n.deviceMemory <= 4 || (n.hardwareConcurrency || 8) <= 4);

    if (!canBlur || media('(prefers-reduced-transparency: reduce)') || media('(prefers-contrast: more)') || media('(forced-colors: active)')) {
      tier = 'none';
    } else if (saveData || lowEnd) {
      tier = 'lite';
    }
  }
  root.setAttribute('data-glass', tier);
})();
