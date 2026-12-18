// setl.nz/list-your-room: the two ways a landlord, host family or hostel can offer a room.
//   Quick: name, phone, email, city, type. SETL gets in touch and does the rest.
//   Full:  details, rules and up to 8 photos.
// Rows go to SETL's private room_listings table (Supabase). Visitors can only ADD rows and
// upload new photos; nobody can read them back from the website. The database then emails
// hello@setl.nz. Written in plain ES5 so it runs on older phones.
(function () {
  var panel = document.getElementById('list-form');
  if (!panel) return;

  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var PHONE = /^[0-9+() -]{6,30}$/;
  var MAX_PHOTOS = 8;
  var MAX_SIDE = 1600; // photos are shrunk on the phone before upload: quicker on mobile data
  var done = panel.querySelector('.lr-done');
  var tabs = panel.querySelectorAll('.lr-tab');

  // ---------------------------------------------------------------- tabs
  function showTab(name, focus) {
    for (var i = 0; i < tabs.length; i++) {
      var tab = tabs[i];
      var on = tab.getAttribute('data-tab') === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) tab.focus();
    }
  }
  for (var t = 0; t < tabs.length; t++) {
    tabs[t].addEventListener('click', function () {
      showTab(this.getAttribute('data-tab'));
    });
    tabs[t].addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      showTab(this.getAttribute('data-tab') === 'quick' ? 'full' : 'quick', true);
      event.preventDefault();
    });
  }
  // setl.nz/list-your-room/#full opens straight on the full form.
  function tabFromHash() {
    if (/full|photos/.test(location.hash)) showTab('full');
    else if (/quick/.test(location.hash)) showTab('quick');
  }
  tabFromHash();
  window.addEventListener('hashchange', tabFromHash);

  // ------------------------------------------------------------- helpers
  function value(form, name) {
    var field = form.elements[name];
    if (!field) return '';
    if (field.length !== undefined && !field.tagName) {
      for (var i = 0; i < field.length; i++) if (field[i].checked) return field[i].value;
      return '';
    }
    return (field.value || '').replace(/^\s+|\s+$/g, '');
  }
  function checkedValues(form, name) {
    var out = [];
    var list = form.querySelectorAll('input[name="' + name + '"]:checked');
    for (var i = 0; i < list.length; i++) out.push(list[i].value);
    return out;
  }
  function toInt(text) {
    var n = parseInt(text, 10);
    return isNaN(n) ? null : n;
  }
  function showError(form, text, field) {
    var msg = form.querySelector('.lr-msg');
    msg.textContent = text;
    msg.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }
  function clearError(form) {
    form.querySelector('.lr-msg').hidden = true;
    var bad = form.querySelectorAll('[aria-invalid]');
    for (var i = 0; i < bad.length; i++) bad[i].removeAttribute('aria-invalid');
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var h = '';
    for (var i = 0; i < 16; i++) h += (b[i] + 256).toString(16).slice(1);
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function headers(form, type) {
    return {
      apikey: form.getAttribute('data-key'),
      Authorization: 'Bearer ' + form.getAttribute('data-key'),
      'Content-Type': type,
    };
  }
  function saveRow(form, row) {
    var h = headers(form, 'application/json');
    h.Prefer = 'return=minimal';
    return fetch(form.getAttribute('data-endpoint') + '/rest/v1/room_listings', {
      method: 'POST',
      headers: h,
      body: JSON.stringify(row),
    }).then(function (res) {
      if (!res.ok) throw new Error('status ' + res.status);
    });
  }
  function finish(form, name) {
    var first = (name || '').split(' ')[0];
    done.querySelector('[data-done-title]').textContent = first
      ? 'Thanks, ' + first + '. We’ve got your room.'
      : 'Thanks, we’ve got your room.';
    panel.querySelector('.lr-tabs').hidden = true;
    form.parentNode.hidden = true;
    done.hidden = false;
    done.focus();
    if (done.scrollIntoView) done.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function failed(form, button, label) {
    button.disabled = false;
    button.textContent = label;
    showError(
      form,
      'Sorry, that didn’t send. Please check your connection and try again, or email hello@setl.nz.'
    );
  }
  done.querySelector('[data-again]').addEventListener('click', function () {
    location.reload();
  });

  // --------------------------------------------------------- quick form
  var quick = panel.querySelector('form[data-lr="quick"]');
  quick.addEventListener('input', function () { clearError(quick); });
  quick.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError(quick);
    var f = quick.elements;
    var name = value(quick, 'contact');
    var phone = value(quick, 'phone');
    var email = value(quick, 'email');
    if (!name) return showError(quick, 'Please add your name.', f.contact);
    if (!PHONE.test(phone)) return showError(quick, 'Please check your phone number.', f.phone);
    if (!EMAIL.test(email)) return showError(quick, 'Please check your email address.', f.email);
    if (value(quick, 'hp_leave_empty')) return finish(quick, name); // a bot filled the hidden field

    var button = quick.querySelector('.lr-submit');
    var label = button.textContent;
    button.disabled = true;
    button.textContent = 'Sending…';
    saveRow(quick, {
      kind: 'quick',
      contact_name: name,
      phone: phone,
      email: email,
      city: value(quick, 'city') || null,
      suburb: value(quick, 'suburb') || null,
      place_type: value(quick, 'place_type') || null,
      best_time: value(quick, 'best_time') || null,
    }).then(
      function () { finish(quick, name); },
      function () { failed(quick, button, label); }
    );
  });

  // ---------------------------------------------------------- full form
  var full = panel.querySelector('form[data-lr="full"]');
  var thumbs = full.querySelector('.lr-thumbs');
  var picker = full.querySelector('input[type=file]');
  var photoMsg = full.querySelector('.lr-photo-msg');
  var drop = full.querySelector('.lr-drop');
  var photos = []; // { blob, url }

  var PLACE = {
    room: 'A room', homestay: 'Homestay', flat: 'Flat', house: 'House',
    hostel: 'Hostel room', 'student-apartment': 'Student apartment'
  };
  var PLACE_LONG = {
    room: 'a room in a home', homestay: 'a homestay room with a family', flat: 'a whole flat',
    house: 'a whole house', hostel: 'a long-stay hostel room', 'student-apartment': 'a student apartment'
  };
  var CITY = {
    auckland: 'Auckland', hamilton: 'Hamilton', wellington: 'Wellington',
    'palmerston-north': 'Palmerston North', christchurch: 'Christchurch', dunedin: 'Dunedin', other: ''
  };
  var FEATURE = {
    wifi: 'Wi-Fi', 'near-bus': 'Near a bus', 'near-campus': 'Near campus', laundry: 'Laundry',
    parking: 'Parking', heating: 'Heating', 'study-desk': 'Study desk', vegetarian: 'Vegetarian kitchen',
    quiet: 'Quiet home', garden: 'Garden'
  };

  // Live preview of the listing card.
  var pvTitle = full.querySelector('[data-pv-title]');
  var pvRent = full.querySelector('[data-pv-rent]');
  var pvTags = full.querySelector('[data-pv-tags]');
  var pvPhoto = full.querySelector('[data-pv-photo]');
  function where() {
    var suburb = value(full, 'suburb');
    var city = CITY[value(full, 'city')] || '';
    return suburb ? suburb + (city ? ', ' + city : '') : city || 'your area';
  }
  function preview() {
    pvTitle.textContent = (PLACE[value(full, 'place_type')] || 'A place') + ' in ' + where();
    var rent = toInt(value(full, 'rent'));
    pvRent.textContent = rent != null ? '$' + rent : '$—';
    var tags = [];
    if (value(full, 'bills') === 'included') tags.push('Bills included');
    if (value(full, 'meals') === 'all') tags.push('All meals');
    else if (value(full, 'meals') === 'some' || value(full, 'meals') === 'breakfast') tags.push('Meals');
    if (value(full, 'furnished') === 'yes') tags.push('Furnished');
    if (value(full, 'bathroom') === 'private') tags.push('Own bathroom');
    if (value(full, 'suits') === 'women') tags.push('Women only');
    if (value(full, 'suits') === 'men') tags.push('Men only');
    var feats = checkedValues(full, 'features');
    for (var i = 0; i < feats.length; i++) tags.push(FEATURE[feats[i]]);
    while (pvTags.firstChild) pvTags.removeChild(pvTags.firstChild);
    for (var j = 0; j < Math.min(tags.length, 6); j++) {
      var li = document.createElement('li');
      li.textContent = tags[j];
      pvTags.appendChild(li);
    }
    if (photos.length) {
      pvPhoto.style.backgroundImage = 'url("' + photos[0].url + '")';
      pvPhoto.classList.add('has-photo');
    } else {
      pvPhoto.style.backgroundImage = '';
      pvPhoto.classList.remove('has-photo');
    }
  }
  full.addEventListener('input', function () { clearError(full); preview(); });
  full.addEventListener('change', preview);
  preview();

  function joinList(items) {
    return items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1] : items[0];
  }

  // "Write it for me": a plain first draft from what they've picked, for people who
  // don't like writing. They can change it.
  full.querySelector('[data-write]').addEventListener('click', function () {
    var parts = [];
    var place = PLACE_LONG[value(full, 'place_type')] || 'a room';
    var lead = place.charAt(0).toUpperCase() + place.slice(1) + ' in ' + where() + '.';
    if (value(full, 'furnished') === 'yes') lead = 'A furnished ' + place.replace(/^a /, '') + ' in ' + where() + '.';
    parts.push(lead);
    var rooms = toInt(value(full, 'rooms'));
    if (rooms && rooms > 1) parts.push(rooms + ' rooms or beds are free.');
    var bills = value(full, 'bills');
    if (bills === 'included') parts.push('Power, water and internet are included in the rent.');
    if (bills === 'some') parts.push('Some bills are included in the rent.');
    if (bills === 'extra') parts.push('Power, water and internet are paid on top of the rent.');
    var meals = value(full, 'meals');
    if (meals === 'all') parts.push('All meals are included.');
    if (meals === 'some') parts.push('Some meals are included.');
    if (meals === 'breakfast') parts.push('Breakfast is included.');
    var bath = value(full, 'bathroom');
    if (bath) parts.push(bath === 'private' ? 'The room has its own bathroom.' : 'The bathroom is shared.');
    var feats = checkedValues(full, 'features');
    var HAS = {
      wifi: 'Wi-Fi', laundry: 'a laundry', parking: 'parking', heating: 'heating',
      'study-desk': 'a study desk', vegetarian: 'a vegetarian kitchen', garden: 'a garden'
    };
    var NEAR = { 'near-bus': 'a bus or train', 'near-campus': 'a campus' };
    var has = [];
    var near = [];
    for (var i = 0; i < feats.length; i++) {
      if (HAS[feats[i]]) has.push(HAS[feats[i]]);
      if (NEAR[feats[i]]) near.push(NEAR[feats[i]]);
    }
    if (has.length) parts.push('It has ' + joinList(has) + '.');
    if (near.length) parts.push('It is close to ' + joinList(near) + '.');
    if (feats.indexOf('quiet') !== -1) parts.push('It is a quiet home.');
    var suits = value(full, 'suits');
    if (suits === 'women') parts.push('This place is for women only.');
    if (suits === 'men') parts.push('This place is for men only.');
    var stay = full.elements.min_stay;
    if (stay.value && stay.value !== 'any') parts.push('Shortest stay: ' + stay.options[stay.selectedIndex].text + '.');
    var from = value(full, 'available_from');
    if (from) {
      var d = new Date(from + 'T00:00:00');
      parts.push('Available from ' + d.toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' }) + '.');
    }
    parts.push('Quiet, respectful students welcome.');
    var box = full.elements.description;
    if (box.value.replace(/\s/g, '') && !window.confirm('Replace what you have written with a new draft?')) return;
    box.value = parts.join(' ');
    box.focus();
  });

  // Photos: each picked file is drawn onto a canvas, shrunk and saved as a JPEG right away,
  // so a photo the phone can't open is caught now, not at the end.
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
      img.src = url;
    });
  }
  function shrink(file) {
    return loadImage(file).then(function (loaded) {
      var img = loaded.img;
      var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(loaded.url);
      return new Promise(function (resolve, reject) {
        if (!canvas.toBlob) return reject(new Error('no toBlob'));
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('no blob'));
        }, 'image/jpeg', 0.82);
      });
    });
  }
  function renderThumbs() {
    while (thumbs.firstChild) thumbs.removeChild(thumbs.firstChild);
    photos.forEach(function (photo, index) {
      var li = document.createElement('li');
      li.style.backgroundImage = 'url("' + photo.url + '")';
      if (index === 0) {
        var cover = document.createElement('span');
        cover.className = 'lr-cover';
        cover.textContent = 'Cover';
        li.appendChild(cover);
      }
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'lr-remove';
      remove.setAttribute('aria-label', 'Remove photo ' + (index + 1));
      remove.textContent = '×';
      remove.addEventListener('click', function () {
        URL.revokeObjectURL(photo.url);
        photos.splice(index, 1);
        renderThumbs();
        preview();
      });
      li.appendChild(remove);
      thumbs.appendChild(li);
    });
    drop.classList.toggle('is-small', photos.length > 0);
    drop.hidden = photos.length >= MAX_PHOTOS;
  }
  function photoNote(text) {
    photoMsg.textContent = text;
    photoMsg.hidden = !text;
  }
  if (!window.Promise || !window.URL || !URL.createObjectURL || !window.fetch) {
    // Very old browser: the rest of the form still works without photos.
    full.querySelector('[data-photos]').hidden = true;
  }
  picker.addEventListener('change', function () {
    var files = Array.prototype.slice.call(picker.files || []);
    picker.value = '';
    if (!files.length) return;
    var room = MAX_PHOTOS - photos.length;
    var skipped = files.length > room ? files.length - room : 0;
    files = files.slice(0, room);
    var unreadable = 0;
    photoNote('Adding ' + files.length + ' photo' + (files.length === 1 ? '' : 's') + '…');
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return shrink(file).then(
          function (blob) {
            photos.push({ blob: blob, url: URL.createObjectURL(blob) });
            renderThumbs();
            preview();
          },
          function () { unreadable += 1; }
        );
      });
    });
    chain.then(function () {
      var notes = [];
      if (unreadable) notes.push(unreadable + (unreadable === 1 ? ' photo' : ' photos') + ' couldn’t be opened. Please try a JPG or PNG.');
      if (skipped) notes.push('Only ' + MAX_PHOTOS + ' photos fit, so ' + skipped + ' were left out.');
      photoNote(notes.join(' '));
    });
  });

  function uploadPhotos(form, button, uploadId) {
    var saved = [];
    var chain = Promise.resolve();
    photos.forEach(function (photo, index) {
      chain = chain.then(function () {
        button.textContent = 'Uploading photo ' + (index + 1) + ' of ' + photos.length + '…';
        var path = 'incoming/' + uploadId + '/' + (index + 1) + '.jpg';
        return fetch(form.getAttribute('data-endpoint') + '/storage/v1/object/room-photos/' + path, {
          method: 'POST',
          headers: headers(form, 'image/jpeg'),
          body: photo.blob,
        }).then(
          function (res) { if (res.ok) saved.push(path); },
          function () {} // one photo failing never stops the room being sent
        );
      });
    });
    return chain.then(function () { return saved; });
  }

  full.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError(full);
    var f = full.elements;
    var name = value(full, 'contact');
    var phone = value(full, 'phone');
    var email = value(full, 'email');
    if (!name) return showError(full, 'Please add your name.', f.contact);
    if (!phone && !email) return showError(full, 'Please add a phone number or an email, so we can reach you.', f.phone);
    if (phone && !PHONE.test(phone)) return showError(full, 'Please check your phone number.', f.phone);
    if (email && !EMAIL.test(email)) return showError(full, 'Please check your email address.', f.email);
    if (!value(full, 'suburb')) return showError(full, 'Please add the suburb.', f.suburb);
    var rent = toInt(value(full, 'rent'));
    if (rent != null && (rent < 0 || rent > 5000)) return showError(full, 'Please check the weekly rent.', f.rent);
    var rooms = toInt(value(full, 'rooms'));
    if (rooms != null && (rooms < 1 || rooms > 200)) return showError(full, 'Please check the number of rooms or beds.', f.rooms);
    if (!f.agree.checked) return showError(full, 'Please tick the box to confirm you can list this place.', f.agree);
    if (value(full, 'hp_leave_empty')) return finish(full, name); // a bot filled the hidden field

    var button = full.querySelector('.lr-submit');
    var label = button.textContent;
    button.disabled = true;
    button.textContent = 'Sending…';
    var uploadId = uuid();
    var furnished = value(full, 'furnished');

    uploadPhotos(full, button, uploadId)
      .then(function (saved) {
        button.textContent = 'Sending…';
        return saveRow(full, {
          kind: 'full',
          lister_type: value(full, 'lister_type') || null,
          contact_name: name,
          phone: phone || null,
          email: email || null,
          city: value(full, 'city'),
          suburb: value(full, 'suburb'),
          street: value(full, 'street') || null,
          place_type: value(full, 'place_type'),
          rooms_available: rooms,
          rent_per_week: rent,
          bills: value(full, 'bills') || null,
          meals: value(full, 'meals') || null,
          furnished: furnished ? furnished === 'yes' : null,
          bathroom: value(full, 'bathroom') || null,
          available_from: value(full, 'available_from') || null,
          min_stay: value(full, 'min_stay') || null,
          suits: value(full, 'suits') || null,
          features: checkedValues(full, 'features'),
          description: value(full, 'description') || null,
          upload_id: saved.length ? uploadId : null,
          photos: saved,
        });
      })
      .then(
        function () {
          done.querySelector('[data-done-text]').textContent =
            'One of the founders will contact you soon' +
            (photos.length ? ', and we already have your photos.' : '.');
          finish(full, name);
        },
        function () { failed(full, button, label); }
      );
  });
})();
