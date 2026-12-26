/* The Room Visit form (/room-visit/). It saves to the listing_enquiries table, which already
   emails hello@setl.nz (reply-to the visitor), so no new table or backend is needed.
   listing_id is always "request-room-visit". Each listing is saved as its own row (up to 3): the link goes in listing_title (200 characters at
   most) and the city, suburb and date in arrival (60 at most). Both limits are the database's.
   On localhost nothing is sent, so the page can be tried out safely. */
(function () {
  var form = document.querySelector('form[data-rv]');
  if (!form) return;
  var done = form.parentNode.querySelector('.req-done');
  var msg = form.querySelector('.req-msg');
  var send = form.querySelector('.req-send');
  var fields = form.elements;
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var more = form.querySelectorAll('[data-rv-more]');
  var saved = 0; // rows already saved, so trying again after an error never sends one twice
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);

  function clean(value, max) {
    return String(value || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  // The words are in the page (so they are translated), not in this file.
  function fail(name, field) {
    msg.textContent = form.querySelector('[data-rv-text="' + name + '"]').textContent;
    msg.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }
  // A web link short enough to save. Tracking parts are dropped first, then everything after "?"
  // only if it is still too long and the page address itself is enough to find the listing.
  function tidyLink(value) {
    var url;
    try {
      url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
    } catch (e) {
      return null;
    }
    if (!/^https?:$/.test(url.protocol) || url.hostname.indexOf('.') < 0 || url.username) return null;
    url.hash = '';
    Array.from(url.searchParams.keys()).forEach(function (key) {
      if (/^(utm_|fbclid|gclid|mibextid|ref$|refsrc|rdid|share_url|__)/i.test(key)) url.searchParams.delete(key);
    });
    return url;
  }

  function rooms() {
    return form.querySelector('input[name="rv_rooms"]:checked').value;
  }
  function showLinks() {
    more.forEach(function (el) { el.hidden = rooms() !== '3'; });
  }
  form.querySelectorAll('input[name="rv_rooms"]').forEach(function (radio) {
    radio.addEventListener('change', showLinks);
  });
  // "Send 3 listings" on the pricing page opens the form with 3 rooms chosen.
  if (/[?&]rooms=3(&|$)/.test(window.location.search)) form.querySelector('input[name="rv_rooms"][value="3"]').checked = true;
  showLinks();
  // Coming from the pricing page (/room-visit/#request): go straight to the form, with no long smooth scroll.
  function goToForm() {
    if (window.location.hash === '#request') form.parentNode.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
  goToForm();
  window.addEventListener('load', goToForm);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (send.disabled) return;
    msg.hidden = true;
    Array.prototype.forEach.call(fields, function (f) { f.removeAttribute('aria-invalid'); });
    if (fields.hp_leave_empty.value) return; // a bot

    var pack = rooms() === '3';
    var inputs = pack ? [fields.rv_link, fields.rv_link2, fields.rv_link3] : [fields.rv_link];
    var titles = [];
    for (var i = 0; i < inputs.length; i += 1) {
      var typed = clean(inputs[i].value, 1000);
      if (!typed && i > 0) continue; // the second and third can come later by email
      var url = tidyLink(typed);
      if (!url) return fail('link', inputs[i]);
      if (/(^|\.)setl\.nz$/i.test(url.hostname)) {
        return fail('own', inputs[i]);
      }
      var title = 'Room visit' + (pack ? ' ' + (i + 1) + '/3' : '') + ' (' + document.documentElement.lang + ', ' + fields.rv_video.value + '): ' + url.href;
      if (title.length > 200) return fail('long', inputs[i]);
      titles.push(title);
    }
    var suburb = clean(fields.rv_suburb.value, 28);
    if (!suburb) return fail('suburb', fields.rv_suburb);
    var name = clean(fields.rv_name.value, 100);
    if (!name) return fail('name', fields.rv_name);
    var email = clean(fields.rv_email.value, 254);
    if (!EMAIL.test(email)) return fail('email', fields.rv_email);
    var date = clean(fields.rv_date.value, 10);
    var where = (fields.rv_city.value + ', ' + suburb + (date ? ', from ' + date : '')).slice(0, 60);

    function save(row) {
      if (LOCAL) {
        console.log('Preview only, not sent:', JSON.stringify(row));
        return Promise.resolve();
      }
      return fetch(form.getAttribute('data-endpoint') + '/rest/v1/listing_enquiries', {
        method: 'POST',
        headers: { apikey: form.getAttribute('data-key'), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(row),
      }).then(function (res) {
        if (!res.ok) throw new Error('status ' + res.status);
      });
    }
    function saveRest() {
      if (saved >= titles.length) return Promise.resolve();
      return save({ listing_id: 'request-room-visit', listing_title: titles[saved], name: name, email: email, arrival: where }).then(function () {
        saved += 1;
        return saveRest();
      });
    }
    send.disabled = true;
    saveRest()
      .then(function () {
        done.querySelector('[data-rv-email]').textContent = email;
        done.querySelector('.rv-preview').hidden = !LOCAL;
        form.hidden = true;
        done.hidden = false;
        done.focus();
      })
      .catch(function () {
        fail('failed');
      })
      .then(function () { send.disabled = false; });
  });
})();
