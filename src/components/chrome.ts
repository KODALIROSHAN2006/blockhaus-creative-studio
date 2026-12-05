import { clamp, computeBookingLine, isValidEmail, smooth } from '../utils/math';

export interface ScrollToLike {
  scrollTo: (target: number | HTMLElement, options?: { duration?: number }) => void;
}

export interface ChromeController {
  setMenu: (open: boolean) => void;
  tick: (scrollY: number) => void;
  dispose: () => void;
}

export function initChrome(getLenis: () => ScrollToLike | null): ChromeController {
  const mbtn = document.querySelector<HTMLButtonElement>('#mbtn');
  const menu = document.querySelector<HTMLElement>('#menu');
  const tw = document.querySelector<HTMLElement>('#tick');
  const yr = document.querySelector<HTMLElement>('#yr');
  const yr2 = document.querySelector<HTMLElement>('#yr2');
  const lets = document.querySelector<HTMLElement>('#lets');
  const ch = document.querySelector<HTMLElement>('#chrome');
  const gauge = document.querySelector<HTMLElement>('#gauge');
  const gnum = document.querySelector<HTMLElement>('#gnum');
  const gbar = document.querySelector<HTMLElement>('#gbar');
  const fin = document.querySelector<HTMLElement>('#fin');
  const ft = document.querySelector<HTMLElement>('#contact');
  const tiles = [...document.querySelectorAll<HTMLAnchorElement>('#menu .tile')];

  const setMenu = (open: boolean) => {
    document.body.classList.toggle('menu-open', open);
    mbtn?.setAttribute('aria-expanded', String(open));
    if (menu) menu.inert = !open;
  };
  if (menu) menu.inert = true;

  const onMenuBtnClick = (e: MouseEvent) => {
    e.stopPropagation();
    setMenu(!document.body.classList.contains('menu-open'));
  };
  const onDocClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && !target.closest('#menu')) {
      setMenu(false);
    }
  };
  mbtn?.addEventListener('click', onMenuBtnClick);
  document.addEventListener('click', onDocClick);
  menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));

  // Smooth anchor navigation via Lenis (or native fallback)
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const target = id === '#top' ? 0 : document.querySelector<HTMLElement>(id);
      if (target === null) return;
      e.preventDefault();
      const lenis = getLenis();
      if (lenis) {
        lenis.scrollTo(target, { duration: 1.6 });
      } else if (target === 0) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // Dynamic quarter booking line, years, and live Lisbon clock ticker
  const now = new Date();
  const booking = computeBookingLine(now);
  if (yr) yr.textContent = String(now.getFullYear());
  if (yr2) yr2.textContent = String(now.getFullYear());

  let tickerInterval = 0;
  if (tw) {
    const initialSpan = tw.querySelector('span');
    if (initialSpan) initialSpan.textContent = booking;
    const fmt = () =>
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Lisbon',
      }).format(new Date());
    const msgs = [
      () => booking,
      () => `Studio time ${fmt()} Lisbon`,
      () => 'Recently: Shoal Atlas is live',
      () => 'Toys built this year: 214',
    ];
    let mi = 0;
    tickerInterval = window.setInterval(() => {
      const old = tw.querySelector('span');
      if (!old) return;
      mi = (mi + 1) % msgs.length;
      const nw = document.createElement('span');
      nw.textContent = msgs[mi]();
      nw.style.transform = 'translateY(110%)';
      tw.appendChild(nw);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          old.style.transform = 'translateY(-110%)';
          nw.style.transform = 'none';
        }),
      );
      window.setTimeout(() => old.remove(), 900);
    }, 3200);
  }

  // IntersectionObserver line & card reveals + synchronous viewport sweep for fast anchor jumps
  const pendingReveals = new Set<Element>(document.querySelectorAll('.rv,.fade,.pc'));
  const markRevealed = (el: Element) => {
    el.classList.add('in');
    pendingReveals.delete(el);
    io.unobserve(el);
  };
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) markRevealed(e.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  pendingReveals.forEach((el) => io.observe(el));

  // Rolling letter split for giant footer CTA
  if (lets) {
    const txt = lets.textContent ?? "Let's build it!";
    lets.innerHTML = [...txt]
      .map((c, i) =>
        c === ' '
          ? '<span class="ch sp" aria-hidden="true"></span>'
          : `<span class="ch" aria-hidden="true"><span data-c="${c}" style="transition-delay:${i * 18}ms">${c}</span></span>`,
      )
      .join('');
  }

  // Real newsletter validation + inline confirmation feedback
  document.querySelectorAll<HTMLFormElement>('form[data-nl-form]').forEach((form) => {
    const input = form.querySelector<HTMLInputElement>('input[type="email"]');
    const container = form.closest('.nl, div');
    const msg = container?.querySelector<HTMLElement>('[data-nl-msg]');
    if (!input || !msg) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!isValidEmail(val)) {
        msg.textContent = 'Enter a valid email address';
        msg.classList.remove('ok');
        msg.classList.add('err');
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      input.value = '';
      msg.textContent = `On the list · ${val}`;
      msg.classList.remove('err');
      msg.classList.add('ok');
    });
  });

  // Click-to-copy helper on fictional .play studio emails
  const copyToast = document.querySelector<HTMLElement>('#copyToast');
  let copyTimer = 0;
  document.querySelectorAll<HTMLAnchorElement>('a[data-copy]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const addr = link.dataset.copy;
      if (!addr) return;
      navigator.clipboard?.writeText(addr).catch(() => {});
      if (copyToast) {
        copyToast.textContent = `Copied ${addr} (fictional)`;
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => {
          copyToast.textContent = '';
        }, 2800);
      }
    });
  });

  // Hide/show header on scroll, scroll gauge, dark contrast over finale, active menu tile
  const secRefs: Array<{ id: string; el: HTMLElement | null }> = [
    { id: 'top', el: document.querySelector<HTMLElement>('#hero') },
    { id: 'studio', el: document.querySelector<HTMLElement>('#studio') },
    { id: 'work', el: document.querySelector<HTMLElement>('#work') },
    { id: 'contact', el: ft },
  ];

  let lastSy = 0;
  let dirAcc = 0;

  return {
    setMenu,
    tick: (sy: number) => {
      const vh = window.innerHeight;
      const dy = sy - lastSy;
      lastSy = sy;
      if (Math.sign(dy) !== Math.sign(dirAcc)) dirAcc = 0;
      dirAcc += dy;

      if (ch) {
        if (sy < vh * 0.6 || document.body.classList.contains('menu-open') || dirAcc < -40) {
          ch.classList.remove('hid');
        } else if (dirAcc > 60) {
          ch.classList.add('hid');
        }
      }

      const max = Math.max(1, document.documentElement.scrollHeight - vh);
      const p = clamp(sy / max);
      if (gnum) gnum.textContent = String(Math.round(p * 100)).padStart(3, '0');
      if (gbar) gbar.style.transform = `scaleY(${p})`;
      if (gauge) gauge.style.opacity = String(smooth(vh * 0.3, vh * 0.7, sy));

      if (fin && ft) {
        const ftop = fin.offsetTop - sy;
        const fbot = ftop + fin.offsetHeight;
        const darkTop = ftop < 60 && fbot > 60;
        ch?.classList.toggle('dark', darkTop);
        const gy = vh - 60;
        const fpanelTop = ft.offsetTop - sy;
        gauge?.classList.toggle('dark', ftop < gy && fbot > gy && !(fpanelTop < gy));
      }

      // Synchronous reveal check so instant scroll jumps reveal headings immediately
      if (pendingReveals.size > 0) {
        const cut = vh * 0.94;
        pendingReveals.forEach((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.top < cut && rect.bottom > 0) markRevealed(el);
        });
      }

      // Update active tile indicator inside the 4-tile menu
      let activeId = 'top';
      const probe = sy + vh * 0.35;
      for (const s of secRefs) {
        if (s.el && probe >= s.el.offsetTop) activeId = s.id;
      }
      tiles.forEach((t) => t.classList.toggle('on', t.dataset.sec === activeId));
    },
    dispose: () => {
      window.clearInterval(tickerInterval);
      window.clearTimeout(copyTimer);
      io.disconnect();
      mbtn?.removeEventListener('click', onMenuBtnClick);
      document.removeEventListener('click', onDocClick);
    },
  };
}
