import { buildNotchPath } from '../utils/math';

export function initNotch(): () => void {
  const apply = () => {
    const win = document.querySelector<HTMLElement>('#win');
    const tab = document.querySelector<HTMLElement>('.tab');
    if (!win || !tab) return;
    const W = win.offsetWidth;
    const H = win.offsetHeight;
    if (W <= 0 || H <= 0) return;
    const r = window.innerWidth < 760 ? 14 : 20;
    const d = buildNotchPath(W, H, tab.offsetWidth, tab.offsetHeight, r);
    win.style.clipPath = `path('${d}')`;
    win.style.borderRadius = '0';
  };

  window.addEventListener('resize', apply);
  document.fonts?.ready.then(apply);
  apply();

  return () => {
    window.removeEventListener('resize', apply);
  };
}
