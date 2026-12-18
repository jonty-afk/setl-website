/* The short request form on the page for students in China (/zh/china/). It saves the request to the
   listing_enquiries table, which already emails hello@setl.nz (reply-to the visitor), so no
   new table or backend is needed. Each request is marked with listing_id "request-<page>".
   "Sent" only shows once the save really worked; otherwise the visitor gets our email address.
   All the words the visitor sees are in the page (so they are translated), not in this file. */
(function () {
  var form = document.querySelector('form[data-req]');
  if (!form) return;
  var box = form.parentNode;
  var done = box.querySelector('.req-done');
  var msg = form.querySelector('.req-msg');
  var send = form.querySelector('.req-send');
  var sendLabel = send.innerHTML;
  var fields = form.elements;
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var source = String(form.getAttribute('data-source') || 'site').toLowerCase().replace(/[^a-z0-9-]/g, '');

  function text(name) {
    var el = form.querySelector('[data-req-text="' + name + '"]');
    return el ? el.innerHTML : '';
  }
  function showError(html) {
    msg.innerHTML = html;
    msg.hidden = false;
  }
  function clean(value, max) {
    return String(value || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    msg.hidden = true;
    if (fields.hp_leave_empty.value) return; // a bot
    var name = clean(fields.req_name.value, 100);
    var email = clean(fields.req_email.value, 254);
    fields.req_name.setAttribute('aria-invalid', name ? 'false' : 'true');
    fields.req_email.setAttribute('aria-invalid', EMAIL.test(email) ? 'false' : 'true');
    if (!name || !EMAIL.test(email)) {
      showError(text('fields'));
      (name ? fields.req_email : fields.req_name).focus();
      return;
    }
    var needs = [];
    form.querySelectorAll('input[name="req_need"]:checked').forEach(function (box) {
      needs.push(box.value);
    });
    if (needs.length === 0) {
      showError(text('needs'));
      return;
    }
    var school = clean(fields.req_school.value, 60);
    var flight = clean(fields.req_flight.value, 60);
    // listing_title holds the details (at most 200 characters, checked by the database too).
    var details = ('Request (' + source + ') · School: ' + (school || '-') + ' · Needs: ' + needs.join(', ')).slice(0, 200);

    send.disabled = true;
    fetch(form.getAttribute('data-endpoint') + '/rest/v1/listing_enquiries', {
      method: 'POST',
      headers: {
        apikey: form.getAttribute('data-key'),
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        listing_id: ('request-' + source).slice(0, 80),
        listing_title: details,
        name: name,
        email: email,
        arrival: flight ? 'Lands ' + flight : null,
      }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('status ' + res.status);
        done.querySelector('[data-req-email]').textContent = email;
        form.hidden = true;
        done.hidden = false;
        done.focus();
        // After about 3 seconds, take them to the listings (the button stays in case this doesn't run).
        var next = done.querySelector('a[data-req-redirect]');
        if (next) setTimeout(function () { window.location.href = next.href; }, 3000);
      })
      .catch(function () {
        showError(text('failed'));
      })
      .then(function () {
        send.disabled = false;
        send.innerHTML = sendLabel;
      });
  });
})();
