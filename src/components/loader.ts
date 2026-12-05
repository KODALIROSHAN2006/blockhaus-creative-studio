export interface LoaderHandle {
  setTarget: (value: number) => void;
  skip: () => void;
}

export function runLoader(onDone: () => void, autostart = false): LoaderHandle {
  const L = document.querySelector<HTMLElement>('#loader');
  const blks = [...document.querySelectorAll<HTMLElement>('#loader .blk')];
  const dg = [...document.querySelectorAll<HTMLElement>('#loader .dg i')];
  const wipe = document.querySelector<HTMLElement>('#loader .lwipe');

  let done = false;
  let shown = 0;
  let target = 0;
  let lastDig = 0;
  let dropped = 0;
  let rafId = 0;
  const t0 = performance.now();

  const finishImmediate = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(rafId);
    if (L) L.style.display = 'none';
    onDone();
  };

  if (!L || !wipe || autostart) {
    finishImmediate();
    return { setTarget: () => {}, skip: finishImmediate };
  }

  const setDigits = (v: number) => {
    const s = String(v).padStart(3, '0');
    dg.forEach((d, i) => {
      if (d.textContent !== s[i]) {
        d.style.transition = 'none';
        d.style.transform = 'translateY(100%)';
        d.textContent = s[i];
        void d.offsetWidth;
        d.style.transition = '';
        d.style.transform = 'none';
      }
    });
  };

  const dropBlock = (i: number) => {
    const blk = blks[i];
    if (!blk || typeof blk.animate !== 'function') {
      if (blk) {
        blk.style.opacity = '1';
        blk.style.transform = 'none';
      }
      return;
    }
    blk.animate(
      [
        { transform: 'translateY(-60vh)', opacity: 1 },
        { transform: 'translateY(0)', opacity: 1, offset: 0.62 },
        { transform: 'translateY(-14px) scaleY(1.04)', offset: 0.78 },
        { transform: 'translateY(0) scaleY(.94) scaleX(1.05)', offset: 0.9 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 720, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' },
    );
  };

  const setTarget = (v: number) => {
    target = Math.max(target, Math.min(100, v));
  };

  (window as unknown as Record<string, unknown>).__loadTarget = setTarget;

  const loop = () => {
    if (done) return;
    const el = performance.now() - t0;
    const cap = Math.min(target, el / 26); // minimum ~2.6s cinematic cadence
    if (cap > shown) {
      shown = Math.min(Math.floor(cap), shown + Math.max(1, Math.round((cap - shown) * 0.12)));
    }
    if (el - lastDig > 110 || shown >= 100) {
      lastDig = el;
      setDigits(shown);
    }
    while (dropped < 4 && shown >= dropped * 25 + 4) {
      dropBlock(dropped);
      dropped++;
    }
    if (shown >= 100 && !done) {
      done = true;
      window.setTimeout(() => {
        if (typeof wipe.animate === 'function') {
          wipe.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], {
            duration: 520,
            easing: 'cubic-bezier(.7,0,.2,1)',
            fill: 'forwards',
          });
        } else {
          wipe.style.transform = 'scaleY(1)';
        }
        window.setTimeout(() => {
          L.querySelectorAll<HTMLElement>(':scope > :not(.lwipe)').forEach((elNode) => {
            elNode.style.opacity = '0';
          });
          onDone();
          wipe.style.transformOrigin = '50% 0';
          if (typeof L.animate === 'function') {
            L.animate(
              [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }],
              { duration: 780, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' },
            ).onfinish = () => {
              L.style.display = 'none';
            };
          } else {
            L.style.display = 'none';
          }
        }, 560);
      }, 260);
      return;
    }
    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  return { setTarget, skip: finishImmediate };
}
