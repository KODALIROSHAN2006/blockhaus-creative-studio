import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import {
  BR,
  COL,
  MASS,
  MAT_MIX,
  SHAPE_MIX,
  createToyMaterials,
  disposeToyMaterials,
  type ToyGeoMap,
} from '../three/toyKit';
import {
  PALETTE,
  clamp,
  computeBurstImpulse,
  createRng,
  lerp,
  type ToyMat,
  type ToyShape,
} from '../utils/math';

interface ToyBody {
  mesh: THREE.Mesh;
  shape: ToyShape;
  mat: ToyMat;
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  w: THREE.Vector3;
  im: number;
  br: number;
  cols: Array<[number, number, number, number]>;
  wc: THREE.Vector3[];
}

export interface HeroController {
  ready: boolean;
  bodyCount: number;
  burst: (at?: THREE.Vector3) => void;
  settle: (steps?: number) => void;
  warm: () => void;
  tick: (now: number) => WebGLRenderingContext | WebGL2RenderingContext | null;
  dispose: () => void;
}

export interface HeroOptions {
  geo: ToyGeoMap;
  phone: boolean;
  isSoftwareGl: boolean;
  autostart?: boolean;
}

export function initHero(opts: HeroOptions): HeroController {
  const { geo, phone, isSoftwareGl, autostart = false } = opts;
  const canvas = document.querySelector<HTMLCanvasElement>('#heroCanvas');
  const win = document.querySelector<HTMLElement>('#win');
  if (!canvas || !win) {
    throw new Error('Missing #heroCanvas or #win');
  }

  const useShadows = !phone && !isSoftwareGl;
  const useGtao = !phone && !isSoftwareGl;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = useShadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x16161a);
  scene.fog = new THREE.Fog(0x131316, 8.5, 17);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRoom = new RoomEnvironment();
  const env = pmrem.fromScene(envRoom, 0.035).texture;
  envRoom.dispose();
  pmrem.dispose();

  const mats = createToyMaterials(env);
  const cam = new THREE.PerspectiveCamera(30, 2, 0.1, 80);
  cam.position.set(0, 0, 9.4);

  const key = new THREE.DirectionalLight(0xfff3e6, 2.4);
  key.position.set(-6, 9, 10);
  key.castShadow = useShadows;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -13,
    right: 13,
    top: 10,
    bottom: -10,
    near: 1,
    far: 40,
  });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xffb48a, 1.1);
  rim.position.set(8, -2, -6);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xdcd6ff, 0x1a1410, 0.22));

  const N = phone ? 34 : 62;
  const bodies: ToyBody[] = [];
  const rnd = createRng(7);

  for (let i = 0; i < N; i++) {
    const shape = SHAPE_MIX[i % SHAPE_MIX.length];
    const matName = MAT_MIX[Math.floor(rnd() * MAT_MIX.length)];
    const mesh = new THREE.Mesh(geo[shape], mats[matName]);
    mesh.castShadow = useShadows;
    mesh.receiveShadow = useShadows;
    const cols = COL[shape];
    const b: ToyBody = {
      mesh,
      shape,
      mat: matName,
      p: new THREE.Vector3((rnd() - 0.5) * 10, (rnd() - 0.5) * 6, (rnd() - 0.5) * 3),
      v: new THREE.Vector3(),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
      w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5),
      im: 1 / MASS[shape],
      br: BR[shape],
      cols,
      wc: cols.map(() => new THREE.Vector3()),
    };
    // Loader entrance: start far above and fall in
    b.p.y += 14 + rnd() * 10;
    scene.add(mesh);
    bodies.push(b);
  }

  // Kinematic cursor sphere
  const cur = {
    p: new THREE.Vector3(0, 0, 50),
    prev: new THREE.Vector3(0, 0, 50),
    v: new THREE.Vector3(),
    r: 1.0,
    on: false,
    down: false,
    dn: { x: 0, y: 0, t: 0 },
  };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.9);
  const tmpV = new THREE.Vector3();

  function setCursor(e: PointerEvent): void {
    const r = canvas!.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    ndc.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, cam);
    if (ray.ray.intersectPlane(plane, tmpV)) {
      cur.p.copy(tmpV);
    }
  }

  let flash = 0;
  function burst(at: THREE.Vector3 = new THREE.Vector3(0, 0, 0)): void {
    const origin = at.clone();
    origin.z = 0;
    for (const b of bodies) {
      tmpV.subVectors(b.p, origin);
      const d = tmpV.length() + 0.001;
      const f = computeBurstImpulse(d - 0.001, b.im);
      b.v.addScaledVector(tmpV.multiplyScalar(1 / d), f);
      b.v.z += (Math.random() - 0.2) * f * 0.5;
      b.w.x += (Math.random() - 0.5) * 9;
      b.w.y += (Math.random() - 0.5) * 9;
      b.w.z += (Math.random() - 0.5) * 9;
    }
    flash = 1;
    win!.dataset.burst = String((Number(win!.dataset.burst || 0) || 0) + 1);
  }

  const onPointerMove = (e: PointerEvent) => {
    setCursor(e);
    if (!cur.on) {
      cur.prev.copy(cur.p);
      cur.on = true;
    }
  };
  const onPointerLeave = () => {
    cur.on = false;
    cur.p.set(0, 0, 50);
    cur.prev.copy(cur.p);
  };
  const onPointerDown = (e: PointerEvent) => {
    setCursor(e);
    cur.down = true;
    cur.dn = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (!cur.on) {
      cur.prev.copy(cur.p);
      cur.on = e.pointerType === 'mouse';
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    cur.down = false;
    const d = Math.hypot(e.clientX - cur.dn.x, e.clientY - cur.dn.y);
    if (d < 8 && performance.now() - cur.dn.t < 400) {
      burst(cur.p);
    }
    if (e.pointerType !== 'mouse') {
      cur.on = false;
      cur.p.set(0, 0, 50);
      cur.prev.copy(cur.p);
    }
  };

  win.addEventListener('pointermove', onPointerMove);
  win.addEventListener('pointerleave', onPointerLeave);
  win.addEventListener('pointerdown', onPointerDown);
  win.addEventListener('pointerup', onPointerUp);

  // Pre-allocated solver scratch vectors (zero GC per frame)
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const n = new THREE.Vector3();
  const ra = new THREE.Vector3();
  const rb = new THREE.Vector3();
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const rel = new THREE.Vector3();
  const J = new THREE.Vector3();
  const t3 = new THREE.Vector3();
  const dq = new THREE.Quaternion();

  let aspect = 2;

  function step(dt: number): void {
    const kx = 0.9 / Math.max(1, aspect * 0.95);
    const ky = 1.6;
    const kz = 3.2;
    const damp = Math.exp(-1.6 * dt);
    const wd = Math.exp(-1.2 * dt);

    for (const b of bodies) {
      // Anisotropic spring back to origin so pile stretches to fill wide window
      b.v.x -= b.p.x * kx * dt * 2.2;
      b.v.y -= b.p.y * ky * dt * 2.2;
      b.v.z -= b.p.z * kz * dt * 2.2;
      // Slow churn keeps pile alive
      b.v.x += -b.p.y * 0.06 * dt;
      b.v.y += b.p.x * 0.05 * dt;
      b.v.multiplyScalar(damp);
      b.w.multiplyScalar(wd);
      b.p.addScaledVector(b.v, dt);

      dq.set(b.w.x * dt * 0.5, b.w.y * dt * 0.5, b.w.z * dt * 0.5, 0).multiply(b.q);
      b.q.x += dq.x;
      b.q.y += dq.y;
      b.q.z += dq.z;
      b.q.w += dq.w;
      b.q.normalize();

      for (let k = 0; k < b.cols.length; k++) {
        const c = b.cols[k];
        b.wc[k].set(c[0], c[1], c[2]).applyQuaternion(b.q).add(b.p);
      }
    }

    // Compound sphere-sphere collision pairs
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        const dx = b.p.x - a.p.x;
        const dy = b.p.y - a.p.y;
        const dz = b.p.z - a.p.z;
        const rr = a.br + b.br;
        if (dx * dx + dy * dy + dz * dz > rr * rr) continue;

        for (let ka = 0; ka < a.cols.length; ka++) {
          for (let kb = 0; kb < b.cols.length; kb++) {
            A.copy(a.wc[ka]);
            B.copy(b.wc[kb]);
            const R = a.cols[ka][3] + b.cols[kb][3];
            n.subVectors(B, A);
            const d = n.length();
            if (d >= R || d < 1e-5) continue;

            n.multiplyScalar(1 / d);
            const pen = R - d;
            const sum = a.im + b.im;
            const corr = (pen * 0.55) / sum;
            a.p.addScaledVector(n, -corr * a.im);
            b.p.addScaledVector(n, corr * b.im);
            for (const w of a.wc) w.addScaledVector(n, -corr * a.im);
            for (const w of b.wc) w.addScaledVector(n, corr * b.im);

            // Contact impulse with restitution 0.25 and Coulomb friction 0.35
            t3.copy(A).addScaledVector(n, a.cols[ka][3]);
            ra.subVectors(t3, a.p);
            rb.subVectors(t3, b.p);
            va.crossVectors(a.w, ra).add(a.v);
            vb.crossVectors(b.w, rb).add(b.v);
            rel.subVectors(vb, va);
            const vn = rel.dot(n);
            if (vn < 0) {
              const jn = (-(1 + 0.25) * vn) / sum;
              J.copy(n).multiplyScalar(jn);
              rel.addScaledVector(n, -vn);
              const vt = rel.length();
              if (vt > 1e-4) {
                J.addScaledVector(rel, -Math.min(0.35 * jn, vt / sum) / vt);
              }
              a.v.addScaledVector(J, -a.im);
              b.v.addScaledVector(J, b.im);
              t3.crossVectors(ra, J);
              a.w.addScaledVector(t3, -a.im * 1.6);
              t3.crossVectors(rb, J);
              b.w.addScaledVector(t3, b.im * 1.6);
            }
          }
        }
      }
    }

    // Kinematic cursor sphere push (at most one collider per body)
    if (cur.on) {
      const cr = cur.r * (cur.down ? 1.3 : 1);
      for (const b of bodies) {
        for (let k = 0; k < b.cols.length; k++) {
          n.subVectors(b.wc[k], cur.p);
          const d = n.length();
          const R = cr + b.cols[k][3];
          if (d >= R || d < 1e-5) continue;
          n.multiplyScalar(1 / d);
          b.p.addScaledVector(n, (R - d) * 0.35);
          const push = Math.max(0, cur.v.dot(n)) * 0.35 + 1.0;
          b.v.addScaledVector(n, push * 0.5);
          b.v.addScaledVector(cur.v, 0.025);
          ra.subVectors(b.wc[k], b.p);
          t3.crossVectors(ra, n);
          b.w.addScaledVector(t3, push * 0.5);
          break;
        }
      }
    }
  }

  let comp: EffectComposer | null = null;
  let gtao: GTAOPass | null = null;
  let rt: THREE.WebGLRenderTarget | null = null;

  if (useGtao) {
    try {
      rt = new THREE.WebGLRenderTarget(2, 2, { samples: 4, type: THREE.HalfFloatType });
      comp = new EffectComposer(renderer, rt);
      comp.addPass(new RenderPass(scene, cam));
      gtao = new GTAOPass(scene, cam, 2, 2);
      gtao.updateGtaoMaterial({
        radius: 0.55,
        distanceExponent: 1.6,
        thickness: 0.8,
        scale: 1,
        samples: 24,
        distanceFallOff: 0.6,
        screenSpaceRadius: false,
      });
      gtao.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 8,
        rings: 2,
        samples: 24,
      });
      gtao.blendIntensity = 0.9;
      comp.addPass(gtao);
      comp.addPass(new OutputPass());
    } catch (e) {
      console.warn('gtao off', e);
      comp = null;
    }
  }

  function resize(): void {
    const r = win!.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width));
    const h = Math.max(2, Math.round(r.height));
    renderer.setSize(w, h, false);
    aspect = w / h;
    cam.aspect = aspect;
    cam.fov = aspect < 1 ? 50 : 30;
    cam.updateProjectionMatrix();
    if (comp) {
      comp.setPixelRatio(renderer.getPixelRatio());
      comp.setSize(w, h);
    }
  }
  resize();
  window.addEventListener('resize', resize);

  let visible = true;
  let contextLost = false;
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? false;
    },
    { rootMargin: '80px' },
  );
  io.observe(win);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    win.classList.remove('live');
  };
  const onContextRestored = () => {
    contextLost = false;
    win.classList.add('live');
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  function syncMeshes(): void {
    for (const b of bodies) {
      b.mesh.position.copy(b.p);
      b.mesh.quaternion.copy(b.q);
    }
  }

  function settle(steps = 200): void {
    for (let i = 0; i < steps; i++) {
      step(1 / 60);
    }
    syncMeshes();
  }

  // On autostart or software GL, pre-settle partially so the toys overflow the frame cleanly
  if (autostart) {
    settle(220);
  }

  const orangeColor = mats.orange.color;
  const oc = new THREE.Color(PALETTE.orange);
  const lc = new THREE.Color(PALETTE.lime);
  let last = performance.now();

  const renderFrame = () => {
    if (comp) comp.render();
    else renderer.render(scene, cam);
  };

  win.dataset.bodies = String(N);

  const ctrl: HeroController = {
    ready: true,
    bodyCount: N,
    burst,
    settle,
    warm: () => {
      if (contextLost) return;
      for (let i = 0; i < 3; i++) step(1 / 60);
      syncMeshes();
      if (!isSoftwareGl) renderFrame();
    },
    tick: (now: number) => {
      if (!visible || contextLost) {
        last = now;
        return null;
      }
      const rawDt = (now - last) / 1000;
      const dt = Math.min(isSoftwareGl ? 0.08 : 0.05, Math.max(0.001, rawDt));
      last = now;

      cur.v.subVectors(cur.p, cur.prev).multiplyScalar(1 / Math.max(dt, 0.001));
      cur.v.clampLength(0, 40);
      cur.prev.copy(cur.p);

      const sub = 3;
      for (let i = 0; i < sub; i++) step(dt / sub);
      syncMeshes();

      if (flash > 0) {
        flash = Math.max(0, flash - dt * 1.4);
        orangeColor.copy(oc).lerp(lc, Math.sin(flash * Math.PI));
        win.dataset.flash = flash.toFixed(2);
      } else if (win.dataset.flash && win.dataset.flash !== '0') {
        orangeColor.copy(oc);
        win.dataset.flash = '0';
      }

      const tx = cur.on ? clamp(cur.p.x / 6, -1, 1) * 0.45 : 0;
      const ty = cur.on ? clamp(cur.p.y / 4, -1, 1) * 0.3 : 0;
      cam.position.x = lerp(cam.position.x, tx, isSoftwareGl ? 0.25 : 0.04);
      cam.position.y = lerp(cam.position.y, ty, isSoftwareGl ? 0.25 : 0.04);
      cam.lookAt(0, 0, 0);

      renderFrame();
      return renderer.getContext();
    },
    dispose: () => {
      io.disconnect();
      window.removeEventListener('resize', resize);
      win.removeEventListener('pointermove', onPointerMove);
      win.removeEventListener('pointerleave', onPointerLeave);
      win.removeEventListener('pointerdown', onPointerDown);
      win.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      gtao?.dispose();
      rt?.dispose();
      env.dispose();
      disposeToyMaterials(mats);
      renderer.dispose();
    },
  };

  (window as unknown as Record<string, unknown>).__hero = ctrl;
  return ctrl;
}
