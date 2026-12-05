import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PALETTE, clamp, lerp, smooth } from '../utils/math';

interface RibbonSample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  dx: number;
  dy: number;
}

interface RibbonGeoResult {
  g: THREE.BufferGeometry;
  samples: RibbonSample[];
  SEG: number;
  uShow: number;
}

interface RibbonDef {
  el: string;
  w: number;
  flips: [number, number];
  cols: [number, number];
  rider?: boolean;
  d: Array<[number, number, number]>;
  m: Array<[number, number, number]>;
}

interface RibbonEntry {
  def: RibbonDef;
  front: THREE.MeshStandardMaterial;
  back: THREE.MeshStandardMaterial;
  group: THREE.Group;
  sec: HTMLElement;
  p: number;
  geo: RibbonGeoResult | null;
  rebuild: () => void;
}

export interface RibbonsController {
  tick: (scrollY: number, snap?: boolean) => WebGLRenderingContext | WebGL2RenderingContext | null;
  dispose: () => void;
}

const PATHS: Record<'a' | 'b', RibbonDef> = {
  a: {
    el: '#studio',
    w: 74,
    flips: [0.8, 2],
    cols: [PALETTE.lilac, PALETTE.orange],
    rider: true,
    d: [
      [1640, 90, 0],
      [1380, 120, 60],
      [1130, 220, 120],
      [930, 380, 80],
      [700, 500, 20],
      [480, 560, -20],
      [330, 600, 0],
      [252, 640, 0],
    ],
    m: [
      [460, 40, 0],
      [395, 80, 30],
      [360, 150, 40],
      [372, 215, 0],
      [330, 262, -20],
      [250, 280, 0],
      [195, 300, 0],
    ],
  },
  b: {
    el: '#lab',
    w: 54,
    flips: [0.36, 0.74],
    cols: [PALETTE.orange, PALETTE.lilac],
    d: [
      [1620, 30, 0],
      [1320, 70, 60],
      [1070, 180, 120],
      [1010, 400, 120],
      [1120, 590, 40],
      [1340, 560, -60],
      [1390, 330, -60],
      [1180, 220, 0],
      [930, 300, 60],
      [790, 470, 30],
      [960, 600, 0],
      [1260, 610, -30],
      [1640, 560, 0],
    ],
    m: [
      [440, 60, 0],
      [330, 40, 30],
      [270, 120, 60],
      [300, 330, 30],
      [340, 520, 0],
      [200, 600, -30],
      [60, 520, 0],
      [-60, 480, 0],
    ],
  },
};

export function initRibbons(isSoftwareGl: boolean): RibbonsController {
  const canvas = document.querySelector<HTMLCanvasElement>('#ribbon');
  const rider = document.querySelector<HTMLElement>('#rider');
  if (!canvas) {
    throw new Error('Missing #ribbon canvas');
  }

  let vw = window.innerWidth;
  let vh = window.innerHeight;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, vw, 0, -vh, -3000, 3000);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const env = pmrem.fromScene(envRoom, 0.04).texture;
  envRoom.dispose();
  pmrem.dispose();

  const l1 = new THREE.DirectionalLight(0xffffff, 2.2);
  l1.position.set(-0.3, 0.7, 1);
  scene.add(l1);
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));

  const UP = new THREE.Vector3(0, 0, 1);

  function build(def: RibbonDef): RibbonGeoResult {
    const phone = vw < 760;
    const base = phone ? 390 : 1440;
    const s = vw / base;
    const pts = (phone ? def.m : def.d).map(([x, y, z]) => new THREE.Vector3(x * s, -y * s, z * s));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const SEG = 420;
    const hw = def.w * Math.max(0.62, Math.min(1, s)) * 0.5 * (phone ? 0.62 : 1);
    const pos = new Float32Array((SEG + 1) * 2 * 3);
    const nor = new Float32Array((SEG + 1) * 2 * 3);
    const idx: number[] = [];

    const T = new THREE.Vector3();
    const Bn = new THREE.Vector3();
    const Z = new THREE.Vector3();
    const Wd = new THREE.Vector3();
    const N = new THREE.Vector3();
    const P = new THREE.Vector3();
    const samples: RibbonSample[] = [];

    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      curve.getPointAt(u, P);
      curve.getTangentAt(u, T);
      Bn.crossVectors(T, UP).normalize();
      Z.crossVectors(Bn, T).normalize();
      const th =
        Math.PI * (smooth(def.flips[0], def.flips[0] + 0.1, u) + smooth(def.flips[1], def.flips[1] + 0.1, u)) +
        Math.sin(u * 13 + 1.7) * 0.32;
      Wd.copy(Bn).multiplyScalar(Math.cos(th)).addScaledVector(Z, Math.sin(th));
      N.crossVectors(T, Wd).normalize();
      const taper = 1 - smooth(0.985, 1, u) * 0.35;

      pos.set(
        [
          P.x + Wd.x * hw * taper,
          P.y + Wd.y * hw * taper,
          P.z + Wd.z * hw * taper,
          P.x - Wd.x * hw * taper,
          P.y - Wd.y * hw * taper,
          P.z - Wd.z * hw * taper,
        ],
        i * 6,
      );
      nor.set([-N.x, -N.y, -N.z, -N.x, -N.y, -N.z], i * 6);
      samples.push({ x: P.x, y: P.y, tx: T.x, ty: T.y, dx: P.x / s, dy: -P.y / s });
      if (i < SEG) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);

    let uShow = 1;
    for (let i = 0; i <= SEG; i++) {
      const q = samples[i];
      if (phone ? q.dy > 240 && q.dx < 200 : q.dx < 560 && q.dy > 480) {
        uShow = i / SEG;
        break;
      }
    }
    return { g, samples, SEG, uShow };
  }

  const list: RibbonEntry[] = [];
  for (const key of ['a', 'b'] as const) {
    const def = PATHS[key];
    const sec = document.querySelector<HTMLElement>(def.el);
    if (!sec) continue;
    const front = new THREE.MeshStandardMaterial({
      color: def.cols[0],
      roughness: 0.42,
      metalness: 0,
      side: THREE.FrontSide,
      envMap: env,
      envMapIntensity: 0.55,
    });
    const back = new THREE.MeshStandardMaterial({
      color: def.cols[1],
      roughness: 0.5,
      metalness: 0,
      side: THREE.BackSide,
      envMap: env,
      envMapIntensity: 0.55,
    });
    const group = new THREE.Group();
    scene.add(group);
    const entry: RibbonEntry = {
      def,
      front,
      back,
      group,
      sec,
      p: 0,
      geo: null,
      rebuild: () => {
        group.clear();
        entry.geo?.g.dispose();
        entry.geo = build(def);
        group.add(new THREE.Mesh(entry.geo.g, front), new THREE.Mesh(entry.geo.g, back));
      },
    };
    entry.rebuild();
    list.push(entry);
  }

  let contextLost = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    if (rider) rider.style.opacity = '0';
  };
  const onContextRestored = () => {
    contextLost = false;
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  function resize(): void {
    vw = window.innerWidth;
    vh = window.innerHeight;
    renderer.setSize(vw, vh, false);
    cam.left = 0;
    cam.right = vw;
    cam.top = 0;
    cam.bottom = -vh;
    cam.updateProjectionMatrix();
    for (const r of list) r.rebuild();
  }
  resize();
  window.addEventListener('resize', resize);

  let wasVisible = true;
  let lastSy = -1;
  let lastP = -1;

  return {
    tick: (sy: number, snap = false) => {
      if (contextLost) return null;
      let any = false;
      const phone = vw < 760;

      for (const r of list) {
        if (!r.geo) continue;
        const top = r.sec.offsetTop;
        const start = top - vh * (phone ? 0.8 : 0.85);
        const len = vh * (phone ? 0.8 : 0.95);
        const p = clamp((sy - start) / len);
        r.p = snap || isSoftwareGl ? p : lerp(r.p, p, 0.2);
        if (Math.abs(r.p - p) < 0.0005) r.p = p;

        const onscreen = sy + vh > top - vh * 0.2 && sy < top + r.sec.offsetHeight;
        r.group.visible = onscreen && r.p > 0.002;
        r.group.position.y = -(top - sy);
        const cnt = Math.floor(r.geo.SEG * r.p) * 6;
        r.geo.g.setDrawRange(0, cnt);
        if (r.group.visible) any = true;

        if (r.def.rider && rider) {
          const i = Math.max(0, Math.min(r.geo.SEG, Math.floor(r.geo.SEG * r.p)));
          const s = r.geo.samples[i];
          const x = s.x;
          const y = -s.y + (top - sy);
          const ang = Math.atan2(-s.ty, s.tx);
          const cw = rider.offsetWidth;
          const show = smooth(r.geo.uShow, r.geo.uShow + 0.07, r.p) * (onscreen ? 1 : 0);
          const rot = (ang - Math.PI / 2) * 0.18 * (1 - smooth(0.8, 1, r.p));
          rider.style.opacity = String(show);
          rider.style.transform = `translate3d(${x - cw / 2}px,${y - 6}px,0) rotate(${rot}rad) scale(${0.6 + 0.4 * show})`;
          rider.style.transformOrigin = '50% 0';
        }
      }

      const pSum = list.reduce((acc, r) => acc + r.p, 0);
      const changed = sy !== lastSy || Math.abs(pSum - lastP) > 0.0001;
      if ((any && (changed || !isSoftwareGl)) || (!any && wasVisible)) {
        renderer.render(scene, cam);
        wasVisible = any;
        lastSy = sy;
        lastP = pSum;
        return renderer.getContext();
      }
      wasVisible = any;
      return null;
    },
    dispose: () => {
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      for (const r of list) {
        r.geo?.g.dispose();
        r.front.dispose();
        r.back.dispose();
      }
      env.dispose();
      renderer.dispose();
    },
  };
}
