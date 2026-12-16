// The Christmas banner comes down by itself once the last delivery day is over (Auckland time).
(function () {
  var today = new Date().toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' })
  if (today > '2026-12-24') document.querySelectorAll('.gnotice').forEach(function (el) { el.hidden = true })
})()
