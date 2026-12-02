import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorldColliders,
  computeHorizontalMoveVector,
  getGalleryTierInfo,
  getSurfaceTypeAt,
  getZoneLabelAt,
  groundHeightAt,
  LANDMARKS,
  normalizeControlCode,
  PLAYER_RADIUS,
  resolvePlayerPosition,
  riverSignedDistance,
  STAGE_HEIGHT,
} from './terrainMath';

test('stage platform and plaza elevations match reference proportions', () => {
  assert.equal(groundHeightAt(0, 0), STAGE_HEIGHT);
  assert.equal(getSurfaceTypeAt(0, 0), 'stage');

  // Plaza in front of stage is flat at 0.0m
  assert.equal(groundHeightAt(-4.8, -7.8), 0);
  assert.equal(getSurfaceTypeAt(-4.8, -7.8), 'paver');
});

test('amphitheater gallery tiers ascend monotonically from tier 1 to tier 5', () => {
  const heights: number[] = [];
  // Walk north (-Z) from stage center into the amphitheater arc
  for (const r of [11.8, 14.0, 16.2, 18.4, 20.8]) {
    const z = -1.5 - r;
    const info = getGalleryTierInfo(0, z);
    assert.equal(info.inside, true);
    heights.push(groundHeightAt(0, z));
  }
  for (let i = 1; i < heights.length; i++) {
    assert.ok(heights[i] > heights[i - 1], `Tier ${i + 1} should be higher than tier ${i}`);
  }
  assert.ok(Math.abs(heights[4] - 2.4) < 0.01);
});

test('Padma embankment slopes downward from promenade to riverbank', () => {
  // Choose points along the river normal from (0, 13.2)
  const promY = groundHeightAt(0, 13.2);
  const midSlopeY = groundHeightAt(2.8, 19.6);
  const bankY = groundHeightAt(5.6, 26.0);

  assert.equal(promY, 0.12);
  assert.ok(midSlopeY < promY, 'Embankment mid-slope must be lower than promenade');
  assert.ok(bankY < midSlopeY, 'Lower riverbank must be lower than mid-slope');
  assert.equal(getSurfaceTypeAt(0, 13.2), 'promenade');
  assert.equal(getSurfaceTypeAt(2.8, 19.6), 'embankment');
});

test('spawn plaza and all landmarks are collision-free and safe', () => {
  const colliders = buildWorldColliders();
  for (const lm of LANDMARKS) {
    const resolved = resolvePlayerPosition(lm.x, lm.z, colliders);
    assert.ok(
      Math.hypot(resolved.x - lm.x, resolved.z - lm.z) < 0.05,
      `Landmark ${lm.id} should not intersect colliders`,
    );
    assert.ok(Number.isFinite(groundHeightAt(lm.x, lm.z)));
    assert.ok(getZoneLabelAt(lm.x, lm.z).length > 0);
  }
});

test('player collision pushes cleanly out of colonnade pillars and stops at Padma shoreline', () => {
  const colliders = buildWorldColliders();
  const pillar = colliders.circles.find((c) => c.kind === 'pillar');
  assert.ok(pillar, 'Expected at least one colonnade pillar collider');

  const pushed = resolvePlayerPosition(pillar.x + 0.05, pillar.z, colliders);
  const dist = Math.hypot(pushed.x - pillar.x, pushed.z - pillar.z);
  assert.ok(dist >= pillar.radius + PLAYER_RADIUS - 0.001);

  // Walking deep into the Padma river clamps cleanly at the shallow shoreline
  const riverAttempt = resolvePlayerPosition(20, 55, colliders);
  assert.ok(riverSignedDistance(riverAttempt.x, riverAttempt.z) <= 17.501);
});

test('all landmarks face their intended scenic directions', () => {
  const forwardOf = (yaw: number) => ({
    fx: -Math.sin(yaw),
    fz: -Math.cos(yaw),
  });

  const plaza = LANDMARKS.find((l) => l.id === 'plaza')!;
  const pf = forwardOf(plaza.yaw);
  assert.ok(pf.fx > 0.3 && pf.fz > 0.6, 'Stage Plaza should face SSE toward stage and river');

  const stage = LANDMARKS.find((l) => l.id === 'stage')!;
  const sf = forwardOf(stage.yaw);
  assert.ok(sf.fz < -0.7, 'Main Stage should face North across stage toward amphitheater gallery');

  const gallery = LANDMARKS.find((l) => l.id === 'gallery')!;
  const gf = forwardOf(gallery.yaw);
  assert.ok(gf.fz > 0.9, 'Top Gallery must face South (+Z) down over gallery tiers and Padma River');

  const bank = LANDMARKS.find((l) => l.id === 'riverbank')!;
  const bf = forwardOf(bank.yaw);
  assert.ok(bf.fz > 0.6, 'Padma Bank must face South/riverward over embankment and boats');
});

test('ASDW control normalization and walk velocity vector math', () => {
  assert.equal(normalizeControlCode('KeyW', 'w'), 'KeyW');
  assert.equal(normalizeControlCode('Unidentified', 'a'), 'KeyA');
  assert.equal(normalizeControlCode('', 'D'), 'KeyD');
  assert.equal(normalizeControlCode('ShiftRight', 'Shift'), 'ShiftLeft');
  assert.equal(normalizeControlCode('KeyZ', 'z'), null);

  // Facing North (yaw = 0): W moves -Z, D moves +X, diagonal is normalized to 4.4 m/s
  const fwd = computeHorizontalMoveVector(0, {
    forward: true,
    backward: false,
    left: false,
    right: false,
    sprint: false,
  });
  assert.equal(fwd.moving, true);
  assert.ok(Math.abs(fwd.vx) < 1e-6 && Math.abs(fwd.vz + 4.4) < 1e-6);

  const diagSprint = computeHorizontalMoveVector(0, {
    forward: true,
    backward: false,
    left: false,
    right: true,
    sprint: true,
  });
  assert.ok(Math.abs(Math.hypot(diagSprint.vx, diagSprint.vz) - 7.4) < 1e-6);
});
