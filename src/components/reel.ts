import { ASSETS } from '../data/work';
import { computeReelLayout, lerp } from '../utils/math';

export interface ReelController {
  tick: (scrollY: number) => void;
  closePlayer: () => void;
  dispose: () => void;
}

export function initReel(onModalToggle?: (open: boolean) => void): ReelController {
  const sec = document.querySelector<HTMLElement>('#reel');
  const card = document.querySelector<HTMLButtonElement>('#rcard');
  const vid = document.querySelector<HTMLVideoElement>('#rvid');
  const wk = document.querySelector<HTMLElement>('#wk');
  const ww = document.querySelector<HTMLElement>('#ww');
  const playb = document.querySelector<HTMLElement>('#playb');
  const rmeta = document.querySelector<HTMLElement>('#rmeta');
  const player = document.querySelector<HTMLElement>('#player');
  const pv = document.querySelector<HTMLVideoElement>('#pvid');
  const px = document.querySelector<HTMLButtonElement>('#px');

  if (!sec || !card || !vid || !wk || !ww || !playb || !rmeta || !player || !pv || !px) {
    return { tick: () => {}, closePlayer: () => {}, dispose: () => {} };
  }

  const marks = [...sec.querySelectorAll<HTMLElement>('.tmark')];
  const L = [wk.querySelector<HTMLElement>('[data-w=l]')!, ww.querySelector<HTMLElement>('[data-w=l]')!];
  const R = [wk.querySelector<HTMLElement>('[data-w=r]')!, ww.querySelector<HTMLElement>('[data-w=r]')!];

  // Gracefully fall back to poster image if the MP4 fails to load
  let videoFailed = false;
  vid.addEventListener('error', () => {
    videoFailed = true;
    vid.style.opacity = '0';
  });
  vid.addEventListener('canplay', () => {
    if (!videoFailed) vid.style.opacity = '1';
  });
  vid.src = ASSETS.reelVideo;

  let playing = false;
  const io = new IntersectionObserver((entries) => {
    const v = entries[0]?.isIntersecting ?? false;
    if (v && !playing && !videoFailed) {
      vid.play().catch(() => {});
      playing = true;
    } else if (!v && playing) {
      vid.pause();
      playing = false;
    }
  });
  io.observe(sec);

  let bx = 0;
  let by = 0;
  let tx = 0;
  let ty = 0;
  let over = false;
  let isOpen = false;
  let prevFocus: HTMLElement | null = null;

  const openPlayer = () => {
    if (isOpen) return;
    isOpen = true;
    prevFocus = document.activeElement as HTMLElement | null;
    if (!pv.src) pv.src = ASSETS.reelVideo;
    player.classList.add('on');
    player.setAttribute('aria-hidden', 'false');
    pv.currentTime = 0;
    pv.muted = false;
    pv.play().catch(() => {});
    onModalToggle?.(true);
    px.focus();
  };

  const closePlayer = () => {
    if (!isOpen) return;
    isOpen = false;
    player.classList.remove('on');
    player.setAttribute('aria-hidden', 'true');
    pv.pause();
    onModalToggle?.(false);
    prevFocus?.focus();
  };

  const onMove = (e: PointerEvent) => {
    tx = e.clientX;
    ty = e.clientY;
    if (!over) {
      bx = tx;
      by = ty;
    }
    over = true;
    playb.classList.add('on');
  };
  const onLeave = () => {
    over = false;
  };
  const onBackdropClick = (e: MouseEvent) => {
    if (e.target === player) closePlayer();
  };

  card.addEventListener('pointermove', onMove);
  card.addEventListener('pointerleave', onLeave);
  card.addEventListener('click', openPlayer);
  px.addEventListener('click', closePlayer);
  player.addEventListener('click', onBackdropClick);

  return {
    tick: (sy: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const gutter = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--g')) || 72;
      const layout = computeReelLayout({
        scrollY: sy,
        sectionTop: sec.offsetTop,
        sectionHeight: sec.offsetHeight,
        vw,
        vh,
        gutter,
        leftWordWidth: L[0].offsetWidth,
        rightWordWidth: R[0].offsetWidth,
        wordHeight: L[0].offsetHeight || 150,
      });

      card.style.width = `${layout.cw}px`;
      card.style.height = `${layout.ch}px`;
      card.style.transform = `translate(-50%,calc(-50% + ${layout.cy}px))`;
      card.style.borderRadius = `${layout.radius}px`;

      for (const el of L) {
        el.style.transformOrigin = '100% 50%';
        el.style.transform = `translate(${layout.lx}px, calc(-52% + ${layout.ly}px)) scale(${layout.wordScale})`;
      }
      for (const el of R) {
        el.style.transformOrigin = '0 50%';
        el.style.transform = `translate(${layout.rx}px, calc(-52% + ${layout.ry}px)) scale(${layout.wordScale})`;
      }

      // White copy clipped strictly inside the card boundary
      ww.style.clipPath = `inset(${layout.y0}px ${vw - layout.x0 - layout.cw}px ${vh - layout.y0 - layout.ch}px ${layout.x0}px round ${layout.radius}px)`;

      marks.forEach((m, i) => {
        const mx = i % 2 ? layout.x0 + layout.cw + 10 : layout.x0 - 21;
        const my = i < 2 ? layout.y0 - 21 : layout.y0 + layout.ch + 10;
        m.style.transform = `translate(${mx}px,${my}px)`;
        m.style.opacity = String(layout.ticksOpacity);
      });

      rmeta.style.opacity = String(layout.metaOpacity);

      const hx = over ? tx : vw / 2;
      const hy = over ? ty : vh / 2 + layout.cy;
      bx = lerp(bx || hx, hx, 0.16);
      by = lerp(by || hy, hy, 0.16);
      playb.style.left = `${bx}px`;
      playb.style.top = `${by}px`;
      playb.classList.toggle('on', layout.e > 0.5 || over);
    },
    closePlayer,
    dispose: () => {
      io.disconnect();
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerleave', onLeave);
      card.removeEventListener('click', openPlayer);
      px.removeEventListener('click', closePlayer);
      player.removeEventListener('click', onBackdropClick);
    },
  };
}
