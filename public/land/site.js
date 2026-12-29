(() => {
  const $ = (s) => [...document.querySelectorAll(s)]
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.documentElement.classList.add('js')
  const bar = document.querySelector('.bar'), menu = document.querySelector('.menu')
  const setMenu = (open) => { bar.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); menu.textContent = open ? '✕' : '☰'; document.body.style.overflow = open ? 'hidden' : '' }
  menu.onclick = () => setMenu(!bar.classList.contains('open'))
  $('.bar nav a').forEach((a) => a.addEventListener('click', () => setMenu(false)))
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false) })

  const watch = (els, fn, opts) => { const io = new IntersectionObserver((list) => list.forEach((x) => x.isIntersecting && fn(x.target)), opts); els.forEach((el) => io.observe(el)) }
  watch($('.up'), (el) => el.classList.add('in'), { rootMargin: '0px 0px -8% 0px' })
  watch($('.step'), (el) => $('.screens img').forEach((img, i) => img.classList.toggle('on', i === Number(el.dataset.i))), { rootMargin: '-55% 0px -35% 0px' })
  watch($('.bar nav a').map((a) => a.hash && document.querySelector(a.hash)).filter(Boolean), (el) => $('.bar nav a').forEach((a) => a.classList.toggle('on', a.hash === '#' + el.id)), { rootMargin: '-40% 0px -55% 0px' })

  if (!still) {
    const art = $('.art'); let waiting = false
    addEventListener('scroll', () => {
      if (waiting) return
      waiting = true
      requestAnimationFrame(() => {
        waiting = false
        art.forEach((a) => { const r = a.parentElement.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) a.style.transform = `translateY(${r.top * -0.12}px)` })
      })
    }, { passive: true })
  }

  $('.card').forEach((c) => c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); c.style.setProperty('--x', `${e.clientX - r.left}px`); c.style.setProperty('--y', `${e.clientY - r.top}px`) }))

  let audio
  const chime = () => {
    try {
      audio ||= new AudioContext()
      ;[659, 880, 1319].forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.09
        o.type = 'triangle'; o.frequency.value = f
        g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35)
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.4)
      })
    } catch { /* no sound on this device */ }
  }
  const say = (el, text) => { el.closest('.card').querySelector('.out').textContent = text }
  $('.tick').forEach((b) => b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true'
    b.setAttribute('aria-pressed', on)
    if (on) chime()
    if (b.dataset.say) say(b, on ? b.dataset.say : '')
    if (b.dataset.sync) setTimeout(() => document.getElementById('other').setAttribute('aria-pressed', on), 600)
  })
  $('[data-chime]').forEach((b) => b.onclick = chime)
  $('[data-theme-pick]').forEach((b) => b.onclick = () => {
    $('[data-theme-pick]').forEach((x) => x.setAttribute('aria-pressed', x === b))
    setCut(b.dataset.themePick)
  })
  const range = document.querySelector('input[type=range]')
  const setCut = (v) => { if (range) { range.value = v; document.querySelector('.compare').style.setProperty('--cut', `${v}%`) } }
  if (range) range.oninput = () => setCut(range.value)
  $('[data-backup]').forEach((b) => b.onclick = () => { chime(); say(b, '✓ telos-backup.json saved (just a demo)') })
})()
