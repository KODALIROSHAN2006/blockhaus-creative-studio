import { WORK, WORK_BASE } from '../data/work';
import { lerp } from '../utils/math';

export interface WorkController {
  closeCase: () => void;
  setView: (view: 'grid' | 'list') => void;
  dispose: () => void;
}

function fallbackSvg(accent: string): string {
  return `<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
    <rect x="14" y="64" width="42" height="42" rx="12" fill="rgba(247,245,240,0.85)"/>
    <rect x="64" y="64" width="42" height="42" rx="12" fill="rgba(247,245,240,0.55)"/>
    <circle cx="35" cy="35" r="20" stroke="${accent}" stroke-width="11"/>
    <rect x="64" y="14" width="42" height="42" rx="12" fill="${accent}"/>
  </svg>`;
}

export function initWork(onModalToggle?: (open: boolean) => void): WorkController {
  const sec = document.querySelector<HTMLElement>('#work');
  const grid = document.querySelector<HTMLElement>('#grid');
  const index = document.querySelector<HTMLElement>('#index');
  const tog = document.querySelector<HTMLElement>('#tog');
  const kn = document.querySelector<HTMLElement>('#kn');
  const peek = document.querySelector<HTMLElement>('#peek');
  const pimg = peek?.querySelector<HTMLImageElement>('img');
  const wfootBtn = document.querySelector<HTMLButtonElement>('#wfootBtn');

  const modal = document.querySelector<HTMLElement>('#caseModal');
  const cmClose = document.querySelector<HTMLButtonElement>('#cmClose');
  const cmIdx = document.querySelector<HTMLElement>('#cmIdx');
  const cmMedia = document.querySelector<HTMLElement>('#cmMedia');
  const cmImg = document.querySelector<HTMLImageElement>('#cmImg');
  const cmTitle = document.querySelector<HTMLElement>('#cmTitle');
  const cmYear = document.querySelector<HTMLElement>('#cmYear');
  const cmDisc = document.querySelector<HTMLElement>('#cmDisc');
  const cmSum = document.querySelector<HTMLElement>('#cmSum');
  const cmClient = document.querySelector<HTMLElement>('#cmClient');
  const cmDeliv = document.querySelector<HTMLElement>('#cmDeliv');
  const cmPrev = document.querySelector<HTMLButtonElement>('#cmPrev');
  const cmNext = document.querySelector<HTMLButtonElement>('#cmNext');

  if (!sec || !grid || !index || !tog || !kn) {
    return { closeCase: () => {}, setView: () => {}, dispose: () => {} };
  }

  grid.innerHTML = WORK.map((w, i) => {
    const isWide = i % 4 === 0 || i % 4 === 3;
    const num = String(i + 1).padStart(2, '0');
    return `<button type="button" class="pc${isWide ? ' wide' : ''}" data-i="${i}" aria-label="View project ${w.name}">
      <div class="im" style="background:${w.fallbackGradient}">
        <div class="im-fb">${fallbackSvg(w.fallbackAccent)}</div>
        <img loading="lazy" referrerpolicy="no-referrer" src="${WORK_BASE}${w.id}.jpg" alt="${w.name} key art">
        <span class="idx mono">${num} / 08</span>
        <span class="chip" aria-hidden="true">↗</span>
      </div>
      <div class="tags mono"><span>${w.disciplines}</span><span>${w.year}</span></div>
      <h3><span class="ar" aria-hidden="true">→</span>${w.name}</h3>
    </button>`;
  }).join('');

  index.innerHTML = WORK.map((w, i) => {
    const num = String(i + 1).padStart(2, '0');
    return `<button type="button" class="irow" data-i="${i}" aria-label="View project ${w.name}">
      <span class="mono">${num}</span>
      <b>${w.name}</b>
      <span class="mono disc">${w.disciplines}</span>
      <span class="mono">${w.year}</span>
    </button>`;
  }).join('');

  // Attach broken-image fallbacks so no card ever shows a broken frame
  grid.querySelectorAll<HTMLImageElement>('.im img').forEach((img) => {
    img.addEventListener('error', () => {
      img.classList.add('broken');
      img.closest('.im')?.classList.add('is-fb');
    });
  });

  const togBtns = [...tog.querySelectorAll<HTMLButtonElement>('button')];
  const placeKnob = () => {
    const onBtn = tog.querySelector<HTMLButtonElement>('button.on');
    if (!onBtn) return;
    kn.style.width = `${onBtn.offsetWidth}px`;
    kn.style.transform = `translateX(${onBtn.offsetLeft - 4}px)`;
  };

  const setView = (view: 'grid' | 'list') => {
    togBtns.forEach((btn) => {
      const active = btn.dataset.v === view;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    placeKnob();
    sec.classList.toggle('list', view === 'list');
    sec.dataset.view = view;
    if (view === 'list' && peek) peek.classList.remove('on');
    grid.querySelectorAll<HTMLElement>('.pc').forEach((p) => p.classList.add('in'));
  };

  togBtns.forEach((b) => {
    b.addEventListener('click', () => {
      setView(b.dataset.v === 'list' ? 'list' : 'grid');
    });
  });

  // Footer archive pill switches smoothly to Index view so all 8 projects read as an archive
  wfootBtn?.addEventListener('click', () => {
    const next = sec.classList.contains('list') ? 'grid' : 'list';
    setView(next);
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  placeKnob();
  window.addEventListener('resize', placeKnob);
  document.fonts?.ready.then(placeKnob);

  // Cursor-following index preview
  let px = 0;
  let py = 0;
  let tx = 0;
  let ty = 0;
  let peekOn = false;
  let peekRaf = 0;

  if (peek && pimg) {
    pimg.addEventListener('error', () => {
      pimg.style.opacity = '0';
    });
    pimg.addEventListener('load', () => {
      pimg.style.opacity = '1';
    });
    index.querySelectorAll<HTMLElement>('.irow').forEach((row) => {
      row.addEventListener('pointerenter', () => {
        const idx = Number(row.dataset.i);
        const item = WORK[idx];
        if (!item) return;
        peek.style.background = item.fallbackGradient;
        pimg.src = `${WORK_BASE}${item.id}-s.jpg`;
        pimg.alt = `${item.name} preview`;
        peek.classList.add('on');
        peekOn = true;
      });
      row.addEventListener('pointerleave', () => {
        peek.classList.remove('on');
        peekOn = false;
      });
    });

    const onMove = (e: PointerEvent) => {
      tx = e.clientX + 24;
      ty = e.clientY - 110;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const loopPeek = () => {
      px = lerp(px, tx, 0.16);
      py = lerp(py, ty, 0.16);
      if (peekOn || peek.classList.contains('on')) {
        peek.style.transform = `translate3d(${px}px,${py}px,0)`;
      }
      peekRaf = requestAnimationFrame(loopPeek);
    };
    peekRaf = requestAnimationFrame(loopPeek);
  }

  // Case study quick-view modal
  let activeIdx = -1;
  let prevFocus: HTMLElement | null = null;

  const renderCase = (idx: number) => {
    const safeIdx = ((idx % WORK.length) + WORK.length) % WORK.length;
    const item = WORK[safeIdx];
    activeIdx = safeIdx;
    if (!item || !cmIdx || !cmMedia || !cmImg || !cmTitle || !cmYear || !cmDisc || !cmSum || !cmClient || !cmDeliv) {
      return;
    }
    cmIdx.textContent = `${String(safeIdx + 1).padStart(2, '0')} / 08`;
    cmMedia.style.background = item.fallbackGradient;
    cmImg.style.opacity = '1';
    cmImg.src = `${WORK_BASE}${item.id}.jpg`;
    cmImg.alt = `${item.name} key art`;
    cmTitle.textContent = item.name;
    cmYear.textContent = item.year;
    cmDisc.textContent = item.disciplines;
    cmSum.textContent = item.summary;
    cmClient.textContent = item.client;
    cmDeliv.textContent = item.deliverables;
  };

  cmImg?.addEventListener('error', () => {
    cmImg.style.opacity = '0';
  });

  const openCase = (idx: number) => {
    if (!modal) return;
    if (activeIdx === -1) {
      prevFocus = document.activeElement as HTMLElement | null;
      onModalToggle?.(true);
    }
    peek?.classList.remove('on');
    peekOn = false;
    renderCase(idx);
    modal.classList.add('on');
    modal.setAttribute('aria-hidden', 'false');
    cmClose?.focus();
  };

  const closeCase = () => {
    if (!modal || activeIdx === -1) return;
    activeIdx = -1;
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden', 'true');
    onModalToggle?.(false);
    prevFocus?.focus();
  };

  grid.querySelectorAll<HTMLButtonElement>('.pc').forEach((card) => {
    card.addEventListener('click', () => openCase(Number(card.dataset.i)));
  });
  index.querySelectorAll<HTMLButtonElement>('.irow').forEach((row) => {
    row.addEventListener('click', () => openCase(Number(row.dataset.i)));
  });

  cmClose?.addEventListener('click', closeCase);
  cmPrev?.addEventListener('click', () => renderCase(activeIdx - 1));
  cmNext?.addEventListener('click', () => renderCase(activeIdx + 1));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeCase();
  });

  return {
    closeCase,
    setView,
    dispose: () => {
      cancelAnimationFrame(peekRaf);
      window.removeEventListener('resize', placeKnob);
    },
  };
}
