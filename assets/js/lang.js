// Picks the language of the website for a visitor, before the page paints. No cookies, no tracking,
// and nothing is sent anywhere: it only reads the language the browser is already set to, and
// remembers a choice made with the language button on this device.
//
// It only ever moves a visitor from an English page to its translated copy, so it cannot loop.
// Search engines and visitors with scripts off simply get the English page.
(function () {
  try {
    if (document.documentElement.lang !== 'en') return;
    var alternates = {};
    var links = document.querySelectorAll('link[rel="alternate"][hreflang]');
    for (var i = 0; i < links.length; i++) {
      var code = links[i].getAttribute('hreflang');
      if (code !== 'x-default') alternates[code] = new URL(links[i].href).pathname;
    }
    if (!Object.keys(alternates).length) return; // this page has no translation
    var OFFERED = { hi: 1, pa: 1, zh: 1, es: 1, pt: 1, vi: 1, ja: 1, ko: 1, th: 1, id: 1 };

    var choice = null;
    try { choice = window.localStorage.getItem('setl-lang'); } catch (e) {}
    var target = null;
    if (choice) {
      target = choice === 'en' ? null : choice;
    } else {
      // Walk the browser's languages in the visitor's own order: the first one we offer decides.
      var wanted = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
      for (var j = 0; j < wanted.length && !target; j++) {
        var tag = String(wanted[j] || '').toLowerCase();
        var base = tag.split('-')[0];
        if (base === 'en') break; // English comes first: stay
        // Punjabi written in Shahmukhi (Pakistan, pa-Arab) is not offered: only the Gurmukhi page exists.
        if (base === 'pa') { if (!/^pa-(pk|arab)/.test(tag)) target = 'pa'; }
        else if (base === 'in') target = 'id'; // older code for Indonesian
        // Traditional Chinese (Taiwan, Hong Kong, Macau) is not offered yet: stay in English.
        else if (base === 'zh') { if (!/^zh-(tw|hk|mo|hant)/.test(tag)) target = 'zh'; break; }
        else if (OFFERED[base] === 1) target = base;
      }
    }
    if (target && alternates[target] && alternates[target] !== location.pathname) {
      location.replace(alternates[target] + location.search + location.hash);
    }
  } catch (e) {}
})();
