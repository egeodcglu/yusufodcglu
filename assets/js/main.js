(function () {
  'use strict';

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  const motion = document.documentElement.classList.contains('motion');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const lite = !finePointer;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = gsap.utils.clamp(0, 1);

  const nav = $('.nav');
  const pointer = { x: -9999, y: -9999 };
  addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.x = pointer.y = -9999; });
  const touchAt = e => { const t = e.touches[0]; if (t) { pointer.x = t.clientX; pointer.y = t.clientY; } };
  const touchEnd = e => { if (!e.touches.length) pointer.x = pointer.y = -9999; };
  addEventListener('touchstart', touchAt, { passive: true });
  addEventListener('touchmove', touchAt, { passive: true });
  addEventListener('touchend', touchEnd);
  addEventListener('touchcancel', touchEnd);

  let lenis = null;
  if (motion) {
    lenis = new Lenis({ lerp: .11 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const scrollTo = (target, instant) => {
    if (lenis) lenis.scrollTo(target, { immediate: !!instant, force: true, duration: 1.4, lerp: 0 });
    else if (typeof target === 'number') window.scrollTo(0, target);
    else target.scrollIntoView();
  };

  function fitAll(els) {
    if (!els.length) return [];
    const room = els.map(el => {
      const p = el.parentElement, cs = getComputedStyle(p);
      return p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    });
    const set = v => els.forEach((el, k) => { el.style.fontStretch = v[k] + '%'; });
    const read = () => els.map(el => el.offsetWidth);
    const lo = els.map(() => 50), hi = els.map(() => 150);
    set(lo); const wlo = read();
    set(hi); const whi = read();
    for (let i = 0; i < 4; i++) {
      const mid = lo.map((l, k) => {
        if (whi[k] <= room[k] || wlo[k] > room[k] || hi[k] - l < .2) return null;
        const t = (room[k] - wlo[k]) / (whi[k] - wlo[k] || 1);
        return Math.min(hi[k] - .1, Math.max(l + .1, l + (hi[k] - l) * t));
      });
      if (mid.every(m => m === null)) break;
      els.forEach((el, k) => { if (mid[k] !== null) el.style.fontStretch = mid[k] + '%'; });
      const w = read();
      mid.forEach((m, k) => {
        if (m === null) return;
        if (w[k] > room[k]) { hi[k] = m; whi[k] = w[k]; } else { lo[k] = m; wlo[k] = w[k]; }
      });
    }
    const res = lo.map((l, k) => whi[k] <= room[k] ? hi[k] : l);
    set(res);
    return res;
  }

  const nextTask = () => new Promise(r => {
    if (window.scheduler && typeof scheduler.yield === 'function') scheduler.yield().then(r);
    else setTimeout(r, 0);
  });

  function initName(root, cleanup) {
    const lines = $$('.name .line', root);
    if (!lines.length) return null;
    const hero = $('.hero', root);
    let chars = [];
    lines.forEach(l => {
      l.innerHTML = [...l.textContent].map(c => `<span class="ch">${c}</span>`).join('');
      chars.push(...$$('.ch', l));
    });
    const measure = () => {
      chars.forEach(c => { c.style.fontWeight = ''; c.style.width = ''; });
      fitAll(lines);
      const ws = chars.map(c => c.getBoundingClientRect().width);
      chars.forEach((c, i) => { c.style.width = ws[i] + 'px'; });
    };
    measure();
    if (!motion) return { measure };

    let ready = false;
    gsap.from(lines, { scaleX: .45, transformOrigin: '0% 50%', duration: 1.5, ease: 'expo.inOut', delay: .1, onComplete: () => { ready = true; } });
    gsap.from(chars, { yPercent: 40, opacity: 0, duration: 1, ease: 'expo.out', stagger: .03, delay: .05 });
    gsap.from($$('.hero-role, .hero-foot > *', root), { y: 40, opacity: 0, duration: .9, ease: 'power3.out', delay: 1, stagger: .1 });

    if (lite) return { measure };
    const weights = chars.map(() => 900);
    let time = 0;
    const tick = (t, dt) => {
      time += Math.min(dt, 50) / 1000;
      const hb = hero.getBoundingClientRect();
      if (hb.bottom < 0 || !ready) return;
      const inside = pointer.x > -9999 && pointer.y >= hb.top && pointer.y <= hb.bottom;
      const size = parseFloat(getComputedStyle(lines[0]).fontSize);
      chars.forEach((c, i) => {
        let f;
        if (inside) {
          const b = c.getBoundingClientRect();
          const dx = (b.left + b.width / 2 - pointer.x) / (size * .9), dy = (b.top + b.height / 2 - pointer.y) / (size * .9);
          f = Math.exp(-(dx * dx + dy * dy));
        } else {
          f = Math.pow(Math.max(0, Math.sin(time * 1.1 - i * .42)), 10) * .75;
        }
        const target = 900 - 720 * f;
        weights[i] += (target - weights[i]) * .16;
        c.style.fontWeight = Math.round(weights[i]);
      });
    };
    gsap.ticker.add(tick);
    cleanup.push(() => gsap.ticker.remove(tick));
    return { measure };
  }

  function initPortrait(root, cleanup) {
    const c = $('.portrait', root);
    if (!c) return null;
    const ctx = c.getContext('2d'), img = new Image();
    let dots = [], W = 0, H = 0, shown = motion ? 0 : 1, color = '';
    function build() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = c.clientWidth; H = c.clientHeight;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = W < 500 ? 56 : 70, step = W / cols, rows = Math.round(H / step);
      const o = document.createElement('canvas'); o.width = cols; o.height = rows;
      const x = o.getContext('2d', { willReadFrequently: true });
      const k = Math.max(cols / img.width, rows / img.height);
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, (cols - img.width * k) / 2, rows - img.height * k, img.width * k, img.height * k);
      const d = x.getImageData(0, 0, cols, rows).data;
      dots = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const v = 1 - d[(j * cols + i) * 4] / 255, r = Math.pow(Math.max(0, v - .2) / .8, .68) * step * .66;
        if (r > .5 && i / cols - 1.2 * j / rows < .74) dots.push({ x: (i + .5) * step, y: (j + .5) * step, r, ox: 0, oy: 0, n: gsap.utils.wrap(0, 1, Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) });
      }
      paint();
    }
    function paint() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = color || (color = getComputedStyle(c).color);
      const b = c.getBoundingClientRect(), mx = pointer.x - b.left, my = pointer.y - b.top, R = Math.min(W, H) * .22;
      ctx.beginPath();
      let moving = false;
      for (const d of dots) {
        const dx = d.x - mx, dy = d.y - my, q = Math.hypot(dx, dy) || 1, f = q < R ? (1 - q / R) * R * .4 : 0;
        d.ox += (dx / q * f - d.ox) * .12; d.oy += (dy / q * f - d.oy) * .12;
        if (!moving && (Math.abs(d.ox) > .3 || Math.abs(d.oy) > .3)) moving = true;
        const g = clamp(shown * 2 - d.n - (1 - d.y / H) * .3 * (1 - shown));
        if (g <= 0) continue;
        const x = d.x + d.ox, y = d.y + d.oy + (1 - g) * 50, r = d.r * g;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.284);
      }
      ctx.fill();
      return moving;
    }
    img.onload = () => {
      build();
      if (!motion) return;
      const o = { v: 0 };
      if (lite) {
        let intro = true, on = false;
        const stop = () => { if (on) { gsap.ticker.remove(tick); on = false; } };
        const tick = () => {
          if (c.getBoundingClientRect().bottom <= 0) { stop(); return; }
          const moving = paint();
          if (!intro && pointer.x === -9999 && !moving) stop();
        };
        const wake = () => { if (!on && c.getBoundingClientRect().bottom > 0) { on = true; gsap.ticker.add(tick); } };
        gsap.to(o, { v: 1, duration: 2.2, ease: 'power2.out', delay: .3, onStart: wake, onUpdate: () => { shown = o.v; }, onComplete: () => { intro = false; } });
        addEventListener('touchstart', wake, { passive: true });
        addEventListener('touchmove', wake, { passive: true });
        cleanup.push(() => { stop(); removeEventListener('touchstart', wake); removeEventListener('touchmove', wake); });
        return;
      }
      gsap.to(o, { v: 1, duration: 2.2, ease: 'power2.out', delay: .3, onUpdate: () => { shown = o.v; } });
      const tick = () => { if (c.getBoundingClientRect().bottom > 0) paint(); };
      gsap.ticker.add(tick);
      cleanup.push(() => gsap.ticker.remove(tick));
    };
    img.src = c.dataset.src;
    return { measure: () => img.complete && img.width && build() };
  }

  function initScenes(root, cleanup, add) {
    if (!motion) return;

    $$('.post-hero h1:not(.big)', root).forEach(h => add(() => gsap.from(h, { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', delay: .1 })));

    const hero = $('.hero', root);
    if (hero) add(() => {
      const st = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
      gsap.to($('.name', hero), { yPercent: -40, ease: 'none', scrollTrigger: st });
      gsap.to($('.hero-portrait', hero), { yPercent: 16, scale: 1.1, ease: 'none', scrollTrigger: { ...st } });
    });

    $$('.blog-intro, .post-hero .lead, .post-hero .eyebrow, .post-col > :not(h2)', root).forEach(el => add(() => gsap.from(el, { y: 30, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%' } })));

    const secs = $$('main > section', root);
    secs.forEach((s, i) => {
      if (i === 0 || s.classList.contains('reel') || secs[i - 1].classList.contains('reel')) return;
      add(() => {
        s.classList.add('curtain');
        if (lite) gsap.fromTo(s, { '--r': 1 }, { '--r': 0, duration: .9, ease: 'power2.out', scrollTrigger: { trigger: s, start: 'top 55%' } });
        else gsap.fromTo(s, { '--r': 1 }, { '--r': 0, ease: 'none', scrollTrigger: { trigger: s, start: 'top bottom', end: 'top 20%', scrub: true } });
      });
    });

    $$('main h2:not(.sr), .work h3', root).forEach(h => {
      if (h.children.length || h.classList.contains('big')) return;
      add(() => {
        const words = h.textContent.trim().split(/\s+/);
        h.innerHTML = `<span class="sr">${words.join(' ')}</span><span aria-hidden="true">${words.map(w => `<span class="mask-w"><span>${w}</span></span>`).join(' ')}</span>`;
        gsap.from($$('.mask-w > span', h), { yPercent: 115, rotate: 7, duration: 1.2, ease: 'expo.out', stagger: .07, scrollTrigger: { trigger: h, start: 'top 88%' } });
      });
    });

    $$('.info > div', root).forEach((d, i) => add(() => gsap.from(d, { y: 40, opacity: 0, duration: 1, ease: 'expo.out', delay: i * .08, scrollTrigger: { trigger: d.parentElement, start: 'top 85%' } })));
    $$('.ways', root).forEach(u => add(() => gsap.from(u.children, { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: u, start: 'top 85%' } })));
    $$('.also, .contact > p, .bio, .eyebrow, .field, .consent, .form-foot', root).forEach(el => {
      if (el.closest('.post-hero')) return;
      add(() => gsap.from(el, { y: 30, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%' } }));
    });

    $$('.contact footer', root).forEach(f => add(() => gsap.from(f.children, { y: 30, opacity: 0, duration: 1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: f, start: 'top bottom' } })));

    $$('.timeline', root).forEach(tl => {
      add(() => gsap.fromTo(tl, { '--line': 0 }, { '--line': 1, ease: 'none', scrollTrigger: { trigger: tl, start: 'top 65%', end: 'bottom 65%', scrub: true } }));
      $$('li', tl).forEach(li => add(() => {
        ScrollTrigger.create({ trigger: li, start: 'top 65%', toggleClass: 'on' });
        gsap.from(li.children, { x: 80, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: li, start: 'top 88%' } });
      }));
    });

    $$('.tech-list', root).forEach(u => add(() => gsap.from(u.children, { y: 80, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: u, start: 'top 85%' } })));

    $$('.stretch', root).forEach(u => add(() => gsap.from(u.children, { xPercent: -35, opacity: 0, duration: 1.3, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: u, start: 'top 80%' } })));

    $$('.price-list', root).forEach(u => add(() => {
      gsap.from(u.children, { y: 70, opacity: 0, clipPath: 'inset(100% 0 0 0)', duration: 1.2, ease: 'expo.out', stagger: .09, clearProps: 'clipPath', scrollTrigger: { trigger: u, start: 'top 82%' } });
      const fmt = new Intl.NumberFormat('tr-TR');
      $$('[data-price]', u).forEach((b, i) => {
        const end = +b.dataset.price, o = { v: 0 };
        b.textContent = fmt.format(0);
        gsap.to(o, { v: end, duration: 1.6, ease: 'expo.out', delay: .25 + i * .09, snap: { v: 50 },
          onUpdate: () => { b.textContent = fmt.format(o.v); },
          onComplete: () => { b.textContent = fmt.format(end); },
          scrollTrigger: { trigger: u, start: 'top 82%' } });
      });
    }));
    $$('.pricing-head p, .extras, .pricing-foot > *', root).forEach(el => add(() => gsap.from(el, { y: 30, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 92%' } })));

    $$('.kv-progress', root).forEach(bar => add(() => gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: .3 } })));

    $$('.kv-hero .big', root).forEach(el => add(() => {
      const fit = el._fit || parseFloat(getComputedStyle(el).fontStretch) || 100, o = { t: 0 };
      gsap.to(o, { t: 1, duration: 1.4, ease: 'expo.out', delay: .1, onUpdate: () => { el.style.fontStretch = 50 + (fit - 50) * o.t + '%'; } });
      gsap.from(el, { y: 80, opacity: 0, duration: 1.2, ease: 'expo.out', delay: .05 });
    }));
    $$('.kv-chips', root).forEach(u => add(() => gsap.from(u.children, { scale: .4, opacity: 0, duration: .8, ease: 'back.out(2.2)', stagger: .07, delay: .6 })));

    $$('.kv-toc', root).forEach(toc => add(() => {
      const list = $('ol', toc), body = $('.kv-content', root);
      gsap.fromTo(list, { '--p': 0 }, { '--p': 1, ease: 'none', scrollTrigger: { trigger: body, start: 'top 45%', end: 'bottom 55%', scrub: true } });
      gsap.from(list.children, { x: -30, opacity: 0, duration: .9, ease: 'expo.out', stagger: .05, scrollTrigger: { trigger: toc, start: 'top 85%' } });
      $$('a', toc).forEach(a => {
        const sec = $(a.getAttribute('href'), root);
        if (sec) ScrollTrigger.create({ trigger: sec, start: 'top 45%', end: 'bottom 45%', onToggle: s => a.classList.toggle('on', s.isActive) });
      });
    }));

    $$('.kv-sec', root).forEach(sec => add(() => {
      const no = $('.kv-no', sec);
      if (no) gsap.from(no, { yPercent: 60, opacity: 0, rotate: -4, transformOrigin: '0 100%', duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 85%' } });
      gsap.from($$(':scope > p, :scope > .post-table-wrap, :scope > .post-price', sec), { y: 30, opacity: 0, duration: 1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: sec, start: 'top 75%' } });
    }));
    $$('.kv-cards', root).forEach(u => add(() => gsap.from(u.children, { y: 80, rotation: i => i % 2 ? 1.5 : -1.5, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: u, start: 'top 85%' } })));
    $$('.kv-flow', root).forEach(u => add(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: u, start: 'top 80%' } });
      tl.fromTo(u, { '--f': 0 }, { '--f': 1, duration: 1.4, ease: 'power2.inOut' }, 0)
        .from($$('b', u), { scale: 0, duration: .7, ease: 'back.out(2.4)', stagger: .3 }, 0)
        .from($$('span', u), { y: 14, opacity: 0, duration: .6, ease: 'expo.out', stagger: .3 }, .2);
    }));
    $$('.kv-rights', root).forEach(u => add(() => gsap.from(u.children, { y: 50, opacity: 0, clipPath: 'inset(100% 0 0 0)', duration: 1.1, ease: 'expo.out', stagger: .06, clearProps: 'clipPath', scrollTrigger: { trigger: u, start: 'top 85%' } })));

    $$('.blog-grid', root).forEach(u => add(() => gsap.from(u.children, { y: 90, rotation: (i) => i % 2 ? 1.5 : -1.5, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: u, start: 'top 85%' } })));

    const skewers = $$('.stretch b, .service-list h3, .work h3, .t-year, .p-val b', root);
    if (lenis && !lite && skewers.length) add(() => {
      const sk = gsap.quickTo(skewers, 'skewY', { duration: .6, ease: 'power3' }), lim = gsap.utils.clamp(-7, 7);
      const tk = () => sk(lim(-lenis.velocity * .22));
      gsap.ticker.add(tk);
      cleanup.push(() => gsap.ticker.remove(tk));
    });

    $$('[data-words]', root).forEach(el => add(() => {
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = `<span class="sr">${words.join(' ')}</span><span aria-hidden="true">${words.map(w => `<i style="display:inline-block;font-style:normal">${w}</i>`).join(' ')}</span>`;
      gsap.fromTo($$('i', el), { opacity: .16 }, { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 55%', scrub: true } });
    }));

    $$('.work', root).forEach(w => add(() => {
      const frame = $('.frame', w);
      if (lite) gsap.fromTo(frame, { scale: .86, yPercent: 10, transformOrigin: '50% 100%' }, { scale: 1, yPercent: 0, ease: 'none', scrollTrigger: { trigger: w, start: 'top bottom', end: 'top 25%', scrub: true } });
      else gsap.fromTo(frame, { scale: .78, rotationX: 24, yPercent: 14, borderRadius: 56, transformPerspective: 1400, transformOrigin: '50% 100%' },
        { scale: 1, rotationX: 0, yPercent: 0, borderRadius: 14, ease: 'none', scrollTrigger: { trigger: w, start: 'top bottom', end: 'top 25%', scrub: true } });
      gsap.from(w.querySelectorAll('.work-text > *'), { y: 50, opacity: 0, duration: 1, ease: 'expo.out', stagger: .07, delay: .15, scrollTrigger: { trigger: w, start: 'top 70%' } });
      gsap.from($$('.tags li', w), { scale: 0, opacity: 0, duration: .7, ease: 'back.out(2.5)', stagger: .06, scrollTrigger: { trigger: w, start: 'top 55%' } });
    }));
    $$('.work .shot, .frame-wide .shot', root).forEach(img => add(() => {
      const screen = img.closest('.screen');
      gsap.to(img, {
        y: () => -Math.min(img.offsetHeight - screen.clientHeight, screen.clientHeight * 1.2), ease: 'none',
        scrollTrigger: { trigger: screen, start: 'top 70%', end: 'bottom top', scrub: true, invalidateOnRefresh: true }
      });
    }));
    const cards = $$('.service-list li', root);
    cards.forEach((li, i) => add(() => {
      gsap.from(li, { yPercent: 25, rotation: i % 2 ? 2.5 : -2.5, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: li, start: 'top 95%' } });
      gsap.from(li.children, { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .08, delay: .1, scrollTrigger: { trigger: li, start: 'top 85%' } });
      const next = cards[i + 1];
      if (next) gsap.to(li, { scale: .9, ...(lite ? {} : { '--dim': .35 }), ease: 'none', scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 20%', scrub: true } });
    }));

    const rows = $$('.stretch li', root);
    if (rows.length && !lite) add(() => ScrollTrigger.create({
      trigger: rows[0].parentElement, start: 'top bottom', end: 'bottom top',
      onUpdate: () => rows.forEach(li => {
        const b = li.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - innerHeight * .52) / (innerHeight * .42);
        li.firstElementChild.style.fontStretch = 56 + 74 * Math.pow(clamp(1 - d), 1.4) * (innerWidth > 900 ? 1 : .55) + '%';
      })
    }));

    $$('.bars li', root).forEach(li => add(() => gsap.fromTo(li, { '--p': 0 }, { '--p': 1, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: li, start: 'top 88%' } })));

    $$('.phone img', root).forEach((img, i) => add(() => gsap.to(img, {
      y: () => -(img.offsetHeight - img.parentElement.clientHeight) * [.55, .8, .62][i], ease: 'none',
      scrollTrigger: { trigger: img.parentElement, start: 'top 80%', end: 'bottom top', scrub: .5, invalidateOnRefresh: true }
    })));

    if ($('.reel', root)) add(() => {
      const mm = gsap.matchMedia();
      mm.add('all', () => {
        const reel = $('.reel', root);
        if (!reel) return;
        const track = $('.reel-track', reel), dist = () => Math.max(0, track.scrollWidth - document.documentElement.clientWidth);
        const size = () => { reel.style.height = dist() + innerHeight + 'px'; };
        size();
        ScrollTrigger.addEventListener('refreshInit', size);
        gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: reel, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } });
        return () => { ScrollTrigger.removeEventListener('refreshInit', size); reel.style.height = ''; };
      });
    });

    if (!lite) $$('.contact .big', root).forEach(el => add(() => {
      const o = { t: 0 };
      gsap.to(o, {
        t: 1, ease: 'none', onUpdate: () => { el.style.fontStretch = 50 + ((el._fit || 100) - 50) * o.t + '%'; },
        scrollTrigger: { trigger: el, start: 'top 100%', end: 'clamp(top 30%)', scrub: .3 }
      });
    }));
  }

  const cursor = $('.cursor');
  if (finePointer && motion && cursor) {
    const xTo = gsap.quickTo(cursor, 'x', { duration: .45, ease: 'power3' });
    const yTo = gsap.quickTo(cursor, 'y', { duration: .45, ease: 'power3' });
    addEventListener('pointermove', e => {
      xTo(e.clientX); yTo(e.clientY);
      const t = e.target.closest && e.target.closest('[data-cursor]');
      cursor.classList.toggle('on', !!t);
      if (t) cursor.textContent = t.dataset.cursor;
    }, { passive: true });
  }

  if (finePointer && motion) {
    let mag = null;
    addEventListener('pointermove', e => {
      const t = e.target.closest && e.target.closest('[data-magnetic]');
      if (mag && mag !== t) { gsap.to(mag, { x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.4)' }); mag = null; }
      if (!t) return;
      mag = t;
      const b = t.getBoundingClientRect(), x = gsap.getProperty(t, 'x'), y = gsap.getProperty(t, 'y');
      gsap.to(t, { x: (e.clientX - b.left + x - b.width / 2) * .35, y: (e.clientY - b.top + y - b.height / 2) * .45, duration: .4, ease: 'power3.out' });
    }, { passive: true });
    const geri = () => { if (mag) { gsap.to(mag, { x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.4)' }); mag = null; } };
    document.documentElement.addEventListener('pointerleave', geri);
    addEventListener('blur', geri);
  }

  const sound = $('.sound'), audio = $('#muzik');
  if (sound && audio) {
    const vol = { v: 0 };
    const hatirla = (v, k = 'muzik') => { try { localStorage.setItem(k, v); } catch (e) {} };
    const wrap = sound.closest('.sound-wrap'), range = $('.vol-range'), out = $('.vol-out');
    let seviye = 40;
    try { const k = parseInt(localStorage.getItem('muzik-ses'), 10); if (k >= 0 && k <= 100) seviye = k; } catch (e) {}
    const HEDEF = () => (seviye / 100) ** 1.6;
    const ciz = () => { if (range) { range.value = seviye; range.style.setProperty('--v', seviye + '%'); } if (out) out.textContent = seviye; };
    ciz();
    if (range) range.addEventListener('input', () => {
      seviye = +range.value; ciz(); hatirla(seviye, 'muzik-ses');
      if (sound.classList.contains('on')) { gsap.killTweensOf(vol); vol.v = audio.volume = HEDEF(); }
    });
    let gizle;
    const goster = () => { if (!wrap) return; wrap.classList.add('show'); clearTimeout(gizle); gizle = setTimeout(() => wrap.classList.remove('show'), 2600); };
    if (wrap) wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') clearTimeout(gizle); });
    const kapat = () => { if (!wrap) return; clearTimeout(gizle); wrap.classList.remove('show', 'drag'); };
    document.addEventListener('pointerdown', e => { if (wrap && !wrap.contains(e.target)) kapat(); });
    if (range && wrap) {
      const birak = e => { if (e && e.pointerType !== 'mouse') range.blur(); wrap.classList.remove('drag'); clearTimeout(gizle); gizle = setTimeout(() => wrap.classList.remove('show'), 2600); removeEventListener('pointerup', birak); removeEventListener('pointercancel', birak); };
      range.addEventListener('pointerdown', () => {
        wrap.classList.add('drag'); clearTimeout(gizle);
        addEventListener('pointerup', birak); addEventListener('pointercancel', birak);
      });
    }
    const fade = (to, d, done) => gsap.to(vol, { v: to, duration: d, ease: 'power1.inOut', overwrite: true, onUpdate: () => { audio.volume = vol.v; }, onComplete: done });
    const show = on => {
      sound.classList.toggle('on', on);
      sound.setAttribute('aria-pressed', String(on));
      sound.setAttribute('aria-label', on ? 'Müziği kapat' : 'Müziği aç');
    };
    const play = () => {
      audio.volume = vol.v;
      show(true); hatirla('1'); fade(HEDEF(), 1.5); goster();
      const p = audio.play();
      if (p) p.catch(() => { show(false); hatirla('0'); });
    };
    const stop = () => { show(false); hatirla('0'); fade(0, .6, () => audio.pause()); kapat(); if (finePointer) return; sound.blur(); };
    sound.addEventListener('click', () => (sound.classList.contains('on') ? stop() : play()));
    let acik = false;
    try { acik = localStorage.getItem('muzik') === '1'; } catch (e) {}
    if (acik) {
      const first = e => {
        removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true);
        if (!(e.target.closest && e.target.closest('.sound-wrap')) && !sound.classList.contains('on')) play();
      };
      addEventListener('pointerdown', first, true); addEventListener('keydown', first, true);
    }
  }

  const WA = '905343086677';
  const FORMSPREE = 'mbgyaoyv';
  document.addEventListener('submit', async e => {
    const f = e.target.closest('.contact-form');
    if (!f) return;
    e.preventDefault();
    const status = $('.form-status', f), btn = $('button[type="submit"]', f), d = new FormData(f);
    const ad = String(d.get('ad')).trim(), iletisim = String(d.get('iletisim')).trim(), mesaj = String(d.get('mesaj')).trim();
    const say = (text, cls = '') => { status.textContent = text; status.className = 'form-status ' + cls; };
    if (!ad || !iletisim || mesaj.length < 5) { say('Lütfen adını, iletişim bilgini ve mesajını yaz.', 'err'); return; }
    const wa = `https://wa.me/${WA}?text=${encodeURIComponent(`Merhaba Yusuf, ben ${ad}.\n\n${mesaj}\n\nİletişim: ${iletisim}`)}`;
    if (d.get('website')) { f.reset(); say('Mesajın geldi, sana dönerim.', 'ok'); return; }
    if (!FORMSPREE && /\.github\.io$/.test(location.hostname)) {
      window.open(wa, '_blank', 'noopener');
      say("Mesajın WhatsApp'ta hazır, göndermen yeterli.", 'ok');
      return;
    }
    btn.disabled = true;
    say('Gönderiliyor…');
    try {
      let url = f.action, body = d;
      if (FORMSPREE) {
        url = 'https://formspree.io/f/' + FORMSPREE;
        body = new FormData();
        body.append('Ad', ad); body.append('İletişim', iletisim); body.append('Mesaj', mesaj);
        if (d.get('onay')) body.append('KVKK açık rıza', 'Verildi: ' + new Date().toISOString());
        body.append('_subject', 'Portfolyo: ' + ad + ' mesaj gönderdi');
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(iletisim)) body.append('email', iletisim);
      }
      const r = await fetch(url, { method: 'POST', body, headers: { Accept: 'application/json' } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(FORMSPREE ? 'Mesaj şu an gönderilemedi.' : (j.error || 'Mesaj gönderilemedi.'));
      f.reset();
      say('Mesajın geldi, sana dönerim.', 'ok');
    } catch (err) {
      say(err.message + ' ', 'err');
      const a = document.createElement('a');
      Object.assign(a, { href: wa, target: '_blank', rel: 'noopener', className: 'link', textContent: "WhatsApp'tan gönder" });
      status.append(a);
    } finally {
      btn.disabled = false;
    }
  });

  const menuBtn = $('.menu-btn'), menu = $('#mobil-menu');
  if (menuBtn && menu) {
    const setMenu = open => {
      menuBtn.setAttribute('aria-expanded', open);
      menuBtn.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
      menu.classList.toggle('open', open);
      menu.inert = !open;
      nav.classList.toggle('menu-open', open);
    };
    menu.inert = true;
    menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
    menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('pointerdown', e => { if (menu.classList.contains('open') && !e.target.closest('.menu, .menu-btn')) setMenu(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); menuBtn.focus(); } });
    matchMedia('(min-width:641px)').addEventListener('change', e => { if (e.matches) setMenu(false); });
  }

  let page = null;
  async function mount() {
    const root = $('main'), cleanup = [], queue = [];
    let name, portrait, alive = true;
    const fits = () => {
      const els = $$('[data-fit]', root).filter(el => {
        if (getComputedStyle(el).whiteSpace === 'nowrap') return true;
        el.style.fontStretch = '';
        return false;
      });
      const before = els.map(el => el.style.fontStretch);
      fitAll(els).forEach((v, k) => {
        const el = els[k];
        el._fit = v;
        if (motion && !lite && el.closest('.contact')) el.style.fontStretch = before[k] || '50%';
      });
    };
    const ctx = gsap.context(() => {});
    queue.push(fits, () => { name = initName(root, cleanup); }, () => { portrait = initPortrait(root, cleanup); });
    initScenes(root, cleanup, fn => queue.push(fn));
    const tones = $$('[data-tone]', root);
    let lastY = scrollY;
    const tone = () => {
      const el = tones.find(t => { const b = t.getBoundingClientRect(); return b.top <= 32 && b.bottom > 32; });
      if (!el) return;
      nav.classList.toggle('on-dark', el.dataset.tone === 'light');
      const y = scrollY, top = y < 10;
      nav.style.backgroundColor = top ? 'transparent' : getComputedStyle(el).backgroundColor;
      if (top) nav.classList.remove('away');
      else if (Math.abs(y - lastY) > 2) nav.classList.toggle('away', y > lastY);
      lastY = y;
    };
    let toneQ = false;
    const onScroll = () => { if (toneQ) return; toneQ = true; requestAnimationFrame(() => { toneQ = false; tone(); }); };
    tone();
    addEventListener('scroll', onScroll, { passive: true });
    let w = innerWidth, h = innerHeight, timer;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (innerWidth === w && Math.abs(innerHeight - h) < 140) return;
        w = innerWidth; h = innerHeight;
        fits(); name && name.measure(); portrait && portrait.measure();
        ScrollTrigger.refresh();
      }, 160);
    };
    addEventListener('resize', onResize);
    page = { destroy() { alive = false; removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); cleanup.forEach(f => f()); ctx.revert(); } };
    let start = performance.now();
    for (const fn of queue) {
      if (performance.now() - start > 8) {
        await nextTask();
        if (!alive) return;
        start = performance.now();
      }
      ctx.add(fn);
    }
    if (document.readyState === 'complete') ScrollTrigger.refresh();
  }

  function goHash(hash, instant) {
    const el = hash && document.getElementById(hash.slice(1));
    if (el) scrollTo(el, instant);
  }

  const key = u => u.pathname.replace(/index\.html$/, '');
  let current = key(location), busy = false;

  function syncStyles(doc) {
    const cur = $('link[rel="stylesheet"]'), nxt = $('link[rel="stylesheet"]', doc);
    if (!cur || !nxt) return Promise.resolve();
    const href = new URL(nxt.getAttribute('href'), location.href).href;
    if (cur.href === href) return Promise.resolve();
    return new Promise(res => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href;
      l.onload = () => { cur.remove(); res(); };
      l.onerror = () => { l.remove(); res(); };
      cur.after(l);
    });
  }

  async function swap(doc, url, push) {
    page.destroy();
    if (push) history.pushState({}, '', url);
    current = key(new URL(url, location.href));
    document.title = doc.title;
    const color = $('meta[name="theme-color"]', doc);
    if (color) $('meta[name="theme-color"]').content = color.content;
    const next = document.importNode($('main', doc), true);
    $('main').replaceWith(next);
    cursor && cursor.classList.remove('on');
    if (lenis) lenis.resize();
    scrollTo(0, true); window.scrollTo(0, 0);
    await mount();
    if (lenis) lenis.resize();
    goHash(new URL(url, location.href).hash, true);
    next.focus({ preventScroll: true });
  }

  async function visit(url, { push = true, frame = null } = {}) {
    if (busy) return;
    busy = true;
    try {
      const load = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => new DOMParser().parseFromString(t, 'text/html')).then(doc => syncStyles(doc).then(() => doc));
      if (!motion) { await swap(await load, url, push); return; }
      lenis.stop();
      if (frame) await expand(frame, load, url, push);
      else {
        const sheet = $('.sheet');
        await gsap.fromTo(sheet, { yPercent: 101 }, { yPercent: 0, duration: .65, ease: 'expo.inOut' });
        await swap(await load, url, push);
        await gsap.to(sheet, { yPercent: -101, duration: .75, ease: 'expo.inOut', delay: .05 });
        gsap.set(sheet, { yPercent: 101 });
      }
    } catch (e) {
      location.href = url;
    } finally {
      busy = false;
      lenis && lenis.start();
    }
  }

  async function expand(frame, load, url, push) {
    const from = frame.getBoundingClientRect(), doc = await load;
    const ghost = frame.cloneNode(true);
    ghost.className = 'frame ghost';
    ghost.removeAttribute('data-cursor');
    Object.assign(ghost.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
    const gs = $('.screen', ghost);
    gs.style.aspectRatio = 'auto'; gs.style.height = 'calc(100% - 38px)';
    document.body.append(ghost);
    frame.style.visibility = 'hidden';
    const bg = document.createElement('div');
    Object.assign(bg.style, { position: 'fixed', inset: 0, zIndex: 65, background: '#2b5640', clipPath: `inset(${from.top}px ${innerWidth - from.right}px ${innerHeight - from.bottom}px ${from.left}px round 14px)` });
    document.body.append(bg);
    gsap.to('.work-text', { y: -40, opacity: 0, duration: .35, ease: 'power2.in' });
    await gsap.to(bg, { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: .7, ease: 'expo.inOut' });
    await swap(doc, url, push);
    bg.remove();
    const target = $('.case-hero .frame'), to = target.getBoundingClientRect();
    target.style.visibility = 'hidden';
    const title = $('.case-hero .big'), fit = title._fit, o = { t: 0 };
    if (fit) gsap.to(o, { t: 1, duration: 1.1, ease: 'expo.out', onUpdate: () => { title.style.fontStretch = 50 + (fit - 50) * o.t + '%'; } });
    gsap.from(title, { opacity: 0, y: 60, duration: .8, ease: 'expo.out', clearProps: 'opacity,transform' });
    gsap.from($$('.case-intro > *'), { opacity: 0, y: 40, duration: .8, delay: .15, stagger: .08, ease: 'expo.out', clearProps: 'opacity,transform' });
    gsap.to($('.shot', ghost), { y: 0, duration: .9, ease: 'expo.inOut' });
    const shot = $('.shot', target);
    await Promise.all([
      gsap.to(ghost, { left: to.left, top: to.top, width: to.width, height: to.height, duration: .9, ease: 'expo.inOut' }),
      shot && shot.decode ? Promise.race([shot.decode().catch(() => {}), new Promise(r => setTimeout(r, 1500))]) : null
    ]);
    target.style.visibility = '';
    ghost.remove();
  }

  document.addEventListener('click', e => {
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      const label = copy.textContent;
      const done = ok => { copy.textContent = ok ? 'Kopyalandı' : copy.dataset.copy; setTimeout(() => { copy.textContent = label; }, 2000); };
      navigator.clipboard ? navigator.clipboard.writeText(copy.dataset.copy).then(() => done(true), () => done(false)) : done(false);
      return;
    }
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
    const url = new URL(a.href);
    if (url.origin !== location.origin || a.classList.contains('skip')) return;
    e.preventDefault();
    if (busy) return;
    if (key(url) === current) {
      if (url.hash) { goHash(url.hash); history.replaceState({}, '', url); }
      else scrollTo(0);
      return;
    }
    const frame = a.hasAttribute('data-expand') ? (a.closest('.work') || document).querySelector('.frame') : null;
    visit(url.href, { frame });
  });
  addEventListener('popstate', () => { if (key(location) !== current) visit(location.href, { push: false }); else goHash(location.hash); });

  const fonts = Promise.all([document.fonts.load('900 40px Anybody', 'Yusuf'), document.fonts.load('900 40px Anybody', 'ğş')]);
  Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).finally(() => nextTask().then(mount).then(() => goHash(location.hash, true)));
})();
