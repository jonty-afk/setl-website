// SETL Gives Back: the counters and the request form on /christmas/.
var api = document.body.dataset.api
var apiKey = document.body.dataset.apiKey
var keys = { apikey: apiKey, Authorization: 'Bearer ' + apiKey }
var stats = document.querySelector('.gstats')
var f = document.querySelector('#requestForm')
var applyCounts = function () {}

async function refresh() {
  try {
    var res = await fetch(api + '/rest/v1/rpc/christmas_counts', {
      method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, keys), body: '{}'
    })
    if (!res.ok) throw Error()
    var c = await res.json()
    var n = [c.booked, c.delivered, c.remaining].map(Number)
    stats.innerHTML = '<span><b>' + n[0] + '</b> of 20 booked</span><span><b>' + n[1] + '</b> delivered</span><span><b>' + n[2] + '</b> spots left</span>'
    applyCounts(c)
  } catch (e) {
    stats.textContent = 'Availability unavailable. Please check again later.'
  }
}

if (f) {
  var q = function (s) { return f.querySelector(s) }
  var fields = f.elements
  var steps = Array.from(f.querySelectorAll('fieldset')).concat(q('#review'))
  var msg = q('#message')
  var step = 0, rec, sending = false, closed = false, photo = null
  // One key per filled-in form: sending it again can't create a second request.
  var key = crypto.randomUUID()

  var show = function (i) {
    if (rec) rec.stop()
    step = i
    msg.textContent = ''
    steps.forEach(function (el, j) { el.hidden = i !== j; el.disabled = i !== j })
    f.scrollIntoView({ block: 'start' })
  }

  fields.For.onchange = function () {
    var other = fields.For.selectedIndex === 1
    q('#permission').hidden = !other
    fields.Permission.required = other
    fields.Payer.parentElement.hidden = !other
    fields.Payer.selectedIndex = 0
  }
  if (new URLSearchParams(location.search).get('nominate') === '1') fields.For.selectedIndex = 1
  fields.For.onchange()

  for (var day = 19; day <= 24; day++) {
    fields.Day.add(new Option(day + ' December 2026' + (day === 20 ? ' (Sunday evening only)' : '')))
  }
  // Days that have passed in Auckland can't be chosen. The server checks again.
  var allowDays = function (days) {
    Array.from(fields.Day.options).slice(1).forEach(function (option) {
      option.disabled = days.indexOf(parseInt(option.text, 10)) === -1
    })
    if (fields.Day.selectedOptions[0].disabled) fields.Day.selectedIndex = 0
  }
  var today = new Date().toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' })
  allowDays([19, 20, 21, 22, 23, 24].filter(function (d) { return '2026-12-' + d >= today }))

  applyCounts = function (c) {
    allowDays(c.days)
    var wasClosed = closed
    closed = !c.open
    if (!sending) f.querySelectorAll('.btn').forEach(function (b) { b.disabled = closed })
    if (closed) {
      msg.textContent = c.remaining <= 0
        ? 'All 20 deliveries are booked. Applications are closed.'
        : 'Christmas requests have now closed.'
    } else if (wasClosed) {
      msg.textContent = ''
    }
  }

  f.querySelectorAll('[data-back]').forEach(function (b) { b.onclick = function () { show(step - 1) } })

  q('#mic').onclick = function () {
    var Speech = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Speech) { q('#voice').textContent = 'Use your keyboard microphone or type your list.'; return }
    if (rec) { rec.stop(); return }
    rec = new Speech()
    rec.lang = q('#lang').value
    rec.onresult = function (e) {
      if (step !== 1) return
      var heard = e.results[0][0].transcript
      fields.List.value = (fields.List.value.replace(/\s*$/, '') + '\n' + heard).trim().slice(0, 1599) + '\n'
    }
    rec.onerror = function () { q('#voice').textContent = 'Voice unavailable. Try keyboard dictation or type your list.' }
    rec.onend = function () { rec = null; q('#mic').textContent = 'Speak your list' }
    rec.start()
    q('#mic').textContent = 'Stop listening'
  }

  // Photos are re-saved as a smaller JPEG, which also drops the location stored inside them.
  var shrink = function (file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file)
      var img = new Image()
      img.onerror = function () { URL.revokeObjectURL(url); reject(Error()) }
      img.onload = function () {
        var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
        var canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
        var g = canvas.getContext('2d')
        g.fillStyle = '#fff'
        g.fillRect(0, 0, canvas.width, canvas.height)
        g.drawImage(img, 0, 0, canvas.width, canvas.height)
        URL.revokeObjectURL(url)
        canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(Error()) }, 'image/jpeg', 0.82)
      }
      img.src = url
    })
  }

  var data = function () {
    steps[0].disabled = steps[1].disabled = false
    var d = new FormData(f)
    steps[0].disabled = step !== 0
    steps[1].disabled = step !== 1
    return d
  }

  var labels = {
    For: 'Request for', Permission: 'Permission to nominate', Name: 'Your first name', Phone: 'Phone',
    Suburb: 'Delivery suburb', Reason: 'What makes shopping difficult', Note: 'Anything else', List: 'Shopping list',
    Store: 'Preferred supermarket', Budget: 'Maximum grocery spend (NZ$)', Day: 'Preferred delivery day',
    Payer: 'Who pays at the door', Payment: 'Payment method', Agreement: 'Pay the supermarket receipt'
  }

  // Paper confetti and snow, once, when a request has really been saved.
  var celebrate = function () {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    var canvas = document.createElement('canvas')
    var g = canvas.getContext('2d')
    if (!g) return
    canvas.className = 'gparty'
    canvas.setAttribute('aria-hidden', 'true')
    document.body.appendChild(canvas)
    var w = window.innerWidth, h = window.innerHeight, ratio = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = w * ratio
    canvas.height = h * ratio
    g.scale(ratio, ratio)
    var colours = ['#ff4d5e', '#ffd166', '#2ec27e', '#3da9fc', '#b57bff', '#ff8fc7', '#ffffff']
    var between = function (a, b) { return a + Math.random() * (b - a) }
    var bits = []
    var add = function (x, y, vx, vy, snow) {
      bits.push({ x: x, y: y, vx: vx, vy: vy, snow: snow, size: snow ? between(2, 4) : between(7, 13),
        colour: snow ? '#ffffff' : colours[(Math.random() * colours.length) | 0],
        spin: between(0, 6.3), turn: between(-0.25, 0.25), sway: between(0, 6.3) })
    }
    var i, few = w < 600, lift = Math.sqrt(h / 800)
    // Two party poppers from the bottom corners, a shower from the top, and some snow.
    for (i = 0; i < (few ? 55 : 110); i++) {
      add(0, h, between(1, few ? 7 : 14), -between(11, 22) * lift, false)
      add(w, h, -between(1, few ? 7 : 14), -between(11, 22) * lift, false)
    }
    for (i = 0; i < (few ? 60 : 130); i++) add(between(0, w), between(-h, 0), between(-1, 1), between(1, 3), false)
    for (i = 0; i < (few ? 40 : 90); i++) add(between(0, w), between(-h, 0), 0, between(0.6, 1.8), true)

    var start = performance.now(), last = start, length = 5500
    var frame = function (now) {
      var t = now - start, step = Math.min((now - last) / 16.7, 3)
      last = now
      if (t > length) { canvas.remove(); return }
      g.clearRect(0, 0, w, h)
      g.globalAlpha = Math.min(1, (length - t) / 1200)
      bits.forEach(function (b) {
        if (!b.snow) {
          b.vx *= Math.pow(0.985, step)
          b.vy = Math.min(b.vy + 0.35 * step, 3.2)
          b.spin += b.turn * step
        }
        b.sway += 0.04 * step
        b.x += (b.vx + Math.sin(b.sway) * 0.8) * step
        b.y += b.vy * step
        g.fillStyle = b.colour
        if (b.snow) {
          g.beginPath()
          g.arc(b.x, b.y, b.size, 0, 6.3)
          g.fill()
          return
        }
        g.save()
        g.translate(b.x, b.y)
        g.rotate(b.spin)
        // Squashing one side makes each piece look like paper tumbling.
        g.scale(1, Math.abs(Math.cos(b.sway * 3)) + 0.15)
        g.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2)
        g.restore()
      })
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  var gift = '<svg class="ggift" viewBox="0 0 64 64" width="76" height="76" aria-hidden="true">' +
    '<rect x="10" y="28" width="44" height="30" rx="4" fill="#e23b4e"/><rect x="28" y="28" width="8" height="30" fill="#ffd166"/>' +
    '<g class="ggift-lid"><rect x="6" y="19" width="52" height="11" rx="3" fill="#ff5d6e"/><rect x="28" y="19" width="8" height="11" fill="#ffd166"/>' +
    '<path d="M32 19C24 4 11 10 18 17c3 3 9 3 14 2zm0 0c8-15 21-9 14-2-3 3-9 3-14 2z" fill="#ffd166"/></g></svg>'

  var done = function (ref) {
    // The form is gone after this, so later counter refreshes must leave it alone.
    applyCounts = function () {}
    f.innerHTML = gift + '<div class="glabel">SETL Gives Back</div><h2 tabindex="-1">Request received</h2><p><strong>Merry Christmas! 🎄</strong></p><p>Your reference is <strong data-ref></strong>. Please keep it.</p><p>This isn’t a booking yet. We review every request and phone you to confirm before shopping.</p><p><a href="/christmas/">Send another request</a> · <a href="/talk/">Contact the SETL team</a></p>'
    f.querySelector('[data-ref]').textContent = ref
    f.scrollIntoView({ block: 'start' })
    f.querySelector('h2').focus({ preventScroll: true })
    celebrate()
  }

  f.onsubmit = async function (e) {
    e.preventDefault()
    if (sending || closed) return
    if (!step) return show(1)
    var d = data(), file = d.get('Photo')
    if (!file.size && !d.get('List').trim()) { msg.textContent = 'Add your list or attach a photo.'; return }
    if (file.size > 3145728 || (file.size && ['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) === -1)) {
      msg.textContent = 'Choose a JPG, PNG or WebP under 3 MB.'; return
    }
    if (step === 1) {
      photo = null
      if (file.size) {
        try { photo = await shrink(file) } catch (err) { msg.textContent = 'We couldn’t open that photo. Please choose another.'; return }
      }
      var other = fields.For.selectedIndex === 1
      q('output').textContent = Array.from(d)
        .filter(function (p) { return labels[p[0]] && p[1] && (other || p[0] !== 'Payer') })
        .map(function (p) { return labels[p[0]] + ' — ' + (p[1] === 'on' ? 'Confirmed' : String(p[1]).trim()) }).join('\n') +
        (file.size ? '\nList photo — ' + file.name : '')
      return show(2)
    }
    var btn = q('#review .btn'), back = q('#review [data-back]')
    var label = btn.textContent
    sending = true
    btn.disabled = back.disabled = true
    btn.textContent = 'Sending…'
    msg.textContent = ''
    d.set('Key', key)
    if (photo) d.set('Photo', photo, 'list.jpg'); else d.delete('Photo')
    var problem = 'We couldn’t send your request. Please check your connection and try again, or email hello@setl.nz.'
    try {
      var res = await fetch(api + '/functions/v1/christmas-request', {
        method: 'POST', headers: keys, body: d, signal: AbortSignal.timeout(45000)
      })
      var out = await res.json()
      if (res.ok && out.ok === true && out.ref) { done(out.ref); refresh(); return }
      if (out.message) problem = out.message
    } catch (err) { /* shown below */ }
    sending = false
    btn.disabled = back.disabled = false
    btn.textContent = label
    msg.textContent = problem
  }
}

refresh()
setInterval(refresh, 30000)
