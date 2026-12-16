// The team's manager for SETL Gives Back. Signs in with an emailed code (team accounts only);
// the database refuses everything here to anyone else.
(function () {
  var root = document.querySelector('[data-xa]')
  if (!root) return
  var api = document.body.dataset.api
  var apiKey = document.body.dataset.apiKey
  var $ = function (s) { return root.querySelector(s) }
  var emailForm = $('[data-xa-email]'), codeForm = $('[data-xa-code]'), app = $('[data-xa-app]')
  var list = $('[data-xa-list]'), msg = $('[data-xa-msg]'), filter = $('[data-xa-filter]')
  var session = null, rows = [], email = '', captcha = '', widget = null, photos = {}
  try { session = JSON.parse(sessionStorage.getItem('xa') || 'null') } catch (e) { session = null }

  var say = function (text) { msg.textContent = text || '' }
  var keep = function (s) {
    session = s
    try { s ? sessionStorage.setItem('xa', JSON.stringify(s)) : sessionStorage.removeItem('xa') } catch (e) { /* private mode */ }
  }

  function call(path, body, token) {
    return fetch(api + path, {
      method: 'POST',
      headers: { apikey: apiKey, Authorization: 'Bearer ' + (token || apiKey), 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    })
  }
  // A database function, as the signed-in person; renews the sign-in once if it has run out.
  async function rpc(name, body) {
    if (!session) throw Error('Please sign in again.')
    var res = await call('/rest/v1/rpc/' + name, body, session.access)
    if (res.status === 401) {
      var renewed = await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh })
      if (!renewed.ok) { signOut(); throw Error('Please sign in again.') }
      var t = await renewed.json()
      keep({ access: t.access_token, refresh: t.refresh_token })
      res = await call('/rest/v1/rpc/' + name, body, session.access)
    }
    var text = await res.text()
    var out = text ? JSON.parse(text) : null
    if (!res.ok) throw Error((out && out.message) || 'Something went wrong.')
    return out
  }

  var errors = {
    sgb_forbidden: 'This account isn’t a SETL team account.',
    sgb_full: 'All 20 places are taken. Cancel one first.',
    sgb_household: 'That address already has an approved delivery.',
    sgb_address: 'Add the street address before approving.',
    sgb_state: 'That request has changed. Press Refresh.',
    sgb_missing: 'That request no longer exists.'
  }
  var friendly = function (e) {
    var code = /sgb_[a-z]+/.exec(e.message)
    return code ? errors[code[0]] || e.message : e.message
  }

  function signOut() {
    keep(null); rows = []; photos = {}; list.textContent = ''
    app.hidden = true; codeForm.hidden = true; emailForm.hidden = false
    startCheck()
  }

  // Cloudflare's bot check, which sign-in requires.
  function startCheck() {
    captcha = ''
    var render = function () {
      if (widget !== null) return window.turnstile.reset(widget)
      widget = window.turnstile.render($('[data-xa-check]'), {
        sitekey: root.dataset.sitekey,
        callback: function (t) { captcha = t },
        'expired-callback': function () { captcha = '' }
      })
    }
    if (window.turnstile) return render()
    var script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload = render
    script.onerror = function () { say('The bot check didn’t load. Reload the page.') }
    document.head.appendChild(script)
  }

  emailForm.onsubmit = async function (e) {
    e.preventDefault()
    email = emailForm.elements.email.value.trim()
    if (!captcha) return say('Please wait for the bot check, then try again.')
    say('Sending…')
    var res = await call('/auth/v1/otp', { email: email, create_user: false, gotrue_meta_security: { captcha_token: captcha } })
      .catch(function () { return { ok: false } })
    if (!res.ok) { startCheck(); return say('We couldn’t send a code. Check the email address, wait a minute and try again.') }
    emailForm.hidden = true
    codeForm.hidden = false
    say('')
  }
  codeForm.onsubmit = async function (e) {
    e.preventDefault()
    say('Checking…')
    var res = await call('/auth/v1/verify', { type: 'email', email: email, token: codeForm.elements.code.value.trim() })
      .catch(function () { return { ok: false } })
    if (!res.ok) return say('That code didn’t work.')
    var t = await res.json()
    keep({ access: t.access_token, refresh: t.refresh_token })
    codeForm.reset()
    codeForm.hidden = true
    load()
  }

  async function load() {
    say('Loading…')
    try {
      rows = await rpc('christmas_admin_list')
      var c = await rpc('christmas_counts')
      $('[data-xa-stats]').textContent = c.booked + ' of 20 booked · ' + c.delivered + ' delivered · ' +
        c.remaining + ' left · ' + rows.filter(function (r) { return r.status === 'pending' }).length + ' waiting'
      emailForm.hidden = codeForm.hidden = true
      app.hidden = false
      draw()
      say('')
    } catch (e) {
      var text = friendly(e)
      if (/sgb_forbidden/.test(e.message)) signOut()
      say(text)
    }
  }

  var el = function (tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text
    return n
  }
  var when = function (iso) {
    return new Date(iso).toLocaleString('en-NZ', { timeZone: 'Pacific/Auckland', dateStyle: 'medium', timeStyle: 'short' })
  }

  async function showPhoto(path, img) {
    if (!photos[path]) {
      var res = await fetch(api + '/storage/v1/object/authenticated/christmas-lists/' + path, {
        headers: { apikey: apiKey, Authorization: 'Bearer ' + session.access }
      })
      if (!res.ok) { img.alt = 'The photo couldn’t be loaded. Press Refresh.'; return }
      photos[path] = URL.createObjectURL(await res.blob())
    }
    img.src = photos[path]
  }

  function draw() {
    list.textContent = ''
    var want = filter.value
    var shown = rows.filter(function (r) {
      return want === 'all' || r.status === want || (want === 'closed' && (r.status === 'declined' || r.status === 'cancelled'))
    })
    if (!shown.length) list.appendChild(el('p', '', 'Nothing here.'))
    shown.forEach(function (r) { list.appendChild(card(r)) })
  }

  function card(r) {
    var box = el('article', 'xa-row')
    box.appendChild(el('h2', '', r.ref + ' · ' + r.status + (r.name ? ' · ' + r.name + ', ' + r.suburb : ' · details erased')))
    box.appendChild(el('p', '', 'Sent ' + when(r.created_at) + (r.emailed_at || r.purged_at ? '' : ' · email to hello@ not sent yet')))
    if (r.phone && rows.some(function (o) { return o.id !== r.id && o.phone_key === r.phone_key })) {
      box.appendChild(el('p', 'xa-warn', 'This phone number is on another request too. Check it isn’t the same household.'))
    }
    var dl = el('dl')
    var add = function (k, v) {
      if (v === null || v === undefined || v === '') return
      dl.appendChild(el('dt', '', k))
      dl.appendChild(el('dd', '', v))
    }
    add('For', r.request_for === 'self' ? 'Themselves' : 'Someone else (they confirmed permission)')
    if (r.phone) {
      dl.appendChild(el('dt', '', r.request_for === 'self' ? 'Phone' : 'Nominator’s phone'))
      var dd = el('dd'), a = el('a', '', r.phone)
      a.href = 'tel:' + r.phone.replace(/[^+0-9]/g, '')
      dd.appendChild(a)
      dl.appendChild(dd)
    }
    add('Reason', r.reason)
    add('Note', r.note)
    add('Shopping list', r.shopping_list)
    add('Supermarket', r.store)
    add('Maximum spend', r.budget === null ? '' : 'NZ$' + Number(r.budget).toFixed(2))
    add('Delivery day', r.delivery_day === null ? '' : r.delivery_day === 0 ? 'Any available day' : r.delivery_day + ' December' + (r.delivery_day === 20 ? ' (evening only)' : ''))
    if (r.payment) add('Payment', (r.payment === 'bank' ? 'Bank transfer' : 'Cash') + ', paid by ' + (r.payer === 'requester' ? 'the person who sent this' : 'the recipient'))
    add('Address', r.address)
    add('Team note', r.team_note)
    add('Receipt amount', r.receipt_amount === null ? '' : 'NZ$' + Number(r.receipt_amount).toFixed(2))
    box.appendChild(dl)

    if (r.photo_path) {
      var img = el('img')
      img.alt = 'Shopping list photo'
      box.appendChild(img)
      showPhoto(r.photo_path, img)
    }

    var input = function (label, type, max) {
      var wrap = el('label', '', label), i = el('input')
      i.type = type
      if (max) i.maxLength = max
      wrap.appendChild(i)
      box.appendChild(wrap)
      return i
    }
    var address = null, note = null, receipt = null
    if (r.status === 'pending' && !r.purged_at) {
      address = input(r.request_for === 'self' ? 'Street address (ask when you phone)' : 'Recipient’s street address (ask when you phone)', 'text', 160)
    }
    if (!r.purged_at && (r.status === 'pending' || r.status === 'approved')) {
      note = input('Team note (optional' + (r.request_for === 'someone' ? '; put the recipient’s name and phone here' : '') + ')', 'text', 500)
      note.value = r.team_note || ''
    }
    if (r.status === 'approved') {
      receipt = input('Supermarket receipt total, NZ$', 'number')
      receipt.min = '0'
      receipt.step = '0.01'
    }

    var actions = el('div', 'xa-actions')
    var button = function (action, label, go, confirmText) {
      var b = el('button', 'xa-btn' + (go ? ' xa-btn--go' : ''), label)
      b.type = 'button'
      b.onclick = async function () {
        if (action === 'complete' && receipt.value === '') return say('Add the receipt total first.')
        if (confirmText && !window.confirm(confirmText)) return
        actions.querySelectorAll('button').forEach(function (x) { x.disabled = true })
        try {
          await rpc('christmas_admin_update', {
            p_id: r.id, p_action: action,
            p_address: address ? address.value : null,
            p_note: note ? note.value : null,
            p_receipt: receipt && receipt.value !== '' ? Number(receipt.value) : null
          })
          await load()
          say(r.ref + ': done.')
        } catch (e) {
          say(friendly(e))
          actions.querySelectorAll('button').forEach(function (x) { x.disabled = false })
        }
      }
      actions.appendChild(b)
    }
    if (r.status === 'pending') {
      if (!r.purged_at) button('approve', 'Approve', true)
      button('decline', 'Decline', false, 'Decline ' + r.ref + '?')
    }
    if (r.status === 'approved') {
      button('complete', 'Mark delivered', true)
      button('cancel', 'Cancel delivery', false, 'Cancel ' + r.ref + '? Its place becomes free.')
    }
    if (r.status !== 'approved') button('erase', 'Erase', false, 'Erase ' + r.ref + ' completely? This can’t be undone.')
    box.appendChild(actions)
    return box
  }

  filter.onchange = draw
  $('[data-xa-refresh]').onclick = load
  $('[data-xa-out]').onclick = function () {
    if (session) call('/auth/v1/logout?scope=local', {}, session.access).catch(function () {})
    signOut()
    say('Signed out.')
  }

  if (session) { emailForm.hidden = true; load() } else startCheck()
})()
