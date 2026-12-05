import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createToyMaterials, disposeToyMaterials, type ToyGeoMap } from '../three/toyKit';
import {
  PALETTE,
  buildHouseTargets,
  clamp,
  computePieceAssembly,
  createRng,
  eo,
  lerp,
  numWord,
  smooth,
  type HouseTarget,
} from '../utils/math';

interface FinalePiece {
  m: THREE.Mesh;
  t: HouseTarget;
  qT: THREE.Quaternion;
  q0: THREE.Quaternion;
  p0: THREE.Vector3;
  delay: number;
}

interface StormItem {
  m: number;
  k: number;
  r: number;
  a: number;
  y: number;
  w: number;
  s: number;
  rx: number;
  ry: number;
  rs: number;
  d: number;
}

export interface FinaleController {
  totalBlocks: number;
  warm: () => void;
  tick: (scrollY: number, now: number) => WebGLRenderingContext | WebGL2RenderingContext | null;
  dispose: () => void;
}

export interface FinaleOptions {
  geo: ToyGeoMap;
  phone: boolean;
  isSoftwareGl: boolean;
}

export function initFinale(opts: FinaleOptions): FinaleController {
  const { geo, phone, isSoftwareGl } = opts;
  const canvas = document.querySelector<HTMLCanvasElement>('#finCanvas');
  const sec = document.querySelector<HTMLElement>('#fin');
  const fcount = document.querySelector<HTMLElement>('#fcount');
  const fend = document.querySelector<HTMLElement>('#fend');
  const fendTitle = fend?.querySelector('h3');
  const flood = document.querySelector<HTMLElement>('#flood');
  const kin = document.querySelector<HTMLElement>('#kin');

  if (!canvas || !sec || !fcount || !fend || !flood || !kin) {
    throw new Error('Missing finale DOM nodes');
  }

  const useShadows = !isSoftwareGl;
  const useBloom = !phone && !isSoftwareGl;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = useShadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0e10);
  scene.fog = new THREE.Fog(0x0e0e10, 22, 48);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const env = pmrem.fromScene(envRoom, 0.04).texture;
  envRoom.dispose();
  pmrem.dispose();

  const mats = createToyMaterials(env);
  for (const k of Object.keys(mats) as Array<keyof typeof mats>) {
    mats[k].envMapIntensity *= 0.55;
  }

  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

  const floorGeo = new THREE.CircleGeometry(40, 64);
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.85 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = useShadows;
  scene.add(floor);

  const spot = new THREE.SpotLight(0xfff1e2, 560, 60, 0.55, 0.6, 2);
  spot.position.set(-8, 18, 10);
  spot.target.position.set(0, 1.5, 0);
  spot.castShadow = useShadows;
  spot.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  spot.shadow.bias = -0.0003;
  spot.shadow.normalBias = 0.03;
  scene.add(spot, spot.target);

  const rimL = new THREE.PointLight(PALETTE.orange, 170, 30, 2);
  rimL.position.set(6, 4, -7);
  scene.add(rimL);

  const fillL = new THREE.PointLight(PALETTE.lilac, 120, 30, 2);
  fillL.position.set(-9, 3, -4);
  scene.add(fillL);

  scene.add(new THREE.HemisphereLight(0x8c86b0, 0x0e0c0a, 0.35));

  // Build exact 58 gabled house + garden targets
  const targets = buildHouseTargets();
  const NB = targets.length;
  fcount.textContent = `00 / ${NB} blocks placed`;
  if (fendTitle) {
    fendTitle.innerHTML = `${numWord(NB)} blocks.<br>Zero <em>glue.</em>`;
  }

  const rnd = createRng(11);
  const order = targets.map((t, i) => ({ i, k: t.py + rnd() * 1.2 })).sort((a, b) => a.k - b.k);
  const pieces: FinalePiece[] = targets.map((t) => {
    const m = new THREE.Mesh(geo[t.shape], mats[t.mat]);
    m.castShadow = useShadows;
    m.receiveShadow = useShadows;
    m.visible = false;
    scene.add(m);
    const qT = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx, t.ry, t.rz));
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 7, rnd() * 7, rnd() * 7));
    const p0 = new THREE.Vector3((rnd() - 0.5) * 26, 16 + rnd() * 14, (rnd() - 0.5) * 18);
    return { m, t, qT, q0, p0, delay: 0 };
  });
  order.forEach((o, n) => {
    pieces[o.i].delay = n / NB;
  });

  // Orbiting storm of instanced miniature toys (420 desktop, 150 phone)
  const NS = phone ? 150 : 420;
  const pal = [
    PALETTE.orange,
    PALETTE.orange,
    PALETTE.bone,
    PALETTE.bone,
    PALETTE.black,
    PALETTE.graphite,
    PALETTE.lilac,
  ].map((c) => new THREE.Color(c));
  const smat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.35,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    envMap: env,
    envMapIntensity: 0.5,
  });
  const sGeo = [geo.cube, geo.ring, geo.capsule];
  const storm = sGeo.map((g) => {
    const im = new THREE.InstancedMesh(g, smat, Math.ceil(NS / 3));
    im.castShadow = false;
    im.frustumCulled = false;
    scene.add(im);
    return im;
  });
  const sp: StormItem[] = [];
  for (let i = 0; i < NS; i++) {
    const r = 6.5 + Math.pow(rnd(), 0.9) * 9.5;
    sp.push({
      m: i % 3,
      k: Math.floor(i / 3),
      r,
      a: rnd() * Math.PI * 2,
      y: 3 + (rnd() - 0.5) * (2 + r * 0.5),
      w: 0.9 / Math.sqrt(r),
      s: 0.18 + rnd() * 0.3,
      rx: rnd() * 6,
      ry: rnd() * 6,
      rs: (rnd() - 0.5) * 3,
      d: rnd(),
    });
    storm[i % 3].setColorAt(Math.floor(i / 3), pal[Math.floor(rnd() * pal.length)]);
  }
  storm.forEach((im) => {
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });
  const dm = new THREE.Object3D();

  // Neon orange and lilac halo behind the house
  const halo = new THREE.Group();
  halo.position.set(0, 3.2, 0);
  scene.add(halo);
  const h1Geo = new THREE.TorusGeometry(8.2, 0.075, 16, 200);
  const h1Mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(PALETTE.orange).multiplyScalar(2.2),
    toneMapped: false,
  });
  const h2Geo = new THREE.TorusGeometry(7.4, 0.035, 12, 200);
  const h2Mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(PALETTE.lilac).multiplyScalar(1.6),
    toneMapped: false,
  });
  const h1 = new THREE.Mesh(h1Geo, h1Mat);
  const h2 = new THREE.Mesh(h2Geo, h2Mat);
  halo.add(h1, h2);

  // Soft additive outer glow rings when UnrealBloomPass is off (phone & software WebGL)
  let h1GlowGeo: THREE.TorusGeometry | null = null;
  let h1GlowMat: THREE.MeshBasicMaterial | null = null;
  let h2GlowGeo: THREE.TorusGeometry | null = null;
  let h2GlowMat: THREE.MeshBasicMaterial | null = null;
  if (!useBloom) {
    h1GlowGeo = new THREE.TorusGeometry(8.2, 0.24, 12, 160);
    h1GlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.orange,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    h2GlowGeo = new THREE.TorusGeometry(7.4, 0.14, 10, 160);
    h2GlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.lilac,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    halo.add(new THREE.Mesh(h1GlowGeo, h1GlowMat), new THREE.Mesh(h2GlowGeo, h2GlowMat));
  }

  let comp: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (useBloom) {
    try {
      comp = new EffectComposer(renderer);
      comp.addPass(new RenderPass(scene, cam));
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.5, 0.9);
      comp.addPass(bloom);
      comp.addPass(new OutputPass());
    } catch (e) {
      console.warn('bloom off', e);
      comp = null;
    }
  }

  function resize(): void {
    const w = Math.max(2, window.innerWidth);
    const h = Math.max(2, window.innerHeight);
    renderer.setSize(w, h, false);
    if (comp) comp.setSize(w, h);
    cam.aspect = w / h;
    cam.fov = w / h < 1 ? 52 : 34;
    cam.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // Kinetic headline words bursting from center
  const lines = ['Every block', 'is a decision.', 'Stack them with care'];
  kin.innerHTML = lines
    .map((l) => l.split(' ').map((w) => `<span class="kw">${w}</span>`).join(' '))
    .join('<br>');
  const kws = [...kin.querySelectorAll<HTMLElement>('.kw')];
  let kwPos: Array<{ dx: number; dy: number }> = [];

  function measure(): void {
    const kr = kin!.getBoundingClientRect();
    const cx = kr.left + kr.width / 2;
    const cy = kr.top + kr.height / 2;
    kwPos = kws.map((w) => {
      const prev = w.style.transform;
      w.style.transform = '';
      const r = w.getBoundingClientRect();
      w.style.transform = prev;
      return { dx: r.left + r.width / 2 - cx, dy: r.top + r.height / 2 - cy };
    });
  }
  measure();
  window.addEventListener('resize', measure);
  document.fonts?.ready.then(measure);

  let visible = false;
  let contextLost = false;
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? false;
    },
    { rootMargin: '100px' },
  );
  io.observe(sec);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    document.documentElement.classList.add('nogl');
  };
  const onContextRestored = () => {
    contextLost = false;
    document.documentElement.classList.remove('nogl');
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  const tq = new THREE.Quaternion();
  let lastPlaced = -1;

  const ctrl: FinaleController = {
    totalBlocks: NB,
    warm: () => {
      if (!isSoftwareGl && !contextLost) {
        renderer.compile(scene, cam);
      }
    },
    tick: (sy: number, now: number) => {
      if (!visible || contextLost) return null;
      const vh = window.innerHeight;
      const top = sec.offsetTop;
      const h = Math.max(1, sec.offsetHeight - vh);
      const p = clamp((sy - top) / h);
      sec.dataset.progress = p.toFixed(3);

      // Burst kinetic words outward & fade
      const q = smooth(0, 0.3, p);
      const wordOpacity = String(1 - smooth(0.22, 0.34, p));
      kws.forEach((w, i) => {
        const k = kwPos[i] || { dx: 0, dy: 0 };
        const spScale = 1 + q * 3.2;
        w.style.transform = `translate(${k.dx * (spScale - 1) * 1.15}px,${k.dy * (spScale - 1) * 0.9}px) scale(${1 + q * 1.9})`;
        w.style.opacity = wordOpacity;
      });

      // Assemble 58 house & garden pieces
      let placed = 0;
      for (const pc of pieces) {
        const st = computePieceAssembly(p, pc.delay);
        pc.m.position.set(
          lerp(pc.p0.x, pc.t.px, st.xzEase),
          lerp(pc.p0.y, pc.t.py, st.yEase) + st.bounce,
          lerp(pc.p0.z, pc.t.pz, st.xzEase),
        );
        tq.copy(pc.q0).slerp(pc.qT, eo(Math.min(1, st.t * 1.15)));
        pc.m.quaternion.copy(tq);
        pc.m.visible = st.visible;
        if (st.placed) placed++;
      }
      if (placed !== lastPlaced) {
        fcount.textContent = `${String(placed).padStart(2, '0')} / ${NB} blocks placed`;
        lastPlaced = placed;
      }

      fend.style.opacity = String(smooth(0.6, 0.66, p) * (1 - smooth(0.73, 0.77, p)));
      fend.style.transform = `translateY(${(1 - smooth(0.62, 0.72, p)) * 30}px)`;

      // Orbiting storm
      const sIn = lerp(0.22, 1, smooth(0.05, 0.42, p));
      const spin = p * 5.5 + now * 0.00008;
      const rush = smooth(0.72, 0.86, p);
      for (const item of sp) {
        const sc = item.s * smooth(item.d * 0.5, item.d * 0.5 + 0.5, sIn) * (1 + rush * 0.6);
        const ang = item.a + spin * item.w * 2.2 + rush * item.w * 6;
        const rr = item.r * (1 - rush * 0.35);
        dm.position.set(
          Math.cos(ang) * rr,
          item.y + Math.sin(ang * 2 + item.d * 6) * 0.4,
          Math.sin(ang) * rr,
        );
        dm.rotation.set(item.rx + now * 0.0004 * item.rs, item.ry + spin * item.rs, 0);
        dm.scale.setScalar(Math.max(0.0001, sc));
        dm.updateMatrix();
        storm[item.m].setMatrixAt(item.k, dm.matrix);
      }
      storm.forEach((im) => {
        im.instanceMatrix.needsUpdate = true;
      });

      // Glowing neon orange & lilac halo
      const hs = lerp(0.42, 1, eo(smooth(0.1, 0.62, p))) * (1 + rush * 0.25);
      halo.scale.setScalar(hs);
      halo.visible = true;
      const h1Int = lerp(0.35, 1, smooth(0.1, 0.4, p));
      const h2Int = lerp(0.25, 1, smooth(0.15, 0.5, p));
      if (useBloom) {
        h1Mat.color.setRGB(2.2, 0.78, 0.3).multiplyScalar(h1Int);
        h2Mat.color.setRGB(1.2, 1.0, 2.0).multiplyScalar(h2Int);
      } else {
        h1Mat.color.setHex(PALETTE.orange).multiplyScalar(lerp(0.55, 1.05, h1Int));
        h2Mat.color.setHex(PALETTE.lilac).multiplyScalar(lerp(0.5, 1.05, h2Int));
        if (h1GlowMat) h1GlowMat.opacity = 0.26 * h1Int;
        if (h2GlowMat) h2GlowMat.opacity = 0.22 * h2Int;
      }
      halo.quaternion.copy(cam.quaternion);
      h2.rotation.z = now * 0.0002;

      // Orange circle flood transitioning into the footer
      const fl = smooth(0.765, 0.83, p);
      flood.style.clipPath = `circle(${fl * 120}% at 50% 46%)`;

      // Camera orbit
      const ang = lerp(-0.95, 0.62, eo(p)) + Math.sin(now * 0.0002) * 0.03;
      const rad = lerp(21, 17, p) * (cam.aspect < 1 ? 1.5 : 1);
      const hgt = lerp(11, 5.2, smooth(0, 1, p));
      cam.position.set(
        Math.sin(ang) * rad * (1 - rush * 0.25),
        hgt,
        Math.cos(ang) * rad * (1 - rush * 0.25),
      );
      cam.lookAt(0, lerp(3.4, 2.4, p) - (cam.aspect < 1 ? 1.6 : 0), 0);

      if (comp) comp.render();
      else renderer.render(scene, cam);
      return renderer.getContext();
    },
    dispose: () => {
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('resize', measure);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      bloom?.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      smat.dispose();
      h1Geo.dispose();
      h1Mat.dispose();
      h2Geo.dispose();
      h2Mat.dispose();
      h1GlowGeo?.dispose();
      h1GlowMat?.dispose();
      h2GlowGeo?.dispose();
      h2GlowMat?.dispose();
      env.dispose();
      disposeToyMaterials(mats);
      renderer.dispose();
    },
  };

  (window as unknown as Record<string, unknown>).__fin = {
    totalBlocks: NB,
    stormCount: NS,
    get vis() {
      return visible;
    },
  };
  return ctrl;
}
