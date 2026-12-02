export type SurfaceType =
  | 'stage'
  | 'mosaic'
  | 'paver'
  | 'promenade'
  | 'grass'
  | 'embankment'
  | 'sand'
  | 'water';

export type TimeOfDay = 'morning' | 'golden' | 'twilight';

export interface LandmarkPoint {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  kind: 'pillar' | 'tree' | 'cart';
}

export interface SegmentCollider {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
}

// Core architectural constants matching Lalon Shah Mukto Moncho, Rajshahi
export const STAGE_CENTER = { x: 0, z: 0 };
export const STAGE_RADIUS = 7.0;
export const STAGE_HEIGHT = 0.45;

export const COLONNADE_INNER_R = 7.85;
export const COLONNADE_OUTER_R = 9.75;
export const COLONNADE_INNER_ANGLES = [
  (26 * Math.PI) / 180,
  (68.6 * Math.PI) / 180,
  (111.4 * Math.PI) / 180,
  (154 * Math.PI) / 180,
];
export const COLONNADE_OUTER_ANGLES = [
  (14 * Math.PI) / 180,
  (44.4 * Math.PI) / 180,
  (74.8 * Math.PI) / 180,
  (105.2 * Math.PI) / 180,
  (135.6 * Math.PI) / 180,
  (166 * Math.PI) / 180,
];

export const GALLERY_CENTER = { x: 0, z: -1.5 };
export const GALLERY_START_ANGLE = -Math.PI * 0.86; // -154.8 deg (West wing)
export const GALLERY_END_ANGLE = -Math.PI * 0.14;   // -25.2 deg (East wing)
export const GALLERY_TIER_RADII = [10.8, 13.0, 15.2, 17.4, 19.6, 22.2];
export const GALLERY_TIER_STEP_H = 0.48; // 5 tiers -> top terrace at 2.40m

// Riverfront orientation (SSW facing Padma River; promenade runs SW -> NE diagonally)
export const RIVER_NX = 0.4;
export const RIVER_NZ = Math.sqrt(1 - 0.4 * 0.4); // ~0.916515
export const RIVER_ORIGIN_Z = 13.2;
export const WATER_LEVEL_Y = -2.45;

// Northwest Promenade Spine (from southern apex to NW city entrance)
export const NW_SPINE_START = { x: -1.0, z: 12.6 };
export const NW_SPINE_END = { x: -24.5, z: -12.5 };

export const PLAYER_EYE_HEIGHT = 1.68;
export const PLAYER_RADIUS = 0.42;

// World play bounds (generous outdoor exploration area)
export const WORLD_BOUNDS = {
  minX: -65,
  maxX: 85,
  minZ: -45,
  maxZ: 60,
};

export const LANDMARKS: LandmarkPoint[] = [
  {
    id: 'plaza',
    label: 'Stage Plaza',
    subtitle: 'Central Brick Paver Courtyard',
    x: -6.2,
    y: 0,
    z: -7.8,
    yaw: Math.atan2(-6.7, -10.3), // Facing SSE toward 8-point star stage, colonnade & Padma river
    pitch: -0.05,
  },
  {
    id: 'stage',
    label: 'Main Stage',
    subtitle: '8-Point Star Mosaic & Colonnade',
    x: 3.2,
    y: STAGE_HEIGHT,
    z: 4.0,
    yaw: Math.atan2(4.7, 16.0), // Looking NNW across star stage toward 5-tier gallery & rain tree
    pitch: 0.03,
  },
  {
    id: 'gallery',
    label: 'Top Gallery',
    subtitle: 'Upper Amphitheater Terrace',
    x: 0,
    y: GALLERY_TIER_STEP_H * 5,
    z: -22.2,
    yaw: Math.PI - 0.06, // Facing SSE down over mosaic tiers, stage, colonnade & Padma river
    pitch: -0.18,
  },
  {
    id: 'riverbank',
    label: 'Padma Bank',
    subtitle: 'Riverside Promenade & Boats',
    x: 19.5,
    y: 0.12,
    z: 5.5,
    yaw: Math.atan2(17.5, -22.5), // Looking SW/S over blue railing, embankment, moored Nouka boats & Padma River
    pitch: -0.09,
  },
  {
    id: 'nwgate',
    label: 'NW Gate',
    subtitle: 'Mural Wall & Brick Entrance',
    x: -20.5,
    y: 1.9,
    z: -8.2,
    yaw: -2.28, // Looking SE down striped walkway past mural wall toward stage & river
    pitch: -0.08,
  },
];

/**
 * Signed distance from the riverside promenade center line toward the Padma River.
 * Negative = inland (amphitheater/park), 0 = promenade center, Positive = embankment & river.
 */
export function riverSignedDistance(x: number, z: number): number {
  return x * RIVER_NX + (z - RIVER_ORIGIN_Z) * RIVER_NZ;
}

/**
 * Projects (x, z) onto the NW entrance promenade segment.
 * Returns { t (0..1), perpDist }.
 */
export function projectOntoNwPromenade(x: number, z: number): { t: number; perpDist: number } {
  const dx = NW_SPINE_END.x - NW_SPINE_START.x;
  const dz = NW_SPINE_END.z - NW_SPINE_START.z;
  const lenSq = dx * dx + dz * dz;
  const rawT = ((x - NW_SPINE_START.x) * dx + (z - NW_SPINE_START.z) * dz) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const px = NW_SPINE_START.x + t * dx;
  const pz = NW_SPINE_START.z + t * dz;
  const perpDist = Math.hypot(x - px, z - pz);
  return { t, perpDist };
}

/**
 * Checks whether (x, z) lies inside the semi-circular amphitheater gallery fan.
 */
export function getGalleryTierInfo(
  x: number,
  z: number,
): { inside: boolean; tier: number; r: number; theta: number } {
  const dx = x - GALLERY_CENTER.x;
  const dz = z - GALLERY_CENTER.z;
  const r = Math.hypot(dx, dz);
  const theta = Math.atan2(dz, dx);

  if (
    theta >= GALLERY_START_ANGLE &&
    theta <= GALLERY_END_ANGLE &&
    r >= GALLERY_TIER_RADII[0] &&
    r <= GALLERY_TIER_RADII[5]
  ) {
    let tier = 5;
    for (let i = 0; i < 5; i++) {
      if (r < GALLERY_TIER_RADII[i + 1]) {
        tier = i + 1;
        break;
      }
    }
    return { inside: true, tier, r, theta };
  }
  return { inside: false, tier: 0, r, theta };
}

/**
 * Deterministic walkable ground elevation at world coordinates (x, z).
 * Used for both geometry grounding and smooth first-person player traversal.
 */
export function groundHeightAt(x: number, z: number): number {
  const sRiver = riverSignedDistance(x, z);

  // 1. River, sandbar, embankment slope & riverside promenade
  if (sRiver > 1.7) {
    if (sRiver <= 12.7) {
      // Sloped concrete CC-block embankment from y=0.12 down to y=-2.10
      const u = (sRiver - 1.7) / 11.0;
      return 0.12 - u * 2.22;
    }
    if (sRiver <= 19.5) {
      // Gentle sandy floodplain bank descending toward Padma River
      const u = (sRiver - 12.7) / 6.8;
      return -2.10 - u * 0.50;
    }
    // Riverbed under water
    return -2.65;
  }

  // On the riverside promenade strip
  if (sRiver >= -1.6 && sRiver <= 1.7) {
    return 0.12;
  }

  // 2. Main Circular Stage
  const stageDist = Math.hypot(x - STAGE_CENTER.x, z - STAGE_CENTER.z);
  if (stageDist <= STAGE_RADIUS) {
    return STAGE_HEIGHT;
  }

  // 3. Curved Amphitheater Gallery Tiers (5 tiers + upper walkway)
  const gallery = getGalleryTierInfo(x, z);
  if (gallery.inside) {
    return gallery.tier * GALLERY_TIER_STEP_H;
  }

  // 4. NW Entrance Promenade Ramp (rises gently from 0.12m at apex to 2.40m at NW gate)
  const nw = projectOntoNwPromenade(x, z);
  if (nw.perpDist <= 2.35 && nw.t > 0.02) {
    return 0.12 + nw.t * 2.28;
  }

  // 5. Sloped berm immediately behind the upper gallery (r = 22.2..26.5 drops from 2.4m down to 0.0m park level)
  if (
    gallery.r > GALLERY_TIER_RADII[5] &&
    gallery.r <= GALLERY_TIER_RADII[5] + 4.3 &&
    gallery.theta >= -Math.PI * 0.90 &&
    gallery.theta <= -Math.PI * 0.10
  ) {
    const blend = Math.min(1, (gallery.r - GALLERY_TIER_RADII[5]) / 4.3);
    return 2.40 * (1 - blend);
  }

  // Northwest elevated terrace near the street entrance
  if (x < -19 && x > -30 && z < -4 && z > -18 && sRiver < -4) {
    const tRise = Math.min(1, Math.max(0, (-x - 19) / 8));
    return 0.4 + tRise * 2.0;
  }

  // 6. Flat brick paver plaza & surrounding park level
  return 0.0;
}

/**
 * Returns the semantic surface type at (x, z) for footsteps and HUD landmark readout.
 */
export function getSurfaceTypeAt(x: number, z: number): SurfaceType {
  const sRiver = riverSignedDistance(x, z);
  if (sRiver > 18.2) return 'water';
  if (sRiver > 12.7) return 'sand';
  if (sRiver > 1.7) return 'embankment';
  if (sRiver >= -1.6) return 'promenade';

  const stageDist = Math.hypot(x - STAGE_CENTER.x, z - STAGE_CENTER.z);
  if (stageDist <= STAGE_RADIUS) return 'stage';

  const gallery = getGalleryTierInfo(x, z);
  if (gallery.inside) return 'mosaic';

  const nw = projectOntoNwPromenade(x, z);
  if (nw.perpDist <= 2.35) return 'promenade';

  if (gallery.r <= 21.5 && Math.abs(x) <= 20 && z <= 12) {
    return 'paver';
  }
  return 'grass';
}

export function getZoneLabelAt(x: number, z: number): string {
  const sRiver = riverSignedDistance(x, z);
  if (sRiver > 12.7) return 'Padma Riverbank';
  if (sRiver > 1.7) return 'Padma Embankment';
  if (sRiver >= -1.6) return 'Riverside Promenade';

  const stageDist = Math.hypot(x - STAGE_CENTER.x, z - STAGE_CENTER.z);
  if (stageDist <= STAGE_RADIUS + 0.6) return 'Main Star Stage';

  const gallery = getGalleryTierInfo(x, z);
  if (gallery.inside) {
    return `Amphitheater Gallery · Tier ${gallery.tier}`;
  }

  const nw = projectOntoNwPromenade(x, z);
  if (nw.perpDist <= 3.0 && nw.t > 0.35) return 'Northwest Gate Walkway';

  if (Math.hypot(x, z) < 16) return 'Mukto Moncho Plaza';
  return 'Riverside Park Lawn';
}

/**
 * Generates static colliders for columns, wing walls, trees, and stalls
 * so the player collides cleanly without getting stuck.
 */
export function buildWorldColliders(): {
  circles: CircleCollider[];
  segments: SegmentCollider[];
} {
  const circles: CircleCollider[] = [];
  const segments: SegmentCollider[] = [];

  // Inner colonnade pillars (radius ~0.34m)
  for (const ang of COLONNADE_INNER_ANGLES) {
    circles.push({
      x: STAGE_CENTER.x + Math.cos(ang) * COLONNADE_INNER_R,
      z: STAGE_CENTER.z + Math.sin(ang) * COLONNADE_INNER_R,
      radius: 0.38,
      kind: 'pillar',
    });
  }

  // Outer colonnade pillars (radius ~0.38m)
  for (const ang of COLONNADE_OUTER_ANGLES) {
    circles.push({
      x: STAGE_CENTER.x + Math.cos(ang) * COLONNADE_OUTER_R,
      z: STAGE_CENTER.z + Math.sin(ang) * COLONNADE_OUTER_R,
      radius: 0.42,
      kind: 'pillar',
    });
  }

  // Wing walls flanking the amphitheater tiers (prevent walking sideways off high walls)
  for (const angle of [GALLERY_START_ANGLE - 0.025, GALLERY_END_ANGLE + 0.025]) {
    segments.push({
      x1: GALLERY_CENTER.x + Math.cos(angle) * GALLERY_TIER_RADII[0],
      z1: GALLERY_CENTER.z + Math.sin(angle) * GALLERY_TIER_RADII[0],
      x2: GALLERY_CENTER.x + Math.cos(angle) * (GALLERY_TIER_RADII[5] + 0.5),
      z2: GALLERY_CENTER.z + Math.sin(angle) * (GALLERY_TIER_RADII[5] + 0.5),
      thickness: 0.48,
    });
  }

  // Major trees behind amphitheater & NE park
  const treePositions: Array<[number, number, number]> = [
    [-6.5, -29.5, 0.95], // Giant central rain tree trunk
    [-19.5, -24.5, 0.75],
    [13.5, -25.5, 0.75],
    [22.5, -16.5, 0.65],
    [27.5, -19.5, 0.65],
    [-28.5, 4.5, 0.7],
  ];
  for (const [tx, tz, tr] of treePositions) {
    circles.push({ x: tx, z: tz, radius: tr, kind: 'tree' });
  }

  // Food / tea stalls near the promenade
  const stallPositions: Array<[number, number]> = [
    [13.2, 6.4],
    [18.2, 4.4],
    [-11.8, 8.8],
  ];
  for (const [sx, sz] of stallPositions) {
    circles.push({ x: sx, z: sz, radius: 1.05, kind: 'cart' });
  }

  return { circles, segments };
}

function closestPointOnSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): { x: number; z: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return { x: x1, z: z1 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return { x: x1 + t * dx, z: z1 + t * dz };
}

/**
 * Resolves 2D circle/segment collisions and keeps the player within safe playable bounds
 * and out of deep Padma River water.
 */
export function resolvePlayerPosition(
  x: number,
  z: number,
  colliders: { circles: CircleCollider[]; segments: SegmentCollider[] },
  playerRadius = PLAYER_RADIUS,
): { x: number; z: number } {
  let rx = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, x));
  let rz = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, z));

  // Prevent walking into deep Padma River water (stop at shallow shoreline sRiver <= 17.5)
  const sRiver = riverSignedDistance(rx, rz);
  const maxRiverS = 17.5;
  if (sRiver > maxRiverS) {
    const excess = sRiver - maxRiverS;
    rx -= RIVER_NX * excess;
    rz -= RIVER_NZ * excess;
  }

  // Push out of circle colliders (pillars, trees, stalls)
  for (const c of colliders.circles) {
    const dx = rx - c.x;
    const dz = rz - c.z;
    const dist = Math.hypot(dx, dz);
    const minDist = c.radius + playerRadius;
    if (dist < minDist) {
      if (dist < 1e-4) {
        rx += minDist;
      } else {
        const push = (minDist - dist) / dist;
        rx += dx * push;
        rz += dz * push;
      }
    }
  }

  // Push out of wing-wall segment colliders
  for (const s of colliders.segments) {
    const cp = closestPointOnSegment(rx, rz, s.x1, s.z1, s.x2, s.z2);
    const dx = rx - cp.x;
    const dz = rz - cp.z;
    const dist = Math.hypot(dx, dz);
    const minDist = s.thickness * 0.5 + playerRadius;
    if (dist < minDist) {
      if (dist < 1e-4) {
        rz += minDist;
      } else {
        const push = (minDist - dist) / dist;
        rx += dx * push;
        rz += dz * push;
      }
    }
  }

  return { x: rx, z: rz };
}

const KEY_FALLBACK_MAP: Record<string, string> = {
  w: 'KeyW',
  a: 'KeyA',
  s: 'KeyS',
  d: 'KeyD',
  q: 'KeyQ',
  e: 'KeyE',
  ' ': 'Space',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  shift: 'ShiftLeft',
};

const SUPPORTED_CONTROL_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'ShiftLeft',
  'ShiftRight',
]);

/**
 * Normalizes keyboard event `code` and `key` into a canonical control code
 * so ASDW works consistently across keyboard layouts and virtual controls.
 */
export function normalizeControlCode(code: string, key = ''): string | null {
  if (SUPPORTED_CONTROL_CODES.has(code)) {
    return code === 'ShiftRight' ? 'ShiftLeft' : code;
  }
  const mapped = KEY_FALLBACK_MAP[key.toLowerCase()];
  return mapped ?? null;
}

export interface WalkInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

/**
 * Computes world-space XZ walking velocity (m/s) from camera yaw and ASDW input.
 */
export function computeHorizontalMoveVector(
  yaw: number,
  input: WalkInputState,
): { vx: number; vz: number; moving: boolean } {
  const moveForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (moveForward === 0 && moveRight === 0) {
    return { vx: 0, vz: 0, moving: false };
  }

  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);

  const rawX = fx * moveForward + rx * moveRight;
  const rawZ = fz * moveForward + rz * moveRight;
  const len = Math.hypot(rawX, rawZ) || 1;
  const speed = input.sprint ? 7.4 : 4.4;

  return {
    vx: (rawX / len) * speed,
    vz: (rawZ / len) * speed,
    moving: true,
  };
}
