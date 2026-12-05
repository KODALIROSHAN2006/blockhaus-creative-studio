import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHouseTargets,
  buildNotchPath,
  clamp,
  computeBookingLine,
  computeBurstImpulse,
  computePieceAssembly,
  computeReelLayout,
  createRng,
  eo,
  isValidEmail,
  lerp,
  numWord,
  smooth,
} from './math';

test('math helpers clamp, lerp, smooth, and ease-out correctly', () => {
  assert.equal(clamp(-5, 0, 1), 0);
  assert.equal(clamp(0.4, 0, 1), 0.4);
  assert.equal(clamp(9, 0, 1), 1);
  assert.equal(lerp(10, 20, 0.25), 12.5);
  assert.equal(smooth(0.2, 0.8, 0.2), 0);
  assert.ok(Math.abs(smooth(0.2, 0.8, 0.5) - 0.5) < 1e-12);
  assert.equal(smooth(0.2, 0.8, 0.8), 1);
  assert.equal(eo(0), 0);
  assert.equal(eo(1), 1);
  assert.ok(eo(0.5) > 0.5);
});

test('createRng produces deterministic sequence matching Lehmer LCG', () => {
  const r1 = createRng(7);
  const r2 = createRng(7);
  for (let i = 0; i < 10; i++) {
    const a = r1();
    const b = r2();
    assert.equal(a, b);
    assert.ok(a >= 0 && a < 1);
  }
});

test('numWord converts 58 and edge numbers accurately', () => {
  assert.equal(numWord(0), 'Zero');
  assert.equal(numWord(14), 'Fourteen');
  assert.equal(numWord(20), 'Twenty');
  assert.equal(numWord(58), 'Fifty-eight');
  assert.equal(numWord(99), 'Ninety-nine');
});

test('computeBookingLine rolls to next quarter and wraps Q4 to Q1 next year', () => {
  assert.equal(computeBookingLine(new Date(2026, 0, 15)), 'Now booking Q2 ’26 · 3 seats left');
  assert.equal(computeBookingLine(new Date(2026, 5, 1)), 'Now booking Q3 ’26 · 3 seats left');
  assert.equal(computeBookingLine(new Date(2026, 8, 10)), 'Now booking Q4 ’26 · 3 seats left');
  assert.equal(computeBookingLine(new Date(2026, 11, 4)), 'Now booking Q1 ’27 · 3 seats left');
});

test('isValidEmail rejects empty/malformed inputs and accepts valid addresses', () => {
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('   '), false);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('a@b'), false);
  assert.equal(isValidEmail('hello@blockhaus.play'), true);
  assert.equal(isValidEmail('  studio+test@example.co.uk  '), true);
});

test('buildNotchPath builds a closed path with inverted corner arc around tab', () => {
  const path = buildNotchPath(1296, 708, 420, 140, 20);
  assert.ok(path.startsWith('M20,0 H1276'));
  assert.ok(path.includes('A20,20 0 0 0 400,568')); // inverted inner corner
  assert.ok(path.endsWith('Z'));
});

test('buildHouseTargets generates exactly 58 toy pieces with windows, chimney, weathervane, and door gap', () => {
  const targets = buildHouseTargets();
  assert.equal(targets.length, 58);

  const orangeRings = targets.filter((t) => t.shape === 'ring' && t.mat === 'orange');
  // 2 front round windows + 1 roof weathervane ring
  assert.equal(orangeRings.length, 3);

  const lilacChimney = targets.find((t) => t.shape === 'capsule' && t.mat === 'lilac');
  assert.ok(lilacChimney, 'expected a lilac capsule chimney');

  // Door gap: no wall cube at x = 0, z = 1.2 for y = 0 or y = 1
  const doorBlock = targets.find(
    (t) =>
      Math.abs(t.px) < 0.01 &&
      Math.abs(t.pz - 1.2) < 0.05 &&
      (Math.abs(t.py - 0.58) < 0.05 || Math.abs(t.py - 1.78) < 0.05),
  );
  assert.equal(doorBlock, undefined);
});

test('computePieceAssembly progresses cleanly from hidden to placed with bounce', () => {
  const start = computePieceAssembly(0, 0.5);
  assert.equal(start.visible, false);
  assert.equal(start.placed, false);

  const mid = computePieceAssembly(0.5, 0.5);
  assert.equal(mid.visible, true);

  const end = computePieceAssembly(0.65, 1.0);
  assert.equal(end.placed, true);
  assert.equal(end.yEase, 1);
  assert.equal(end.bounce, 0);
});

test('computeReelLayout expands card from thumbnail to full framed window on desktop and stacks words on phone', () => {
  const start = computeReelLayout({
    scrollY: 1000 - 900 * 0.35,
    sectionTop: 1000,
    sectionHeight: 2800,
    vw: 1440,
    vh: 900,
    gutter: 72,
    leftWordWidth: 400,
    rightWordWidth: 300,
    wordHeight: 170,
  });
  assert.ok(Math.abs(start.cw - 345.6) < 0.5);
  assert.equal(start.wordScale, 0.78);
  assert.ok(start.lx < start.x0);
  assert.ok(start.rx > start.x0 + start.cw);

  const full = computeReelLayout({
    scrollY: 1000 + 1800,
    sectionTop: 1000,
    sectionHeight: 2800,
    vw: 1440,
    vh: 900,
    gutter: 72,
    leftWordWidth: 400,
    rightWordWidth: 300,
    wordHeight: 170,
  });
  assert.equal(full.cw, 1296);
  assert.equal(full.ch, 708);
  assert.equal(full.wordScale, 1);
  assert.equal(full.ticksOpacity, 1);
  assert.equal(full.metaOpacity, 1);

  const phoneStart = computeReelLayout({
    scrollY: 500 - 844 * 0.35,
    sectionTop: 500,
    sectionHeight: 1850,
    vw: 390,
    vh: 844,
    gutter: 19.5,
    leftWordWidth: 160,
    rightWordWidth: 120,
    wordHeight: 68,
  });
  assert.ok(phoneStart.ly < 0, 'Show sits above the card on phone');
  assert.ok(phoneStart.ry > 0, 'reel sits below the card on phone');
});

test('computeBurstImpulse decays with distance and scales with inverse mass', () => {
  const near = computeBurstImpulse(0.5, 1);
  const far = computeBurstImpulse(6.0, 1);
  const heavy = computeBurstImpulse(0.5, 0.5);
  assert.ok(near > far);
  assert.ok(Math.abs(near / 2 - heavy) < 1e-6);
});
