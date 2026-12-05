export type ToyShape = 'cube' | 'brick' | 'ring' | 'capsule' | 'pebble';
export type ToyMat = 'orange' | 'bone' | 'graphite' | 'black' | 'lilac';

export const PALETTE = {
  orange: 0xff5a1f,
  bone: 0xe8e3d9,
  graphite: 0x5e5e63,
  black: 0x0c0c0d,
  lilac: 0xb8a6ff,
  lime: 0xd4ff3a,
} as const;

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const eo = (t: number): number => 1 - Math.pow(1 - t, 3);

/** Lehmer PRNG matching the deterministic scene seed generator. */
export function createRng(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/** Converts an integer (0–99) into capitalized English words (e.g. 58 -> "Fifty-eight"). */
export function numWord(n: number): string {
  const ones = [
    'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  if (n < 20) return ones[n] ?? String(n);
  const t = Math.floor(n / 10);
  const o = n % 10;
  return tens[t] + (o ? '-' + ones[o].toLowerCase() : '');
}

/** Computes the next-quarter booking line from a given date. */
export function computeBookingLine(date: Date): string {
  const q = Math.floor(date.getMonth() / 3) + 2;
  const qy = date.getFullYear() + (q > 4 ? 1 : 0);
  const quarter = q > 4 ? 1 : q;
  return `Now booking Q${quarter} ’${String(qy).slice(2)} · 3 seats left`;
}

/** Validates a basic email format for newsletter subscriptions. */
export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/** Builds the SVG path string cutting the bottom-left inverted-radius notch into the hero window. */
export function buildNotchPath(
  width: number,
  height: number,
  tabWidth: number,
  tabHeight: number,
  radius: number,
): string {
  const W = Math.max(radius * 2, width);
  const H = Math.max(radius * 2, height);
  const tw = Math.max(radius * 2, Math.min(W - 80, tabWidth));
  const th = Math.max(radius * 2, Math.min(H - 80, tabHeight));
  const r = radius;
  return (
    `M${r},0 H${W - r} A${r},${r} 0 0 1 ${W},${r} ` +
    `V${H - r} A${r},${r} 0 0 1 ${W - r},${H} ` +
    `H${tw + r} A${r},${r} 0 0 1 ${tw},${H - r} ` +
    `V${H - th + r} A${r},${r} 0 0 0 ${tw - r},${H - th} ` +
    `H${r} A${r},${r} 0 0 1 0,${H - th - r} ` +
    `V${r} A${r},${r} 0 0 1 ${r},0 Z`
  );
}

export interface HouseTarget {
  shape: ToyShape;
  mat: ToyMat;
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
}

/** Generates the exact 58-piece gabled toy house + garden targets. */
export function buildHouseTargets(): HouseTarget[] {
  const U = 1.2;
  const T: HouseTarget[] = [];
  const put = (
    shape: ToyShape,
    mat: ToyMat,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    T.push({ shape, mat, px: x * U, py: y * U + 0.58, pz: z * U, rx, ry, rz });
  };
  const wallMat = (x: number, y: number, z: number): ToyMat =>
    (x + y + z) % 3 === 0 ? 'graphite' : (x * 7 + y * 3 + z) % 5 === 0 ? 'black' : 'bone';

  // Three wall courses with door gap and two round orange ring windows
  for (let y = 0; y < 3; y++) {
    for (let x = -2; x <= 2; x++) {
      for (const z of [-1, 1]) {
        if (z === 1 && x === 0 && y < 2) continue; // door gap
        if (z === 1 && Math.abs(x) === 1 && y === 1) {
          put('ring', 'orange', x, y, z + 0.02);
          continue;
        }
        put('cube', wallMat(x + 2, y, z + 1), x, y, z);
      }
    }
    for (const x of [-2, 2]) {
      put('cube', wallMat(x + 2, y, 0), x, y, 0);
    }
  }

  // Gable roof: two tilted rows of brick-cube-brick per slope
  const putW = (
    shape: ToyShape,
    mat: ToyMat,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    T.push({ shape, mat, px: x, py: y, pz: z, rx, ry, rz });
  };

  for (const sd of [-1, 1]) {
    const Ez = sd * 1.95;
    const Ey = 3 * U + 0.1;
    const Rz = sd * 0.12;
    const Ry = 3 * U + 1.75;
    const nz = sd * (Ry - Ey);
    const ny = Math.abs(Ez - Rz);
    const nl = Math.hypot(nz, ny);
    const ang = sd * Math.atan2(Math.abs(nz), ny);
    for (const [f, row] of [
      [0.24, 0],
      [0.74, 1],
    ] as const) {
      const cz = lerp(Ez, Rz, f) + (nz / nl) * 0.5;
      const cy = lerp(Ey, Ry, f) + (ny / nl) * 0.5;
      const m1: ToyMat = (row + (sd > 0 ? 1 : 0)) % 2 ? 'black' : 'orange';
      const m2: ToyMat = m1 === 'orange' ? 'black' : 'orange';
      const shift = row ? 0.3 : 0;
      putW('brick', m1, -1.5 * U + shift, cy, cz, ang);
      putW('cube', m2, shift, cy, cz, ang);
      putW('brick', m1, 1.5 * U + shift, cy, cz, ang);
    }
  }

  // Capsule ridge, lilac chimney, orange weathervane ring
  putW('capsule', 'bone', -1.3, 3 * U + 2.12, 0, 0, 0, Math.PI / 2);
  putW('capsule', 'bone', 1.3, 3 * U + 2.12, 0, 0, 0, Math.PI / 2);
  putW('capsule', 'lilac', 1.75, 3 * U + 2.15, -1.05);
  putW('ring', 'orange', 0, 3 * U + 3.05, 0, 0, Math.PI / 2, 0);

  // Eight-piece garden around the house
  const garden: Array<[ToyShape, ToyMat, number, number, number, number?, number?, number?]> = [
    ['pebble', 'lilac', -4.2, -0.05, 2.2],
    ['pebble', 'bone', -3.4, -0.05, 3.1],
    ['ring', 'lilac', 3.8, -0.25, 2.4, Math.PI / 2],
    ['pebble', 'graphite', 4.4, -0.05, 0.2],
    ['capsule', 'orange', -3.8, -0.1, -1.8, 0, 0, Math.PI / 2],
    ['ring', 'bone', 3.2, -0.25, -2.6, Math.PI / 2],
    ['pebble', 'orange', 2.4, -0.05, 3.6],
    ['cube', 'lilac', -2.7, 0, 3.4, 0, 0.5, 0],
  ];
  for (const g of garden) {
    put(g[0], g[1], g[2], g[3], g[4], g[5] ?? 0, g[6] ?? 0, g[7] ?? 0);
  }
  return T;
}

/** Computes assembly progress (0..1) and bounce offset for a single finale house piece. */
export function computePieceAssembly(
  scrollProgress: number,
  delay: number,
): { t: number; xzEase: number; yEase: number; bounce: number; visible: boolean; placed: boolean } {
  const a = smooth(0.06, 0.58, scrollProgress);
  const rawT = clamp((a - delay * 0.78) / 0.22);
  const t = rawT >= 1 - 1e-6 ? 1 : rawT;
  const yEase = t < 1 ? t * t : 1;
  const bounce = t > 0.78 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.35 * (1 - t) * 4 : 0;
  return {
    t,
    xzEase: eo(t),
    yEase,
    bounce,
    visible: t > 0,
    placed: t >= 1,
  };
}

export interface ReelLayoutInput {
  scrollY: number;
  sectionTop: number;
  sectionHeight: number;
  vw: number;
  vh: number;
  gutter: number;
  leftWordWidth: number;
  rightWordWidth: number;
  wordHeight: number;
}

export interface ReelLayoutOutput {
  p: number;
  e: number;
  k: number;
  cw: number;
  ch: number;
  cy: number;
  radius: number;
  x0: number;
  y0: number;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  wordScale: number;
  ticksOpacity: number;
  metaOpacity: number;
}

/** Pure scroll-scrubbed layout computation for the expanding Showreel section. */
export function computeReelLayout(input: ReelLayoutInput): ReelLayoutOutput {
  const { scrollY, sectionTop, sectionHeight, vw, vh, gutter, leftWordWidth, rightWordWidth, wordHeight } = input;
  const h = Math.max(1, sectionHeight - vh);
  const p = clamp((scrollY - sectionTop + vh * 0.35) / (h + vh * 0.35));
  const phone = vw < 760;
  const e = eo(smooth(0.0, 0.62, p));
  const w0 = phone ? vw * 0.42 : Math.min(vw * 0.24, 360);
  const h0 = w0 * (phone ? 1.25 : 0.62);
  const w1 = vw - gutter * 2;
  const h1 = phone ? vh * 0.72 : vh - 120 - 72;
  const cw = lerp(w0, w1, e);
  const ch = lerp(h0, h1, e);
  const cy = lerp(0, phone ? 0 : 12, e);
  const radius = lerp(phone ? 18 : 26, phone ? 14 : 20, e);

  const fs = wordHeight || 150;
  const x0c = (vw - cw) / 2;
  const pad = phone ? 18 : 40;
  const gap = phone ? 0 : 26;
  const lxA = phone ? vw / 2 - leftWordWidth / 2 : x0c - gap - leftWordWidth;
  const lyA = phone ? -ch / 2 - fs * 0.5 : 0;
  const rxA = phone ? vw / 2 - rightWordWidth / 2 : x0c + cw + gap;
  const ryA = phone ? ch / 2 + fs * 0.5 : 0;
  const lxB = x0c + pad;
  const lyB = -ch / 2 + fs * 0.5 + pad * 0.4;
  const rxB = x0c + cw - pad - rightWordWidth;
  const ryB = ch / 2 - fs * 0.5 - pad * 0.5;
  const k = eo(smooth(0.08, 0.62, p));
  const wordScale = phone ? 1 : lerp(0.78, 1, k);

  return {
    p,
    e,
    k,
    cw,
    ch,
    cy,
    radius,
    x0: x0c,
    y0: (vh - ch) / 2 + cy,
    lx: lerp(lxA, lxB, k),
    ly: cy + lerp(lyA, lyB, k),
    rx: lerp(rxA, rxB, k),
    ry: cy + lerp(ryA, ryB, k),
    wordScale,
    ticksOpacity: smooth(0.5, 0.7, p),
    metaOpacity: smooth(0.55, 0.75, p),
  };
}

/** Pure radial burst impulse magnitude matching the hero toybox click scatter. */
export function computeBurstImpulse(distance: number, inverseMass: number): number {
  return 13 * Math.exp(-(distance + 0.001) / 3.2) * inverseMass;
}
