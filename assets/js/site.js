/* Never show setl.nz inside another site's frame. */
if (window.top !== window.self) {
  try {
    window.top.location.replace(window.self.location.href);
  } catch (e) {
    document.documentElement.style.display = 'none';
  }
}

// Agent links. An education agent shares setl.nz/?ref=<their code>. We keep that code (only the
// code, nothing about the visitor) on this device for 30 days, so an early-access sign-up can be
// counted for that agent, and note one visit per browser session so we can see a link is used.
// A newer agent link replaces an older one. None of this can stop a page or a sign-up working.
(function () {
  var KEY = 'setl.ref';
  var KEEP_MS = 30 * 24 * 60 * 60 * 1000;
  var CODE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  var valid = function (code) {
    return typeof code === 'string' && code.length >= 2 && code.length <= 40 && CODE.test(code);
  };

  // The code of the agent who sent this visitor, or null. Used by the early-access form.
  window.setlAgentCode = function () {
    try {
      var saved = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      if (saved && valid(saved.code) && Date.now() - saved.at < KEEP_MS) return saved.code;
    } catch (e) {}
    return null;
  };

  var code = '';
  try {
    code = (new URLSearchParams(window.location.search).get('ref') || '').trim().toLowerCase();
  } catch (e) {}
  if (!valid(code)) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ code: code, at: Date.now() }));
  } catch (e) {}

  var api = document.body && document.body.getAttribute('data-api');
  var key = document.body && document.body.getAttribute('data-api-key');
  if (!api || !key || !window.fetch) return;
  try {
    if (window.sessionStorage.getItem(KEY) === code) return;
    window.sessionStorage.setItem(KEY, code);
  } catch (e) {}
  fetch(api + '/rest/v1/agent_visits', {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ agent_code: code, page: window.location.pathname.slice(0, 200) }),
    keepalive: true,
  }).catch(function () {});
})();

// SETL website: a few small behaviours. No tracking or cookies. Outside requests: the exchange-rate
// lookup, only after a visitor picks a currency themselves; and the forms, which send what the
// visitor typed (plus an agent's code if they came through an agent's link, see above).
(function () {
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (!header) return;

  // The bar is see-through over the blue hero, then turns solid once you scroll.
  function onScroll() {
    header.classList.toggle('is-solid', window.scrollY > 24);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Mobile menu.
  function setMenu(open) {
    header.classList.toggle('menu-open', open);
    if (toggle) toggle.setAttribute('aria-expanded', String(open));
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') setMenu(false);
    });
  }
})();

// Language button: remembers a choice made on this device (so English sticks for a visitor whose
// browser is set to another language), and closes the list when you click elsewhere or press Escape.
(function () {
  var switcher = document.querySelector('.lang-switch');
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[data-lang]');
    if (link) {
      try { window.localStorage.setItem('setl-lang', link.getAttribute('data-lang')); } catch (e) {}
    }
    if (switcher && switcher.open && !switcher.contains(event.target)) switcher.open = false;
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && switcher && switcher.open) {
      switcher.open = false;
      var summary = switcher.querySelector('summary');
      if (summary) summary.focus();
    }
  });
  // Opening the language list closes the phone menu, and the other way round.
  if (switcher) {
    switcher.addEventListener('toggle', function () {
      if (!switcher.open) return;
      var header = document.querySelector('.site-header');
      var toggle = document.querySelector('.nav-toggle');
      if (header) header.classList.remove('menu-open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    });
  }
})();

// Home page on tablets and phones: the hero is taller than it is wide there, so the
// curve (which stretches to fit its box) would turn into a steep spike through the
// text. Instead it keeps its natural shape and sits just above the front phone.
(function () {
  var hero = document.querySelector('.hero');
  var svg = hero && hero.querySelector('.hero-arc');
  var phone = hero && hero.querySelector('.hero-phones .phone--main');
  if (!svg || !phone) return;
  var stacked = window.matchMedia('(max-width: 1040px)');

  // Distance from the top of the hero, ignoring the phones' rise-in animation.
  function offsetWithin(el, ancestor) {
    var top = 0;
    while (el && el !== ancestor) {
      top += el.offsetTop;
      el = el.offsetParent;
    }
    return top;
  }

  function place() {
    if (!stacked.matches) {
      svg.style.top = svg.style.bottom = svg.style.height = '';
      return;
    }
    var height = Math.round(hero.clientWidth * 0.38); // the drawing's natural proportions
    var crestGap = 26; // the top of the curve sits this far above the front phone
    var top = offsetWithin(phone, hero) - crestGap + (height * 20) / 520;
    svg.style.top = Math.round(top) + 'px';
    svg.style.bottom = 'auto';
    svg.style.height = height + 'px';
  }

  place();
  window.addEventListener('resize', place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
})();

// Home page: a small plane flies along the dotted line, and the dots vanish behind it.
(function () {
  var svg = document.querySelector('.hero .hero-arc');
  var plane = document.querySelector('.hero-plane');
  var route = document.getElementById('hero-route');
  var trail = document.getElementById('hero-trail-path');
  if (!svg || !plane || !route || !trail) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var length = route.getTotalLength();
  var DURATION = 9000;
  var DELAY = 600;
  var TAIL = 10; // the dots vanish just behind the plane's tail, hidden under it
  trail.setAttribute('stroke-dasharray', length + ' ' + length);

  function ease(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // Turns a point on the line (in the drawing's own units) into page pixels, so the
  // plane stays the same size even though the drawing is stretched to fit the hero.
  function toPixels(point, matrix, host) {
    return {
      x: matrix.a * point.x + matrix.c * point.y + matrix.e - host.left,
      y: matrix.b * point.x + matrix.d * point.y + matrix.f - host.top,
    };
  }

  function frame(s, t) {
    var matrix = svg.getScreenCTM();
    if (!matrix) return;
    var host = svg.parentNode.getBoundingClientRect();
    var here = toPixels(route.getPointAtLength(s), matrix, host);
    var ahead = toPixels(route.getPointAtLength(Math.min(s + 2, length)), matrix, host);
    var angle = (Math.atan2(ahead.y - here.y, ahead.x - here.x) * 180) / Math.PI;
    plane.style.transform =
      'translate(' + here.x + 'px,' + here.y + 'px) translate(-50%,-50%) rotate(' + angle + 'deg)';
    plane.style.opacity = String(Math.min(1, t / 0.06, (1 - t) / 0.06) * 0.95);
    trail.setAttribute('stroke-dashoffset', String(-Math.max(0, s - TAIL)));
  }

  var start = null;
  function tick(now) {
    if (start === null) start = now + DELAY;
    var raw = (now - start) / DURATION;
    if (raw < 0) {
      requestAnimationFrame(tick);
      return;
    }
    if (raw >= 1) {
      plane.style.opacity = '0';
      // The plane has gone: bring the dotted line softly back.
      svg.classList.add('is-hidden');
      trail.setAttribute('stroke-dashoffset', '0');
      void svg.getBoundingClientRect();
      svg.classList.remove('is-hidden');
      return;
    }
    frame(ease(raw) * length, raw);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();

// Home page: the front phone runs a small loop that fills in the checklist.
(function () {
  var screen = document.querySelector('.hero .screen');
  if (!screen) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // keeps the still screenshot

  var STEPS = [1300, 2700, 4300, 5900, 7500, 9100]; // when each step lands (ms)
  var LOOP = 13400;
  var timers = [];
  var running = false;

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function clear() {
    for (var i = 1; i <= STEPS.length; i++) screen.classList.remove('s' + i);
  }
  function play() {
    stop();
    clear();
    STEPS.forEach(function (at, i) {
      timers.push(setTimeout(function () { screen.classList.add('s' + (i + 1)); }, at));
    });
    timers.push(setTimeout(play, LOOP));
  }

  screen.classList.add('is-live');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) {
        if (!running) { running = true; play(); }
      } else {
        running = false;
        stop();
      }
    }).observe(screen);
  } else {
    play();
  }
})();

// Early-access form: saves the sign-up to SETL's private list (Supabase).
// Visitors can only add themselves; nobody can read the list from the website.
(function () {
  var forms = document.querySelectorAll('form[data-ea]');
  if (!forms.length) return;
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  // Messages in the language of the page (one per translated copy; English otherwise).
  var MESSAGES = {
    en: {
      name: 'Please tell us your name.',
      email: 'Please check your email address.',
      joining: 'Joining\u2026',
      failed: 'Sorry, that didn&rsquo;t go through. Please try again, or email <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>.',
    },
    hi: {
      name: 'कृपया अपना नाम बताएँ।',
      email: 'कृपया अपना ईमेल पता जाँचें।',
      joining: 'जुड़ रहे हैं…',
      failed: 'माफ़ कीजिए, यह नहीं हो पाया। कृपया दोबारा कोशिश करें, या <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a> पर ईमेल करें।',
    },
    pa: {
      name: 'ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਨਾਮ ਦੱਸੋ।',
      email: 'ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਈਮੇਲ ਪਤਾ ਜਾਂਚੋ।',
      joining: 'ਸ਼ਾਮਲ ਹੋ ਰਹੇ ਹਾਂ…',
      failed: 'ਮਾਫ਼ ਕਰਨਾ, ਇਹ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ, ਜਾਂ <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a> ’ਤੇ ਈਮੇਲ ਕਰੋ।',
    },
    zh: {
      name: '请告诉我们你的姓名。',
      email: '请检查你的邮箱地址。',
      joining: '正在加入…',
      failed: '抱歉，没有成功。请再试一次，或发邮件到 <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>。',
    },
    es: {
      name: 'Por favor, dinos tu nombre.',
      email: 'Por favor, revisa tu correo electrónico.',
      joining: 'Uniéndote…',
      failed: 'Lo sentimos, no se pudo enviar. Inténtalo de nuevo o escribe a <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>.',
    },
    pt: {
      name: 'Por favor, diga seu nome.',
      email: 'Por favor, confira seu e-mail.',
      joining: 'Entrando…',
      failed: 'Desculpe, não deu certo. Tente de novo ou escreva para <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>.',
    },
    vi: {
      name: 'Vui lòng cho chúng tôi biết tên của bạn.',
      email: 'Vui lòng kiểm tra lại địa chỉ email của bạn.',
      joining: 'Đang tham gia…',
      failed: 'Xin lỗi, chưa gửi được. Vui lòng thử lại, hoặc gửi email đến <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>.',
    },
    ja: {
      name: 'お名前を入力してください。',
      email: 'メールアドレスをご確認ください。',
      joining: '登録中…',
      failed: '申し訳ありません、送信できませんでした。もう一度お試しいただくか、<a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a> までメールしてください。',
    },
    ko: {
      name: '이름을 알려 주세요.',
      email: '이메일 주소를 확인해 주세요.',
      joining: '등록 중…',
      failed: '죄송합니다, 전송되지 않았습니다. 다시 시도하시거나 <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>로 이메일을 보내 주세요.',
    },
    th: {
      name: 'กรุณาบอกชื่อของคุณ',
      email: 'กรุณาตรวจสอบที่อยู่อีเมลของคุณ',
      joining: 'กำลังเข้าร่วม…',
      failed: 'ขออภัย ส่งไม่สำเร็จ กรุณาลองอีกครั้ง หรืออีเมลถึง <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>',
    },
    id: {
      name: 'Tolong beri tahu kami namamu.',
      email: 'Tolong periksa alamat emailmu.',
      joining: 'Sedang bergabung…',
      failed: 'Maaf, belum berhasil terkirim. Coba lagi, atau kirim email ke <a href="mailto:hello@setl.nz?subject=SETL%20iPhone%20list">hello@setl.nz</a>.',
    },
  };
  var MSG = MESSAGES[document.documentElement.lang] || MESSAGES.en;

  var PA_MONTHS = ['ਜਨਵਰੀ', 'ਫ਼ਰਵਰੀ', 'ਮਾਰਚ', 'ਅਪ੍ਰੈਲ', 'ਮਈ', 'ਜੂਨ', 'ਜੁਲਾਈ', 'ਅਗਸਤ', 'ਸਤੰਬਰ', 'ਅਕਤੂਬਰ', 'ਨਵੰਬਰ', 'ਦਸੰਬਰ'];

  function monthOptions(select) {
    var date = new Date();
    date.setDate(1);
    for (var i = 0; i < 12; i++) {
      var label = date.toLocaleDateString('en-NZ', { month: 'long', year: 'numeric' });
      var option = document.createElement('option');
      option.value = label; // always English, so the list the team reads is consistent
      var pageLang = document.documentElement.lang;
      if (pageLang === 'pa') {
        // Some browsers have no Punjabi month names and would print "2027 M01".
        option.textContent = PA_MONTHS[date.getMonth()] + ' ' + date.getFullYear();
      } else {
        try {
          option.textContent = date.toLocaleDateString(pageLang === 'en' ? 'en-NZ' : pageLang + '-u-ca-gregory', { month: 'long', year: 'numeric' });
        } catch (e) {
          option.textContent = label;
        }
      }
      select.appendChild(option);
      date.setMonth(date.getMonth() + 1);
    }
  }

  Array.prototype.forEach.call(forms, function (form) {
    var wrap = form.parentNode;
    var done = wrap.querySelector('.ea-done');
    var msg = form.querySelector('.ea-msg');
    var button = form.querySelector('.ea-submit');
    var buttonLabel = button.textContent;
    var nameInput = form.elements.name;
    var emailInput = form.elements.email;
    monthOptions(form.elements.flying);

    function showError(html, field) {
      msg.innerHTML = html;
      msg.hidden = false;
      if (field) {
        field.setAttribute('aria-invalid', 'true');
        field.focus();
      }
    }
    function clearError() {
      msg.hidden = true;
      nameInput.removeAttribute('aria-invalid');
      emailInput.removeAttribute('aria-invalid');
    }
    function finish() {
      form.hidden = true;
      done.hidden = false;
      done.focus();
    }
    [nameInput, emailInput].forEach(function (input) {
      input.addEventListener('input', function () {
        input.removeAttribute('aria-invalid');
      });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearError();
      var name = nameInput.value.trim();
      var email = emailInput.value.trim();
      if (!name) return showError(MSG.name, nameInput);
      if (!EMAIL.test(email)) return showError(MSG.email, emailInput);
      if (form.elements.hp_leave_empty.value) return finish(); // a bot filled the hidden field

      button.disabled = true;
      button.textContent = MSG.joining;
      var signUp = {
        name: name,
        email: email,
        city: form.elements.city.value || null,
        flying: form.elements.flying.value || null,
      };
      // Only sent when the visitor came through an agent's link (see "Agent links" at the top).
      var agent = typeof window.setlAgentCode === 'function' ? window.setlAgentCode() : null;
      if (agent) signUp.agent_code = agent;
      fetch(form.dataset.endpoint + '/rest/v1/early_access', {
        method: 'POST',
        headers: {
          apikey: form.dataset.key,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(signUp),
      })
        .then(function (res) {
          // 409 means this email is already on the list: that's a success too.
          if (res.ok || res.status === 409) return finish();
          throw new Error('status ' + res.status);
        })
        .catch(function () {
          showError(MSG.failed);
        })
        .then(function () {
          button.disabled = false;
          button.textContent = buttonLabel;
        });
    });
  });
})();

/* Employer list: the form on /employers/ for businesses that want SETL Jobs. */
(function () {
  var forms = document.querySelectorAll('form[data-employer]');
  if (!forms.length) return;
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var PHONE = /^[0-9+() -]{6,30}$/;

  Array.prototype.forEach.call(forms, function (form) {
    var wrap = form.parentNode;
    var done = wrap.querySelector('.ea-done');
    var again = wrap.querySelector('.ea-again');
    var msg = form.querySelector('.ea-msg');
    var button = form.querySelector('.ea-submit');
    var fields = form.elements;
    var checked = [fields.business, fields.phone, fields.email];

    function showError(html, field) {
      msg.innerHTML = html;
      msg.hidden = false;
      if (field) {
        field.setAttribute('aria-invalid', 'true');
        field.focus();
      }
    }
    function clearError() {
      msg.hidden = true;
      checked.forEach(function (input) {
        input.removeAttribute('aria-invalid');
      });
    }
    function finish() {
      form.hidden = true;
      done.hidden = false;
      done.focus();
    }
    checked.forEach(function (input) {
      input.addEventListener('input', function () {
        input.removeAttribute('aria-invalid');
      });
    });
    // "Add another business": keep the contact details, clear the business.
    again.addEventListener('click', function () {
      fields.business.value = '';
      fields.roles.value = '';
      fields.type.value = '';
      done.hidden = true;
      form.hidden = false;
      fields.business.focus();
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearError();
      var business = fields.business.value.trim();
      var phone = fields.phone.value.trim();
      var email = fields.email.value.trim();
      if (business.length < 2) return showError('Please add the business name.', fields.business);
      if (!phone && !email) return showError('Please add a phone number or an email.', fields.phone);
      if (phone && !PHONE.test(phone)) return showError('Please check the phone number.', fields.phone);
      if (email && !EMAIL.test(email)) return showError('Please check the email address.', fields.email);
      if (fields.hp_leave_empty.value) return finish(); // a bot filled the hidden field

      button.disabled = true;
      button.textContent = 'Joining…';
      fetch(form.dataset.endpoint + '/rest/v1/job_interest', {
        method: 'POST',
        headers: {
          apikey: form.dataset.key,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          kind: 'employer',
          business: business,
          contact_name: fields.contact.value.trim() || null,
          phone: phone || null,
          email: email || null,
          city: fields.city.value || null,
          business_type: fields.type.value || null,
          roles: fields.roles.value.trim() || null,
        }),
      })
        .then(function (res) {
          if (res.ok || res.status === 409) return finish();
          throw new Error('status ' + res.status);
        })
        .catch(function () {
          showError(
            'Sorry, that didn&rsquo;t go through. Please try again, or email <a href="mailto:hello@setl.nz?subject=SETL%20Jobs%20for%20employers">hello@setl.nz</a>.',
          );
        })
        .then(function () {
          button.disabled = false;
          button.textContent = 'Join the employer list';
        });
    });
  });
})();

/* Partner enquiries: the form on /partners/ for hostels, motels and property managers. */
(function () {
  var form = document.querySelector('form[data-partner]');
  if (!form) return;
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var PHONE = /^[0-9+() -]{6,30}$/;
  var wrap = form.parentNode;
  var done = wrap.querySelector('.ea-done');
  var msg = form.querySelector('.ea-msg');
  var button = form.querySelector('.ea-submit');
  var fields = form.elements;
  var checked = [fields.place, fields.contact, fields.phone, fields.email];
  var LABEL = 'Send enquiry';

  function showError(html, field) {
    msg.innerHTML = html;
    msg.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }
  function clearError() {
    msg.hidden = true;
    checked.forEach(function (input) {
      input.removeAttribute('aria-invalid');
    });
  }
  function finish() {
    form.hidden = true;
    done.hidden = false;
    done.focus();
  }
  checked.forEach(function (input) {
    input.addEventListener('input', function () {
      input.removeAttribute('aria-invalid');
    });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError();
    var place = fields.place.value.trim();
    var contact = fields.contact.value.trim();
    var phone = fields.phone.value.trim();
    var email = fields.email.value.trim();
    if (place.length < 2) return showError('Please add the name of your place.', fields.place);
    if (!contact) return showError('Please add your name.', fields.contact);
    if (!email) return showError('Please add your email address.', fields.email);
    if (phone && !PHONE.test(phone)) return showError('Please check the phone number.', fields.phone);
    if (email && !EMAIL.test(email)) return showError('Please check the email address.', fields.email);
    if (fields.hp_leave_empty.value) return finish(); // a bot filled the hidden field

    button.disabled = true;
    button.textContent = 'Sending…';
    fetch(form.dataset.endpoint + '/rest/v1/partner_enquiries', {
      method: 'POST',
      headers: {
        apikey: form.dataset.key,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        place: place,
        place_type: fields.type.value || null,
        city: fields.city.value || null,
        rooms: fields.rooms.value.trim() || null,
        contact_name: contact,
        role: fields.role.value.trim() || null,
        phone: phone || null,
        email: email || null,
        message: fields.message.value.trim() || null,
      }),
    })
      .then(function (res) {
        if (res.ok) return finish();
        throw new Error('status ' + res.status);
      })
      .catch(function () {
        showError(
          'Sorry, that didn&rsquo;t go through. Please try again, or email <a href="mailto:hello@setl.nz?subject=Partnering%20with%20SETL">hello@setl.nz</a>.',
        );
      })
      .then(function () {
        button.disabled = false;
        button.textContent = LABEL;
      });
  });
})();

// Schedule a call (Video call page). Pressing a founder's button opens one small
// form under the two buttons. "Send on WhatsApp" does two things: it saves the
// request to SETL's database (which emails the team), and it opens WhatsApp with
// the details already typed, so the visitor only has to press send there.
(function () {
  var sched = document.querySelector('[data-call-sched]');
  if (!sched) return;
  var picks = sched.querySelectorAll('[data-call-pick]');
  var form = sched.querySelector('.call-form');
  var title = sched.querySelector('[data-call-title]');
  var nameInput = sched.querySelector('[data-name-input]');
  var waInput = sched.querySelector('[data-wa-input]');
  var day = sched.querySelector('[data-day]');
  var parents = sched.querySelector('[data-parents]');
  var trap = sched.querySelector('[data-hp]');
  var error = sched.querySelector('[data-call-error]');
  var done = sched.querySelector('[data-call-done]');
  var send = sched.querySelector('[data-send]');
  if (!form || !send || !picks.length) return;
  var PHONE = /^[0-9+() -]{6,30}$/;
  var current = null;

  var zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch (e) {}
  if (!/^[A-Za-z0-9_+\/-]{1,60}$/.test(zone)) zone = '';

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }
  var now = new Date();
  if (day) day.min = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());

  function niceDay(value) {
    var parts = value.split('-');
    if (parts.length !== 3) return '';
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    try {
      return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    } catch (e) {
      return value;
    }
  }
  function timeChosen() {
    var chip = form.querySelector('.call-chip.is-on');
    return chip ? chip.getAttribute('data-value') : 'any time';
  }

  // Keeps the WhatsApp link in step with what has been chosen and typed.
  function update() {
    if (!current) return;
    var who = current.getAttribute('data-name');
    var text = 'Hi ' + who + ', I would like a video call about SETL.';
    var name = nameInput.value.trim();
    if (name) text += ' My name is ' + name + '.';
    text += ' Day: ' + (day.value ? niceDay(day.value) : 'any day') + '.';
    text += ' Time: ' + timeChosen() + (zone ? ' (' + zone + ' time)' : ' (my local time)') + '.';
    if (parents.checked) text += ' My parents will join the call.';
    send.href = 'https://wa.me/' + current.getAttribute('data-number') + '?text=' + encodeURIComponent(text);
    send.textContent = 'Send to ' + who + ' on WhatsApp';
  }

  function clearError() {
    error.hidden = true;
    nameInput.removeAttribute('aria-invalid');
    waInput.removeAttribute('aria-invalid');
  }
  function showError(message, input) {
    error.textContent = message;
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }

  picks.forEach(function (pick) {
    pick.addEventListener('click', function () {
      var closing = current === pick && !form.hidden;
      current = closing ? null : pick;
      form.hidden = closing;
      picks.forEach(function (other) {
        var on = other === current;
        other.classList.toggle('is-on', on);
        other.setAttribute('aria-expanded', String(on));
      });
      if (closing) return;
      title.textContent = 'Video call with ' + pick.getAttribute('data-name');
      done.hidden = true;
      clearError();
      update();
    });
  });

  form.addEventListener('click', function (event) {
    var chip = event.target.closest('.call-chip');
    if (!chip) return;
    form.querySelectorAll('.call-chip').forEach(function (other) {
      var on = other === chip;
      other.classList.toggle('is-on', on);
      other.setAttribute('aria-pressed', String(on));
    });
    update();
  });
  form.addEventListener('input', function () {
    clearError();
    update();
  });
  form.addEventListener('change', update);

  send.addEventListener('click', function (event) {
    clearError();
    var name = nameInput.value.trim();
    var whatsapp = waInput.value.trim();
    if (!current) return event.preventDefault();
    if (!name) {
      event.preventDefault();
      return showError('Please tell us your name.', nameInput);
    }
    if (!PHONE.test(whatsapp)) {
      event.preventDefault();
      return showError('Please check your WhatsApp number. Include the country code, like +91.', waInput);
    }
    update();
    done.hidden = false;
    if (trap && trap.value) return; // a bot filled the hidden field: save nothing

    // Save the request; the database then emails the team. This must never block
    // WhatsApp opening, so nothing waits on it and a failure is silent here: the
    // WhatsApp message still reaches us.
    try {
      fetch(sched.getAttribute('data-endpoint') + '/rest/v1/call_requests', {
        method: 'POST',
        keepalive: true,
        headers: {
          apikey: sched.getAttribute('data-key'),
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          name: name,
          whatsapp: whatsapp,
          with_whom: current.getAttribute('data-id'),
          day: day.value || null,
          time_of_day: timeChosen(),
          time_zone: zone || null,
          parents: parents.checked,
        }),
      }).catch(function () {});
    } catch (e) {}
  });
})();

// Currency switch. Prices are written in NZ dollars (what SETL charges). A visitor can see
// them as "about" figures in their own currency. Rates are baked in at build time and, if the
// visitor picks a currency, refreshed from the free daily rate service (nothing personal sent).
(function () {
  var selects = document.querySelectorAll('[data-currency]');
  var holder = document.body;
  if (!selects.length || !holder.dataset.currencyData) return;
  var data;
  try { data = JSON.parse(holder.dataset.currencyData); } catch (e) { return; }
  var rates = data.rates;
  var ratesDate = data.date;
  var info = {};
  data.list.forEach(function (c) { info[c.c] = c; });

  function store(key, value) {
    try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (e) {}
  }
  function load(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function nice(v) {
    if (v >= 100) {
      var m = Math.pow(10, Math.floor(Math.log10(v)) - 2);
      return Math.round(v / m) * m;
    }
    if (v >= 10) return Math.round(v);
    return Math.round(v * 10) / 10;
  }
  var ZH = document.documentElement.lang === 'zh';
  // The currency's name in Chinese, or its code where the browser cannot say it.
  function currencyNameZh(code) {
    try { return new Intl.DisplayNames(['zh-CN'], { type: 'currency' }).of(code); } catch (e) { return code; }
  }
  function plain(n) { return '$' + n.toLocaleString('en-NZ'); }
  function fmt(n, code) {
    var c = info[code];
    if (code === 'NZD' || !c || !rates[code]) return plain(n);
    return c.s + nice(n * rates[code]).toLocaleString('en-US');
  }

  function render(code) {
    document.querySelectorAll('[data-nzd]').forEach(function (el) {
      var from = Number(el.dataset.nzd);
      var to = el.dataset.nzdTo ? Number(el.dataset.nzdTo) : null;
      var text = fmt(from, code);
      if (to !== null) {
        var end = fmt(to, code);
        if (code !== 'NZD' && info[code]) end = end.replace(info[code].s, '');
        text += '\u2013' + end;
      }
      if (code !== 'NZD' && el.hasAttribute('data-both')) {
        el.classList.add('nzd-both');
        el.textContent = text;
        var small = document.createElement('small');
        small.textContent = (ZH ? '约合，实际支付 NZ' : 'about, you pay NZ') + plain(from);
        el.appendChild(small);
      } else {
        el.classList.remove('nzd-both');
        el.textContent = code === 'NZD' ? text : '\u2248 ' + text;
      }
    });
    selects.forEach(function (s) { s.value = code; });
    document.documentElement.setAttribute('data-currency-now', code);
    var note = document.querySelector('[data-currency-note]');
    if (note) {
      if (code === 'NZD' || !info[code]) {
        note.hidden = true;
      } else {
        note.hidden = false;
        note.textContent = '';
        var rate = (rates[code] < 10 ? rates[code].toFixed(2) : Math.round(rates[code] * 100) / 100).toLocaleString('en-US');
        note.append(
          ZH
            ? '以' + currencyNameZh(code) + '显示的金额仅为估算，按 1 NZ$ = ' + rate + ' ' + code + ' 计算（汇率日期 ' + ratesDate + '）。你以新西兰元付款，折合本币的最终金额可能略有差异。汇率来自 '
            : 'Shown in ' + info[code].n + ' as an estimate, using 1 NZ$ = ' + rate +
              ' ' + code + ' (rate of ' + ratesDate + '). You pay in NZ dollars, so the final amount in your own money can differ a little. Rates by '
        );
        var a = document.createElement('a');
        a.href = 'https://www.exchangerate-api.com';
        a.rel = 'noopener';
        a.textContent = 'Exchange Rate API';
        note.append(a, ZH ? '。' : '.');
      }
    }
  }

  // Refresh the rates from the live service, at most twice a day, and only after the visitor chose.
  function refresh(code) {
    var cached = null;
    try { cached = JSON.parse(load('setl.rates') || 'null'); } catch (e) {}
    var fresh = cached && cached.at && Date.now() - cached.at < 12 * 3600 * 1000;
    if (fresh) {
      rates = Object.assign({}, rates, cached.rates);
      ratesDate = cached.date;
      render(code);
      return;
    }
    fetch(data.url, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (live) {
        if (!live || live.result !== 'success' || !live.rates) return;
        var next = {};
        Object.keys(rates).forEach(function (k) { if (live.rates[k]) next[k] = live.rates[k]; });
        rates = Object.assign({}, rates, next);
        ratesDate = new Date(live.time_last_update_utc).toISOString().slice(0, 10);
        store('setl.rates', JSON.stringify({ at: Date.now(), date: ratesDate, rates: next }));
        render(load('setl.currency') || code);
      })
      .catch(function () {});
  }

  function choose(code, picked) {
    if (code !== 'NZD' && !info[code]) code = 'NZD';
    store('setl.currency', code);
    if (picked) store('setl.currency.picked', '1');
    render(code);
    if (code !== 'NZD' && load('setl.currency.picked')) refresh(code);
  }

  selects.forEach(function (s) {
    s.addEventListener('change', function () { choose(s.value, true); });
  });

  // Always starts in NZ dollars, what SETL really charges, unless the visitor chose another currency before.
  var saved = load('setl.currency') || 'NZD';
  render(saved);
  if (saved !== 'NZD' && load('setl.currency.picked')) refresh(saved);
})();

/* Listing enquiries: the "Ask about this place" pop-up on each listing. It saves the
   visitor's name and email to the listing_enquiries table, which emails the team.
   "Sent" only shows once the save really worked; otherwise they get our email address. */
(function () {
  var dialog = document.querySelector('dialog[data-ask]');
  if (!dialog) return;
  var form = dialog.querySelector('form[data-ask-form]');
  var done = dialog.querySelector('.lst-ask-done');
  var msg = form.querySelector('.lst-ask-msg');
  var send = form.querySelector('.lst-ask-send');
  var fields = form.elements;
  var checked = [fields.ask_name, fields.ask_email];
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var mailto = form.getAttribute('data-mailto');
  var TEXT = document.documentElement.lang === 'zh'
    ? { name: '请填写你的名字。', email: '请检查你的邮箱地址。', sending: '发送中…', send: '发送',
        failed: '抱歉，没有发送成功。请直接发邮件到', after: '。' }
    : { name: 'Please add your name.', email: 'Please check your email address.', sending: 'Sending…', send: 'Send',
        failed: 'Sorry, that didn&rsquo;t go through. Please email us at', after: ' instead.' };

  function open() {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    (done.hidden ? fields.ask_name : done).focus();
  }
  function close() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }
  document.querySelectorAll('[data-ask-open]').forEach(function (button) {
    button.addEventListener('click', open);
  });
  dialog.querySelectorAll('[data-ask-close]').forEach(function (button) {
    button.addEventListener('click', close);
  });
  // A click on the dark area around the box closes it.
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) close();
  });

  function showError(html, field) {
    msg.innerHTML = html;
    msg.hidden = false;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }
  function clearError() {
    msg.hidden = true;
    checked.forEach(function (input) {
      input.removeAttribute('aria-invalid');
    });
  }
  function finish(email) {
    done.querySelector('[data-ask-email]').textContent = email;
    form.hidden = true;
    done.hidden = false;
    done.focus();
  }
  checked.forEach(function (input) {
    input.addEventListener('input', function () {
      input.removeAttribute('aria-invalid');
    });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearError();
    var name = fields.ask_name.value.trim();
    var email = fields.ask_email.value.trim();
    var arrival = fields.ask_arrival.value.trim();
    if (!name) return showError(TEXT.name, fields.ask_name);
    if (!EMAIL.test(email)) return showError(TEXT.email, fields.ask_email);
    if (fields.hp_leave_empty.value) return finish(email); // a bot filled the hidden field

    send.disabled = true;
    send.textContent = TEXT.sending;
    fetch(form.dataset.endpoint + '/rest/v1/listing_enquiries', {
      method: 'POST',
      headers: {
        apikey: form.dataset.key,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        listing_id: form.dataset.listingId,
        listing_title: form.dataset.listingTitle,
        name: name,
        email: email,
        arrival: arrival || null,
      }),
    })
      .then(function (res) {
        if (res.ok) return finish(email);
        throw new Error('status ' + res.status);
      })
      .catch(function () {
        showError(TEXT.failed + ' <a href="' + mailto + '">hello@setl.nz</a>' + TEXT.after);
      })
      .then(function () {
        send.disabled = false;
        send.textContent = TEXT.send;
      });
  });
})();

// Listing cards: arrows for mouse users, and a "2 / 5" counter. Touch and trackpads just swipe.
(function () {
  document.querySelectorAll('.lst-media').forEach(function (media) {
    var track = media.querySelector('.lst-swipe');
    if (!track) return;
    var total = track.children.length;
    var count = media.querySelector('[data-count]');
    var arrows = media.querySelectorAll('.lst-arrow');
    function index() {
      return Math.round(track.scrollLeft / (track.clientWidth || 1));
    }
    track.addEventListener('scroll', function () {
      var i = index();
      if (count) count.textContent = i + 1 + ' / ' + total;
      arrows[0].hidden = i <= 0;
      arrows[1].hidden = i >= total - 1;
    }, { passive: true });
    arrows.forEach(function (arrow) {
      arrow.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        track.scrollTo({ left: (index() + Number(arrow.dataset.step)) * track.clientWidth, behavior: 'smooth' });
      });
    });
  });
})();

// Listing photos: a full-screen viewer instead of opening the photo in a new tab.
// The photo grows out of the tile you tapped, the next one swings in from the side, the
// photo's own colours glow behind it, and it shrinks back into its tile when you close.
// Swipe or drag sideways to move, drag down to close, arrow keys and Esc on a keyboard.
(function () {
  var gallery = document.querySelector('.lst-gallery[data-photos]');
  if (!gallery || !Element.prototype.animate) return;
  var photos;
  try {
    photos = JSON.parse(gallery.getAttribute('data-photos'));
  } catch (e) {
    return;
  }
  if (!photos || !photos.length) return;

  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EASE = 'cubic-bezier(0.2, 0.85, 0.2, 1)';
  var EASE_OUT = 'cubic-bezier(0.4, 0, 0.2, 1)';

  function el(tag, cls, attrs) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    for (var k in attrs || {}) node.setAttribute(k, attrs[k]);
    return node;
  }
  function icon(path) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', path);
    svg.appendChild(p);
    return svg;
  }

  // The viewer, built once.
  var ZH = document.documentElement.lang === 'zh';
  var title = gallery.getAttribute('data-title') || (ZH ? '这处房源' : 'this place');
  var box = el('div', 'pv', { role: 'dialog', 'aria-modal': 'true', 'aria-label': ZH ? title + '的照片' : 'Photos of ' + title });
  box.hidden = true;
  var shade = el('div', 'pv-shade');
  var ambient = el('div', 'pv-ambient');
  var stage = el('div', 'pv-stage');
  var closeBtn = el('button', 'pv-btn pv-close', { type: 'button', 'aria-label': ZH ? '关闭照片' : 'Close photos' });
  closeBtn.appendChild(icon('M6 6l12 12M18 6 6 18'));
  var prevBtn = el('button', 'pv-btn pv-nav pv-prev', { type: 'button', 'aria-label': ZH ? '上一张' : 'Previous photo' });
  prevBtn.appendChild(icon('m15 18-6-6 6-6'));
  var nextBtn = el('button', 'pv-btn pv-nav pv-next', { type: 'button', 'aria-label': ZH ? '下一张' : 'Next photo' });
  nextBtn.appendChild(icon('m9 18 6-6-6-6'));
  var count = el('span', 'pv-count', { 'aria-live': 'polite' });
  var cap = el('p', 'pv-cap');
  var thumbs = el('div', 'pv-thumbs');
  photos.forEach(function (ph, i) {
    var t = el('button', 'pv-thumb', { type: 'button', 'aria-label': (ZH ? '照片 ' : 'Photo ') + (i + 1) });
    var im = el('img', '', { src: ph.src, alt: '', loading: 'lazy', draggable: 'false' });
    t.appendChild(im);
    t.addEventListener('click', function () {
      go(i, i > index ? 1 : -1);
    });
    thumbs.appendChild(t);
  });
  var ui = [closeBtn, prevBtn, nextBtn, count, cap, thumbs];
  [shade, ambient, stage].concat(ui).forEach(function (n) {
    box.appendChild(n);
  });
  if (photos.length < 2) {
    prevBtn.hidden = nextBtn.hidden = thumbs.hidden = true;
  }
  document.body.appendChild(box);

  var index = 0;
  var current = null; // the <img> on screen
  var sizes = {}; // natural sizes we know, by src
  var running = [];
  var opener = null;
  var pushed = false;
  var isOpen = false;

  function track(anim) {
    running.push(anim);
    anim.finished.then(
      function () {
        running = running.filter(function (a) {
          return a !== anim;
        });
      },
      function () {}
    );
    return anim;
  }
  function settle() {
    running.slice().forEach(function (a) {
      try {
        a.finish();
      } catch (e) {}
    });
    running = [];
  }

  function load(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = im.onerror = function () {
        if (im.naturalWidth) sizes[src] = [im.naturalWidth, im.naturalHeight];
        resolve();
      };
      im.src = src;
      if (im.complete && im.naturalWidth) {
        sizes[src] = [im.naturalWidth, im.naturalHeight];
        resolve();
      }
    });
  }
  function preload(i) {
    if (photos[i]) load(photos[i].src);
  }

  // Where a photo sits when it is shown whole: as big as fits, under the counter and above the strip.
  function fit(src) {
    var nat = sizes[src] || [4, 3];
    var phone = window.innerWidth < 700;
    var top = phone ? 64 : 76;
    var bottom = photos.length > 1 ? (phone ? 128 : 150) : (phone ? 72 : 90);
    var side = phone ? 10 : 96;
    var w = window.innerWidth - side * 2;
    var h = window.innerHeight - top - bottom;
    var s = Math.min(w / nat[0], h / nat[1]);
    var fw = Math.round(nat[0] * s);
    var fh = Math.round(nat[1] * s);
    return { x: Math.round((window.innerWidth - fw) / 2), y: Math.round(top + (h - fh) / 2), w: fw, h: fh };
  }
  function place(img, r) {
    img.style.left = r.x + 'px';
    img.style.top = r.y + 'px';
    img.style.width = r.w + 'px';
    img.style.height = r.h + 'px';
  }
  function makeImg(i) {
    var img = el('img', 'pv-img', { src: photos[i].src, alt: photos[i].alt || '', draggable: 'false' });
    place(img, fit(photos[i].src));
    return img;
  }

  // The keyframe that makes the whole photo look exactly like a cropped tile on the page.
  function asTile(r, tile, radius) {
    var s = Math.max(tile.width / r.w, tile.height / r.h);
    var dx = tile.left + tile.width / 2 - (r.x + r.w / 2);
    var dy = tile.top + tile.height / 2 - (r.y + r.h / 2);
    var iy = Math.max(0, (r.h - tile.height / s) / 2);
    var ix = Math.max(0, (r.w - tile.width / s) / 2);
    return {
      transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')',
      clipPath: 'inset(' + iy + 'px ' + ix + 'px round ' + radius / s + 'px)',
    };
  }
  var WHOLE = { transform: 'none', clipPath: 'inset(0px 0px round 14px)' };

  function visibleTile(i) {
    var list = document.querySelectorAll('.lst-gallery [data-i="' + i + '"], .lst-allphotos [data-i="' + i + '"]');
    for (var k = 0; k < list.length; k++) {
      var a = list[k];
      if (a.querySelector('.lst-more-photos')) continue;
      var r = a.getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < window.innerHeight) return a;
    }
    return null;
  }

  function setAmbient(i, animate) {
    var glow = el('img', '', { src: photos[i].src, alt: '' });
    ambient.appendChild(glow);
    var old = Array.prototype.slice.call(ambient.children, 0, -1);
    if (animate && !still) {
      glow.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease' });
      old.forEach(function (o) {
        o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease', fill: 'forwards' }).finished.then(
          function () {
            o.remove();
          },
          function () {}
        );
      });
    } else {
      old.forEach(function (o) {
        o.remove();
      });
    }
  }

  function setUi(i) {
    count.textContent = i + 1 + ' / ' + photos.length;
    cap.textContent = photos[i].alt || '';
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === photos.length - 1;
    Array.prototype.forEach.call(thumbs.children, function (t, k) {
      t.classList.toggle('is-on', k === i);
      if (k === i) t.setAttribute('aria-current', 'true');
      else t.removeAttribute('aria-current');
    });
    var on = thumbs.children[i];
    if (on) {
      var left = on.offsetLeft - (thumbs.clientWidth - on.offsetWidth) / 2;
      thumbs.scrollTo({ left: left, behavior: still ? 'auto' : 'smooth' });
    }
    preload(i + 1);
    preload(i - 1);
  }

  function open(i, from) {
    if (isOpen) return;
    isOpen = true;
    index = i;
    opener = from || null;
    box.hidden = false;
    document.documentElement.classList.add('pv-lock');
    if (!pushed && window.history && history.pushState) {
      history.pushState({ setlPhotos: true }, '');
      pushed = true;
    }
    var thumbImg = from && from.querySelector('img');
    if (thumbImg && thumbImg.naturalWidth) sizes[photos[i].src] = [thumbImg.naturalWidth, thumbImg.naturalHeight];
    load(photos[i].src).then(function () {
      if (!isOpen) return;
      current = makeImg(i);
      stage.appendChild(current);
      setAmbient(i, false);
      setUi(i);
      var r = fit(photos[i].src);
      var tileRect = from && !from.querySelector('.lst-more-photos') ? from.getBoundingClientRect() : null;
      if (!still) {
        track(shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease' }));
        track(ambient.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: 'ease' }));
        if (tileRect) {
          from.classList.add('pv-hide');
          var a = track(current.animate([asTile(r, tileRect, 18), WHOLE], { duration: 620, easing: EASE }));
          a.finished.then(
            function () {
              from.classList.remove('pv-hide');
            },
            function () {}
          );
        } else {
          track(
            current.animate(
              [
                { transform: 'scale(0.9)', opacity: 0 },
                { transform: 'none', opacity: 1 },
              ],
              { duration: 500, easing: EASE }
            )
          );
        }
        ui.forEach(function (n, k) {
          track(
            n.animate(
              [
                { opacity: 0, transform: n === prevBtn || n === nextBtn ? 'translateY(-50%) scale(0.8)' : 'translateY(10px)' },
                { opacity: 1, transform: n === prevBtn || n === nextBtn ? 'translateY(-50%)' : 'none' },
              ],
              { duration: 420, delay: 180 + k * 40, easing: EASE, fill: 'backwards' }
            )
          );
        });
      }
      closeBtn.focus({ preventScroll: true });
    });
  }

  function close(fromHistory) {
    if (!isOpen) return;
    isOpen = false;
    settle();
    if (pushed && !fromHistory) {
      pushed = false;
      history.back();
    } else if (fromHistory) {
      pushed = false;
    }
    var img = current;
    var done = function () {
      box.hidden = true;
      stage.textContent = '';
      ambient.textContent = '';
      box.style.removeProperty('--pv-fade');
      document.documentElement.classList.remove('pv-lock');
      document.querySelectorAll('.pv-hide').forEach(function (n) {
        n.classList.remove('pv-hide');
      });
      current = null;
      var back = visibleTile(index) || opener;
      if (back) back.focus({ preventScroll: true });
    };
    if (still || !img) return done();
    var r = fit(photos[index].src);
    var tile = visibleTile(index);
    var startT = img.style.transform || 'none';
    img.style.transform = '';
    var startFade = getComputedStyle(shade).opacity;
    shade.animate([{ opacity: startFade }, { opacity: 0 }], { duration: 420, easing: EASE_OUT, fill: 'forwards' });
    ambient.animate([{ opacity: getComputedStyle(ambient).opacity }, { opacity: 0 }], { duration: 380, easing: EASE_OUT, fill: 'forwards' });
    ui.forEach(function (n) {
      n.animate([{ opacity: getComputedStyle(n).opacity }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
    });
    var anim;
    if (tile) {
      tile.classList.add('pv-hide');
      anim = img.animate([{ transform: startT, clipPath: WHOLE.clipPath }, asTile(r, tile.getBoundingClientRect(), 18)], {
        duration: 520,
        easing: EASE,
        fill: 'forwards',
      });
    } else {
      anim = img.animate(
        [
          { transform: startT, opacity: 1 },
          { transform: 'scale(0.88)', opacity: 0 },
        ],
        { duration: 320, easing: EASE_OUT, fill: 'forwards' }
      );
    }
    anim.finished.then(done, done);
  }

  // Next or previous: the old photo swings away into the depth, the new one swings in.
  function go(i, dir, startT) {
    if (!isOpen || !current || i < 0 || i >= photos.length || i === index) {
      if (current && startT) spring(startT);
      return;
    }
    settle();
    dir = dir || (i > index ? 1 : -1);
    var old = current;
    index = i;
    setUi(i);
    setAmbient(i, true);
    load(photos[i].src).then(function () {
      if (!isOpen) return;
      var img = makeImg(i);
      stage.appendChild(img);
      current = img;
      if (still) {
        old.remove();
        return;
      }
      var from = startT || old.style.transform || 'none';
      old.style.transform = '';
      track(
        old.animate(
          [
            { transform: from, opacity: 1, filter: 'blur(0px)' },
            { transform: 'translateX(' + -dir * 42 + '%) rotateY(' + dir * 34 + 'deg) scale(0.82)', opacity: 0, filter: 'blur(6px)' },
          ],
          { duration: 560, easing: EASE, fill: 'forwards' }
        )
      ).finished.then(
        function () {
          old.remove();
        },
        function () {
          old.remove();
        }
      );
      track(
        img.animate(
          [
            { transform: 'translateX(' + dir * 42 + '%) rotateY(' + -dir * 34 + 'deg) scale(0.82)', opacity: 0, filter: 'blur(6px)' },
            { transform: 'none', opacity: 1, filter: 'blur(0px)' },
          ],
          { duration: 620, easing: EASE }
        )
      );
    });
  }

  function spring(fromT) {
    if (!current) return;
    current.style.transform = '';
    box.style.removeProperty('--pv-fade');
    if (still) return;
    track(current.animate([{ transform: fromT }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' }));
  }

  // Dragging: sideways to move between photos, down to close.
  var drag = null;
  stage.addEventListener('pointerdown', function (e) {
    if (!current || e.button > 0) return;
    settle();
    drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null, moved: false, id: e.pointerId };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id || !current) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : dy > 0 ? 'y' : 'none';
      drag.moved = true;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch (err) {}
    }
    if (drag.axis === 'x') {
      var edge = (dx > 0 && index === 0) || (dx < 0 && index === photos.length - 1);
      var x = edge ? dx * 0.3 : dx;
      var turn = (-x / window.innerWidth) * 22;
      current.style.transform = 'translateX(' + x + 'px) rotateY(' + turn + 'deg)';
    } else if (drag.axis === 'y') {
      var y = Math.max(0, dy);
      var k = Math.min(1, y / 420);
      current.style.transform = 'translateY(' + y + 'px) scale(' + (1 - k * 0.25) + ')';
      box.style.setProperty('--pv-fade', String(1 - k * 0.85));
    }
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    if (!current || !d.axis || d.axis === 'none') return;
    var dx = e.clientX - d.x;
    var dy = e.clientY - d.y;
    var ms = Math.max(1, e.timeStamp - d.t);
    var t = current.style.transform;
    if (d.axis === 'x') {
      var quick = Math.abs(dx) / ms > 0.5;
      if (Math.abs(dx) > Math.min(140, window.innerWidth * 0.18) || (quick && Math.abs(dx) > 30)) {
        go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1, t);
      } else {
        spring(t);
      }
    } else if (d.axis === 'y') {
      if (dy > 130 || (dy / ms > 0.6 && dy > 40)) close();
      else spring(t);
    }
    stage.dataset.dragged = d.moved ? '1' : '';
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // Tapping the dark area around the photo closes it.
  stage.addEventListener('click', function (e) {
    if (stage.dataset.dragged === '1') {
      stage.dataset.dragged = '';
      return;
    }
    if (e.target === stage) close();
  });
  shade.addEventListener('click', function () {
    close();
  });
  closeBtn.addEventListener('click', function () {
    close();
  });
  prevBtn.addEventListener('click', function () {
    go(index - 1, -1);
  });
  nextBtn.addEventListener('click', function () {
    go(index + 1, 1);
  });

  document.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(index + 1, 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(index - 1, -1);
    } else if (e.key === 'Home') {
      go(0, -1);
    } else if (e.key === 'End') {
      go(photos.length - 1, 1);
    } else if (e.key === 'Tab') {
      // Keep the keyboard inside the viewer while it is open.
      var items = Array.prototype.filter.call(box.querySelectorAll('button'), function (b) {
        return !b.hidden && !b.disabled && b.offsetParent !== null;
      });
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener('popstate', function () {
    if (isOpen) close(true);
  });

  window.addEventListener('resize', function () {
    if (!isOpen || !current) return;
    place(current, fit(photos[index].src));
  });

  // Open from the gallery tiles, the "+ photos" tile and the "All photos" grid.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.lst-gallery [data-i], .lst-allphotos [data-i]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
    e.preventDefault();
    open(Number(a.getAttribute('data-i')) || 0, a);
  });
})();
