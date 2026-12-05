import './styles/main.css';
import Lenis from 'lenis';
import { initChrome } from './components/chrome';
import { initNotch } from './components/notch';
import { initReel } from './components/reel';
import { initWork } from './components/work';
import { runLoader } from './components/loader';
import { probeGlCapabilities, scheduleAfterDraw } from './utils/gl';
import type { HeroController } from './components/hero';
import type { RibbonsController } from './components/ribbons';
import type { FinaleController } from './components/finale';
import type { ToyGeoMap } from './three/toyKit';

declare global {
  interface Window {
    __t0?: number;
    __booted?: boolean;
    __lifted?: string;
    __lenis?: Lenis;
    __loadTarget?: (v: number) => void;
    __blockhaus?: {
      isSoftwareGl: boolean;
      phone: boolean;
      glSupported: boolean;
      scrollToProgress: (sectionId: string, progress: number) => void;
      burstHero: () => void;
    };
  }
}

const params = new URLSearchParams(window.location.search);
const AUTOSTART = params.get('autostart') === '1';
const PHONE =
  window.matchMedia('(max-width:760px)').matches ||
  (window.matchMedia('(pointer:coarse)').matches && window.innerWidth < 900);
const RM = window.matchMedia('(prefers-reduced-motion:reduce)').matches;

const caps = probeGlCapabilities();
if (!caps.supported) {
  document.documentElement.classList.add('nogl');
}
if (caps.isSoftwareGl) {
  document.documentElement.classList.add('swgl');
}

// 1. Wire all page UI first so navigation, grid, reel, and loader work even if 3D fails
let lenis: Lenis | null = null;
let openModals = 0;

const handleModalToggle = (open: boolean) => {
  openModals = Math.max(0, openModals + (open ? 1 : -1));
  if (openModals > 0) {
    lenis?.stop();
    document.body.classList.add('locked');
  } else {
    document.body.classList.remove('locked');
    lenis?.start();
  }
};

const disposeNotch = initNotch();
const work = initWork(handleModalToggle);
const chrome = initChrome(() => lenis);
const reel = initReel(handleModalToggle);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    reel.closePlayer();
    work.closeCase();
    chrome.setMenu(false);
  }
});

// Graceful fallback for standalone editorial images
document.querySelectorAll<HTMLImageElement>('.rider img, .minicard img, .rposter').forEach((img) => {
  img.addEventListener('error', () => {
    img.style.opacity = '0';
  });
});

// Initialize Lenis smooth scroll unless reduced motion is preferred
try {
  if (!RM && !caps.isSoftwareGl) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1 });
    window.__lenis = lenis;
  }
} catch {
  lenis = null;
}

window.scrollTo(0, 0);

let heroCtrl: HeroController | null = null;
let ribbonsCtrl: RibbonsController | null = null;
let finaleCtrl: FinaleController | null = null;
let toyGeo: ToyGeoMap | null = null;
let disposeToyGeo: ((g: ToyGeoMap) => void) | null = null;

// Expose subtle programmatic hooks for verification without any visible debug UI
window.__blockhaus = {
  isSoftwareGl: caps.isSoftwareGl,
  phone: PHONE,
  glSupported: caps.supported,
  scrollToProgress: (sectionId: string, progress: number) => {
    const el = document.querySelector<HTMLElement>(`#${sectionId}`);
    if (!el) return;
    const h = Math.max(1, el.offsetHeight - window.innerHeight);
    window.scrollTo(0, Math.round(el.offsetTop + h * progress));
  },
  burstHero: () => {
    heroCtrl?.burst();
  },
};

// 2. Dynamically import Three.js and the three procedural 3D scenes after UI is ready
async function boot() {
  let glOK = caps.supported;

  if (glOK) {
    try {
      const [kitMod, heroMod, ribMod, finMod] = await Promise.all([
        import('./three/toyKit'),
        import('./components/hero'),
        import('./components/ribbons'),
        import('./components/finale'),
      ]);

      toyGeo = kitMod.createToyGeometries();
      disposeToyGeo = kitMod.disposeToyGeometries;

      window.__booted = true;
      if (window.__lifted) glOK = false;

      if (glOK) {
        try {
          heroCtrl = heroMod.initHero({
            geo: toyGeo,
            phone: PHONE,
            isSoftwareGl: caps.isSoftwareGl,
            autostart: AUTOSTART,
          });
        } catch (e) {
          console.warn('hero gl failed', e);
          glOK = false;
          document.documentElement.classList.add('nogl');
        }
      }
      if (glOK) {
        try {
          ribbonsCtrl = ribMod.initRibbons(caps.isSoftwareGl);
        } catch (e) {
          console.warn('ribbon gl failed', e);
        }
      }
      if (glOK) {
        try {
          finaleCtrl = finMod.initFinale({
            geo: toyGeo,
            phone: PHONE,
            isSoftwareGl: caps.isSoftwareGl,
          });
        } catch (e) {
          console.warn('finale gl failed', e);
        }
      }
    } catch (e) {
      console.warn('three.js failed to load', e);
      glOK = false;
      document.documentElement.classList.add('nogl');
    }
  }

  window.__booted = true;

  // Reveal all elements immediately in autostart mode if already above fold
  const onLoaderDone = () => {
    window.__lifted = AUTOSTART ? 'autostart' : 'loader';
    window.__booted = true;
    document.body.classList.remove('locked');
    document.body.dataset.state = 'ready';
    const win = document.querySelector<HTMLElement>('#win');
    if (heroCtrl?.ready && win) {
      win.classList.add('live');
    }
    if (!AUTOSTART && win && typeof win.animate === 'function') {
      win.animate(
        [{ transform: 'scale(.94)', borderRadius: '40px' }, { transform: 'none' }],
        { duration: 1400, easing: 'cubic-bezier(.16,1,.3,1)' },
      );
      const h1 = document.querySelector<HTMLElement>('.tab h1');
      if (h1) {
        h1.classList.remove('in');
        requestAnimationFrame(() => h1.classList.add('in'));
      }
    }
  };

  if (!window.__lifted) {
    const loader = runLoader(onLoaderDone, AUTOSTART);
    if (!AUTOSTART) {
      // Patience guard: never hold the curtain past ~8 s after imports settle
      window.setTimeout(() => loader.setTarget(100), 8000);
      (async () => {
        loader.setTarget(20);
        try {
          await Promise.race([document.fonts.ready, new Promise((r) => window.setTimeout(r, 2500))]);
        } catch {
          // ignore
        }
        loader.setTarget(45);
        try {
          heroCtrl?.warm();
        } catch {
          // ignore
        }
        loader.setTarget(70);
        await new Promise((r) => window.setTimeout(r, 60));
        try {
          finaleCtrl?.warm();
        } catch {
          // ignore
        }
        loader.setTarget(88);
        const firstImgs = [...document.querySelectorAll<HTMLImageElement>('#grid img')].slice(0, 2);
        await Promise.race([
          Promise.all(firstImgs.map((i) => i.decode().catch(() => {}))),
          new Promise((r) => window.setTimeout(r, 1500)),
        ]);
        loader.setTarget(100);
      })();
    }
  }

  // 3. Single master loop: rAF on GPU, fenceSync-paced afterDraw() on software WebGL
  let rafId = 0;
  let cancelAfter: (() => void) | null = null;
  let disposed = false;

  const frame = (now: number) => {
    if (disposed) return;
    if (lenis) lenis.raf(now);
    const sy = window.scrollY;

    let activeGl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    if (heroCtrl) {
      const g = heroCtrl.tick(now);
      if (g) activeGl = g;
    }
    if (ribbonsCtrl) {
      const g = ribbonsCtrl.tick(sy, AUTOSTART && sy > 0);
      if (g) activeGl = g;
    }
    reel.tick(sy);
    if (finaleCtrl) {
      const g = finaleCtrl.tick(sy, now);
      if (g) activeGl = g;
    }
    chrome.tick(sy);

    if (caps.isSoftwareGl) {
      cancelAfter = scheduleAfterDraw(activeGl, () => {
        if (!disposed) rafId = requestAnimationFrame(frame);
      }, 80);
    } else {
      rafId = requestAnimationFrame(frame);
    }
  };

  rafId = requestAnimationFrame(frame);

  // Instant scroll response for software-GL DOM choreography (reel, chrome, ribbons)
  const onScrollImmediate = () => {
    const sy = window.scrollY;
    reel.tick(sy);
    chrome.tick(sy);
  };
  if (caps.isSoftwareGl) {
    window.addEventListener('scroll', onScrollImmediate, { passive: true });
  }

  window.addEventListener('pagehide', () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    cancelAfter?.();
    if (caps.isSoftwareGl) {
      window.removeEventListener('scroll', onScrollImmediate);
    }
    disposeNotch();
    heroCtrl?.dispose();
    ribbonsCtrl?.dispose();
    finaleCtrl?.dispose();
    if (toyGeo && disposeToyGeo) disposeToyGeo(toyGeo);
    reel.dispose();
    work.dispose();
    chrome.dispose();
    lenis?.destroy();
  });
}

void boot();
