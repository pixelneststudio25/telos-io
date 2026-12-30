(() => {
  const $ = (s) => [...document.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("js");
  const bar = document.querySelector(".bar"),
    menu = document.querySelector(".menu");
  let pending = null
  const behind = $('body > :not(header):not(script)')
  const isOpen = () => bar.classList.contains('open')
  const setMenu = (open) => {
    bar.classList.toggle('open', open)
    menu.setAttribute('aria-expanded', open)
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Menu')
    document.documentElement.style.overflow = open ? 'hidden' : ''
    behind.forEach((el) => (el.inert = open))
  }
  const go = (link) => {
    const url = new URL(link, location.href)
    const target = url.pathname === location.pathname && url.hash && document.querySelector(url.hash)
    if (!target) return location.assign(url)
    history.replaceState(null, '', url.hash)
    target.scrollIntoView()
  }
  /* Opening adds a history entry, so the phone's Back button closes the menu. */
  const openMenu = () => {
    history.pushState({ menu: true }, '')
    setMenu(true)
  }
  const closeMenu = () => {
    setMenu(false)
    menu.focus({ preventScroll: true })
    if (history.state?.menu) history.back()
  }
  menu.onclick = () => (isOpen() ? closeMenu() : openMenu())
  addEventListener('popstate', () => {
    setMenu(false)
    if (pending) setTimeout(go, 60, pending)
    pending = null
  })
  $('.bar nav a').forEach((a) =>
    a.addEventListener('click', (e) => {
      if (!isOpen()) return
      e.preventDefault()
      pending = a.href
      closeMenu()
    }),
  )
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) closeMenu()
  })
  matchMedia('(min-width: 821px)').addEventListener('change', (e) => e.matches && isOpen() && closeMenu())

  const watch = (els, fn, opts) => {
    const io = new IntersectionObserver(
      (list) => list.forEach((x) => x.isIntersecting && fn(x.target)),
      opts,
    );
    els.forEach((el) => io.observe(el));
  };
  watch($(".up"), (el) => el.classList.add("in"), { rootMargin: "0px 0px -8% 0px" });
  watch(
    $(".step"),
    (el) => $(".screens img").forEach((img, i) => img.classList.toggle("on", i === Number(el.dataset.i))),
    { rootMargin: "-55% 0px -35% 0px" },
  );
  watch(
    $(".bar nav a")
      .map((a) => a.hash && document.querySelector(a.hash))
      .filter(Boolean),
    (el) => $(".bar nav a").forEach((a) => a.classList.toggle("on", a.hash === "#" + el.id)),
    { rootMargin: "-40% 0px -55% 0px" },
  );

  if (!still) {
    const art = $(".art");
    let waiting = false;
    addEventListener(
      "scroll",
      () => {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(() => {
          waiting = false;
          art.forEach((a) => {
            const r = a.parentElement.getBoundingClientRect();
            if (r.bottom > 0 && r.top < innerHeight) a.style.transform = `translateY(${r.top * -0.12}px)`;
          });
        });
      },
      { passive: true },
    );
  }

  $(".card").forEach((c) =>
    c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--x", `${e.clientX - r.left}px`);
      c.style.setProperty("--y", `${e.clientY - r.top}px`);
    }),
  );

  let audio;
  const chime = () => {
    try {
      audio ||= new AudioContext();
      [659, 880, 1319].forEach((f, i) => {
        const o = audio.createOscillator(),
          g = audio.createGain(),
          t = audio.currentTime + i * 0.09;
        o.type = "triangle";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.4);
      });
    } catch {
      /* no sound on this device */
    }
  };
  const say = (el, text) => {
    el.closest(".card").querySelector(".out").textContent = text;
  };
  $(".tick").forEach(
    (b) =>
      (b.onclick = () => {
        const on = b.getAttribute("aria-pressed") !== "true";
        b.setAttribute("aria-pressed", on);
        if (on) chime();
        if (b.dataset.say) say(b, on ? b.dataset.say : "");
        if (b.dataset.sync)
          setTimeout(() => document.getElementById("other").setAttribute("aria-pressed", on), 600);
      }),
  );
  $("[data-chime]").forEach((b) => (b.onclick = chime));
  $("[data-theme-pick]").forEach(
    (b) =>
      (b.onclick = () => {
        $("[data-theme-pick]").forEach((x) => x.setAttribute("aria-pressed", x === b));
        setCut(b.dataset.themePick);
      }),
  );
  const range = document.querySelector("input[type=range]");
  const setCut = (v) => {
    if (range) {
      range.value = v;
      document.querySelector(".compare").style.setProperty("--cut", `${v}%`);
    }
  };
  if (range) range.oninput = () => setCut(range.value);
  $("[data-backup]").forEach(
    (b) =>
      (b.onclick = () => {
        chime();
        say(b, "✓ telos-backup.json saved (just a demo)");
      }),
  );

  /* Hero: each tick moves the marker one stage up the path drawn in the photo. */
  const stages = [[51, 95], [37, 84], [49, 62], [43, 44], [44, 12]]
  const habits = $('.play .h')
  const notes = ['Tap a habit below to start climbing.', 'Good start. One at a time.', 'Halfway up.', 'One to go.', 'Summit. That is a perfect day.']
  habits.forEach((b) => {
    b.onclick = () => {
      document.querySelector('.play').classList.add('used')
      const on = b.getAttribute('aria-pressed') !== 'true'
      b.setAttribute('aria-pressed', on)
      if (on) chime()
      const n = habits.filter((x) => x.getAttribute('aria-pressed') === 'true').length
      const you = document.querySelector('.you')
      you.style.left = `${stages[n][0]}%`
      you.style.top = `${stages[n][1]}%`
      document.querySelector('.count').textContent = `${n} of 4`
      document.querySelector('.play-msg').textContent = notes[n]
      document.querySelector('.play').classList.toggle('done', n === 4)
    }
  })

  /* A fine line down the left edge that fills as you scroll. */
  const main = document.querySelector('main')
  if (main && document.querySelector('.play')) {
    const cord = document.createElement('div')
    cord.className = 'cord'
    cord.setAttribute('aria-hidden', 'true')
    cord.innerHTML = '<span></span><i></i>'
    main.append(cord)
    const fill = () => {
      const top = main.getBoundingClientRect().top
      const p = still ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.65 - top) / (main.offsetHeight - innerHeight * 0.35)))
      cord.style.setProperty('--p', p)
    }
    addEventListener('scroll', () => requestAnimationFrame(fill), { passive: true })
    addEventListener('resize', fill)
    fill()
  }

  /* Count the consistency figure up the first time it is seen. */
  if (!still) {
    const counted = new WeakSet()
    watch($('[data-count]'), (el) => {
      if (counted.has(el)) return
      counted.add(el)
      const to = Number(el.dataset.count), start = performance.now()
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 900)
        el.textContent = Math.round(to * (1 - (1 - t) ** 3))
        if (t < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  }
  /* Start the swipeable cards on the middle one. */
  const fan = document.querySelector('.fan')
  if (fan) fan.scrollLeft = (fan.scrollWidth - fan.clientWidth) / 2

  const apk = document.querySelector('.meta') && document.querySelector('a[href$="telos.apk"]')
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
    $('.android').forEach((el) => (el.hidden = true))
    $('.ios').forEach((el) => (el.hidden = false))
    /* iPhones can't run the APK: drop that button and lead with the web app. */
    $('.droid').forEach((el) => {
      el.hidden = true
      el.nextElementSibling?.classList.add('main')
    })
  } else if (apk) {
    /* Version and size come from the newest release, so this page never needs editing. */
    const repo = /github\.com\/([^/]+\/[^/]+)\/releases/.exec(apk.href)?.[1]
    if (repo)
      fetch(`https://api.github.com/repos/${repo}/releases/latest`)
        .then((r) => (r.ok ? r.json() : null))
        .then((release) => {
          const file = release?.assets?.find((a) => a.name === 'telos.apk')
          const build = /^v(\d+)$/.exec(release?.tag_name ?? '')?.[1]
          if (file && build) document.querySelector('.meta').textContent = `Version 1.0.${build} · ${(file.size / 1048576).toFixed(1)} MB · Android 7 or newer`
        })
        .catch(() => {})
  }

  /* A quiet cue on each card, gone once it has been used. */
  $('.mosaic .card').forEach((card) => {
    const hint = document.createElement('span')
    hint.className = 'hint'
    hint.textContent = card.querySelector('input[type=range]') ? 'Drag' : 'Tap'
    card.querySelector('.head')?.append(hint)
    const used = (e) => e.target.closest('button, input') && card.classList.add('used')
    card.addEventListener('click', used)
    card.addEventListener('input', used)
  })
  if (fan) {
    const cue = document.createElement('p')
    cue.className = 'swipe'
    cue.textContent = 'Swipe ←'
    fan.after(cue)
    const start = fan.scrollLeft
    fan.addEventListener('scroll', () => Math.abs(fan.scrollLeft - start) > 30 && cue.classList.add('used'), { passive: true })
  }
})();
