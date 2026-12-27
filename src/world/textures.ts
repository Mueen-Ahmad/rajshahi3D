import * as THREE from 'three';

export interface WorldTextureSet {
  stageMosaicMap: THREE.CanvasTexture;
  stageBumpMap: THREE.CanvasTexture;
  brokenMosaicMap: THREE.CanvasTexture;
  plazaPaverMap: THREE.CanvasTexture;
  plazaPaverBump: THREE.CanvasTexture;
  promenadeMap: THREE.CanvasTexture;
  whiteBrickMap: THREE.CanvasTexture;
  whiteBrickBump: THREE.CanvasTexture;
  muralWallMap: THREE.CanvasTexture;
  embankmentMap: THREE.CanvasTexture;
  embankmentBump: THREE.CanvasTexture;
  parkGrassMap: THREE.CanvasTexture;
  riverSandMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  lampGlowMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic seeded PRNG so procedural textures are consistent across sessions
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  clamp = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createStageMosaicCanvas(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 1024;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;
  const innerCircleR = size * 0.11;
  const rng = makeRng(1971);

  // Base cream/grout backdrop
  ctx.fillStyle = '#ddd7c9';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  // Outer circle clip for speckled yellow-blue terrazzo mosaic field
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#ebe6d8';
  ctx.fillRect(0, 0, size, size);

  const chipColors = ['#e8d46d', '#d9c257', '#6c9cd2', '#5280b8', '#f5f2e8', '#c8c3b4'];
  for (let i = 0; i < 6500; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 2 + rng() * 5.5;
    ctx.fillStyle = chipColors[Math.floor(rng() * chipColors.length)];
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 135 + Math.floor(rng() * 55);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath();
    bCtx.arc(px, py, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();
  }
  ctx.restore();

  // 8-pointed compass star rays (alternating soft rose-terracotta & sage-mint)
  const rayCount = 8;
  const baseR = innerCircleR + 8;
  const tipR = outerR - 8;
  const valleyR = size * 0.21;

  for (let i = 0; i < rayCount; i++) {
    const angle = (i * Math.PI * 2) / rayCount - Math.PI / 2;
    const halfStep = Math.PI / rayCount;
    const leftAng = angle - halfStep;
    const rightAng = angle + halfStep;

    const tipX = cx + Math.cos(angle) * tipR;
    const tipY = cy + Math.sin(angle) * tipR;
    const lvX = cx + Math.cos(leftAng) * valleyR;
    const lvY = cy + Math.sin(leftAng) * valleyR;
    const rvX = cx + Math.cos(rightAng) * valleyR;
    const rvY = cy + Math.sin(rightAng) * valleyR;
    const cX = cx + Math.cos(angle) * baseR;
    const cY = cy + Math.sin(angle) * baseR;

    // Left half of ray
    ctx.beginPath();
    ctx.moveTo(cX, cY);
    ctx.lineTo(lvX, lvY);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#edd0cb' : '#d2e5d0';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#3c4044';
    ctx.stroke();

    // Right half of ray (slightly deeper shade for authentic mosaic contrast)
    ctx.beginPath();
    ctx.moveTo(cX, cY);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(rvX, rvY);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#e3bbb5' : '#bfd8bd';
    ctx.fill();
    ctx.strokeStyle = '#3c4044';
    ctx.stroke();
  }

  // Central blue mosaic medallion with dark charcoal ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerCircleR + 10, 0, Math.PI * 2);
  ctx.fillStyle = '#262b30';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerCircleR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#3e6bb5';
  ctx.fillRect(cx - innerCircleR, cy - innerCircleR, innerCircleR * 2, innerCircleR * 2);
  const blueChips = ['#2e58a0', '#4f7ec9', '#6c98db', '#345fa8', '#dbe6f5'];
  for (let i = 0; i < 650; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * innerCircleR;
    const bx = cx + Math.cos(ang) * rad;
    const by = cy + Math.sin(ang) * rad;
    ctx.fillStyle = blueChips[Math.floor(rng() * blueChips.length)];
    ctx.fillRect(bx - 3, by - 3, 6, 6);
  }
  ctx.restore();

  // Outer dark rim ring
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#202428';
  ctx.stroke();

  return { color, bump };
}

function createBrokenMosaicCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(2026);

  // Off-white cement grout background
  ctx.fillStyle = '#e4e2dc';
  ctx.fillRect(0, 0, size, size);

  const shardColors = [
    '#1f509a',
    '#2a70c9',
    '#c93338',
    '#e4a82e',
    '#2a7b4c',
    '#f4f4f0',
    '#d97b84',
    '#32383e',
  ];

  // Tile broken ceramic polygons in jittered grid so edges wrap seamlessly
  const cols = 12;
  const rows = 12;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const cx = (gx + 0.5 + (rng() - 0.5) * 0.25) * cellW;
      const cy = (gy + 0.5 + (rng() - 0.5) * 0.25) * cellH;
      const sides = 4 + Math.floor(rng() * 3);
      const col = shardColors[Math.floor(rng() * shardColors.length)];

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (cx + ox < -40 || cx + ox > size + 40 || cy + oy < -40 || cy + oy > size + 40) continue;
          ctx.beginPath();
          for (let s = 0; s < sides; s++) {
            const a = (s / sides) * Math.PI * 2 + (rng() - 0.5) * 0.25;
            const rad = (0.34 + rng() * 0.14) * cellW;
            const px = cx + ox + Math.cos(a) * rad;
            const py = cy + oy + Math.sin(a) * rad;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
        }
      }
    }
  }

  return canvas;
}

function createPlazaPaverCanvas(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = makeRng(404);
  ctx.fillStyle = '#9a8671';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#5a5a5a';
  bCtx.fillRect(0, 0, size, size);

  const cols = 16;
  const rows = 32;
  const w = size / cols;
  const h = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const offset = (r % 2) * (w * 0.5);
      const x = ((c * w + offset) % size);
      const y = r * h;
      const tone = 162 + Math.floor((rng() - 0.5) * 26);
      const warm = Math.floor(tone * 0.85);
      const blue = Math.floor(tone * 0.70);
      ctx.fillStyle = `rgb(${tone},${warm},${blue})`;
      ctx.fillRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4);
      if (x + w > size) {
        ctx.fillRect(x - size + 1.2, y + 1.2, w - 2.4, h - 2.4);
      }

      const bv = 165 + Math.floor((rng() - 0.5) * 35);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
      if (x + w > size) {
        bCtx.fillRect(x - size + 1.5, y + 1.5, w - 3, h - 3);
      }
    }
  }

  return { color, bump };
}

function createPromenadeCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(777);

  // Horizontal U across width: grey curb | golden-ochre | terracotta-red | golden-ochre | grey curb
  const bands = [
    { start: 0, end: 0.08, base: [165, 162, 156] },
    { start: 0.08, end: 0.36, base: [222, 178, 96] },
    { start: 0.36, end: 0.64, base: [204, 108, 84] },
    { start: 0.64, end: 0.92, base: [222, 178, 96] },
    { start: 0.92, end: 1.0, base: [165, 162, 156] },
  ];

  for (const b of bands) {
    ctx.fillStyle = `rgb(${b.base[0]},${b.base[1]},${b.base[2]})`;
    ctx.fillRect(b.start * size, 0, (b.end - b.start) * size, size);
  }

  // Subtle brick tile joints along walkway
  const rows = 24;
  const cols = 12;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * rh;
      const u = (x + cw * 0.5) / size;
      const band = bands.find((b) => u >= b.start && u <= b.end) ?? bands[1];
      const d = Math.floor((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${band.base[0] + d},${band.base[1] + d},${band.base[2] + d})`;
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
    }
  }

  return canvas;
}

function createWhiteBrickCanvas(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = makeRng(909);
  ctx.fillStyle = '#a8a298';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = 0; c < cols; c++) {
      const x = (c * bw + offset) % size;
      const y = r * bh;
      // Weathered Rajshahi whitewash with subtle dark patina
      const patina = rng() < 0.22 ? 32 : 0;
      const v = 228 - patina - Math.floor(rng() * 18);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      if (x + bw > size) {
        ctx.fillRect(x - size + 2, y + 2, bw - 4, bh - 4);
      }

      const bv = 175 + Math.floor((rng() - 0.5) * 30);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      if (x + bw > size) {
        bCtx.fillRect(x - size + 2, y + 2, bw - 4, bh - 4);
      }
    }
  }

  // Subtle vertical rainwater streaks
  for (let i = 0; i < 45; i++) {
    const sx = rng() * size;
    const sw = 4 + rng() * 14;
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(60, 62, 56, 0.14)');
    grad.addColorStop(0.5, 'rgba(70, 72, 66, 0.05)');
    grad.addColorStop(1, 'rgba(55, 58, 52, 0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, sw, size);
  }

  return { color, bump };
}

function createMuralWallCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(1952);

  // Whitewash brick base
  ctx.fillStyle = '#dddad2';
  ctx.fillRect(0, 0, w, h);

  // Colored street-art panels matching Screenshot_...165048 & 164913
  ctx.fillStyle = '#b9352f';
  ctx.fillRect(0, 0, 140, h);
  ctx.fillStyle = '#186a5c';
  ctx.fillRect(140, 0, 120, h);
  ctx.fillStyle = '#e7e4dc';
  ctx.fillRect(260, 0, 320, h);
  ctx.fillStyle = '#1e7874';
  ctx.fillRect(580, 0, 160, h);
  ctx.fillStyle = '#e7b538';
  ctx.fillRect(740, 0, 140, h);
  ctx.fillStyle = '#e2dfd7';
  ctx.fillRect(880, 0, 144, h);

  // Raised red fist symbol & Bengali protest art on the white center panel
  ctx.fillStyle = '#a82f2a';
  ctx.fillRect(300, 68, 54, 48);
  for (let f = 0; f < 4; f++) {
    ctx.fillRect(302 + f * 13, 52, 10, 22);
  }
  ctx.fillStyle = '#1f2326';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('হোক', 370, 108);
  ctx.fillText('প্রতিবাদ', 310, 168);

  // Scattered painted handprint marks & folk dots
  const markCols = ['#c23636', '#2b6cb0', '#2f855a', '#d69e2e', '#1a202c'];
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = markCols[Math.floor(rng() * markCols.length)];
    ctx.beginPath();
    ctx.arc(280 + rng() * 280, 30 + rng() * 196, 4 + rng() * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wing & sunburst motifs on side panels
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath();
  ctx.arc(660, 130, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#243b55';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('WE ARE', 895, 118);
  ctx.fillText('ONE', 915, 152);

  // Subtle brick mortar lines across the mural
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  return canvas;
}

function createEmbankmentCanvas(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const color = document.createElement('canvas');
  color.width = size;
  color.height = size;
  const ctx = color.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rng = makeRng(303);

  // Grassy-earth seams between CC concrete revetment blocks
  ctx.fillStyle = '#5c7240';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  const grid = 8;
  const step = size / grid;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const x = c * step;
      const y = r * step;
      const g = 165 + Math.floor((rng() - 0.5) * 28);
      ctx.fillStyle = `rgb(${g + 4},${g + 2},${g - 6})`;
      ctx.fillRect(x + 4, y + 4, step - 8, step - 8);

      const bv = 195 + Math.floor((rng() - 0.5) * 25);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 4, y + 4, step - 8, step - 8);
    }
  }

  return { color, bump };
}

function createGrassCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(555);

  ctx.fillStyle = '#4f7a38';
  ctx.fillRect(0, 0, size, size);
  const shades = ['#446d30', '#5d8b41', '#69994a', '#3c612b', '#759f51'];
  for (let i = 0; i < 4800; i++) {
    ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillRect(x, y, 2 + rng() * 4, 3 + rng() * 6);
  }
  return canvas;
}

function createRiverSandCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(808);

  ctx.fillStyle = '#b9a787';
  ctx.fillRect(0, 0, size, size);
  const shades = ['#ad9b7b', '#c6b697', '#9e8d70', '#8d8b65'];
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
    ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 5, 2 + rng() * 5);
  }
  return canvas;
}

function createBarkCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(912);

  ctx.fillStyle = '#4d4137';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rng() > 0.5 ? '#3a3027' : '#635447';
    ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 5, 18 + rng() * 42);
  }
  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 14, 18, 0.72)');
  grad.addColorStop(0.55, 'rgba(10, 14, 18, 0.28)');
  grad.addColorStop(1, 'rgba(10, 14, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function createLampGlowCanvas(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 240, 195, 1.0)');
  grad.addColorStop(0.25, 'rgba(255, 205, 115, 0.72)');
  grad.addColorStop(0.6, 'rgba(255, 165, 70, 0.22)');
  grad.addColorStop(1, 'rgba(255, 140, 40, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function createWorldTextures(renderer: THREE.WebGLRenderer): WorldTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const stage = createStageMosaicCanvas();
  const plaza = createPlazaPaverCanvas();
  const brick = createWhiteBrickCanvas();
  const emb = createEmbankmentCanvas();

  const stageMosaicMap = finalizeTexture(stage.color, true, 1, 1, maxAniso, true);
  const stageBumpMap = finalizeTexture(stage.bump, false, 1, 1, maxAniso, true);
  const brokenMosaicMap = finalizeTexture(createBrokenMosaicCanvas(), true, 26, 1.1, maxAniso);
  const plazaPaverMap = finalizeTexture(plaza.color, true, 18, 18, maxAniso);
  const plazaPaverBump = finalizeTexture(plaza.bump, false, 18, 18, maxAniso);
  const promenadeMap = finalizeTexture(createPromenadeCanvas(), true, 1, 24, maxAniso);
  const whiteBrickMap = finalizeTexture(brick.color, true, 5, 1.6, maxAniso);
  const whiteBrickBump = finalizeTexture(brick.bump, false, 5, 1.6, maxAniso);
  const muralWallMap = finalizeTexture(createMuralWallCanvas(), true, 1, 1, maxAniso, true);
  const embankmentMap = finalizeTexture(emb.color, true, 22, 5, maxAniso);
  const embankmentBump = finalizeTexture(emb.bump, false, 22, 5, maxAniso);
  const parkGrassMap = finalizeTexture(createGrassCanvas(), true, 76, 52, maxAniso);
  const riverSandMap = finalizeTexture(createRiverSandCanvas(), true, 16, 8, maxAniso);
  const barkMap = finalizeTexture(createBarkCanvas(), true, 2, 4, maxAniso);
  const contactShadowMap = finalizeTexture(createContactShadowCanvas(), true, 1, 1, 1, true);
  const lampGlowMap = finalizeTexture(createLampGlowCanvas(), true, 1, 1, 1, true);

  const all = [
    stageMosaicMap,
    stageBumpMap,
    brokenMosaicMap,
    plazaPaverMap,
    plazaPaverBump,
    promenadeMap,
    whiteBrickMap,
    whiteBrickBump,
    muralWallMap,
    embankmentMap,
    embankmentBump,
    parkGrassMap,
    riverSandMap,
    barkMap,
    contactShadowMap,
    lampGlowMap,
  ];

  return {
    stageMosaicMap,
    stageBumpMap,
    brokenMosaicMap,
    plazaPaverMap,
    plazaPaverBump,
    promenadeMap,
    whiteBrickMap,
    whiteBrickBump,
    muralWallMap,
    embankmentMap,
    embankmentBump,
    parkGrassMap,
    riverSandMap,
    barkMap,
    contactShadowMap,
    lampGlowMap,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
