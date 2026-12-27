import * as THREE from 'three';
import {
  COLONNADE_INNER_ANGLES,
  COLONNADE_INNER_R,
  COLONNADE_OUTER_ANGLES,
  COLONNADE_OUTER_R,
  GALLERY_CENTER,
  GALLERY_END_ANGLE,
  GALLERY_START_ANGLE,
  GALLERY_TIER_RADII,
  GALLERY_TIER_STEP_H,
  STAGE_CENTER,
  STAGE_HEIGHT,
  STAGE_RADIUS,
} from '../terrainMath';
import type { WorldTextureSet } from '../textures';

/**
 * Helper to create a curved annular sector slab (for gallery steps, mosaic benches, grass strips).
 * Note: Three.js Shape lies in XY; rotating X by +Math.PI/2 maps (x, y) -> (x, 0, -y),
 * so we negate y = -sin(theta) so theta directly matches world atan2(z, x)!
 */
function createArcRingGeometry(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  height: number,
  curveSegments = 48,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const steps = curveSegments;
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    const x = Math.cos(a) * outerR;
    const y = -Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    const x = Math.cos(a) * innerR;
    const y = -Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments,
  });
  // Rotate so extrusion depth runs vertically from y=0 to y=height
  geo.rotateX(-Math.PI / 2);

  // Remap UVs smoothly along arc angle (U) and radial width (V) for crisp curved mosaic tiling
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const span = Math.max(0.001, endAngle - startAngle);
  const rSpan = Math.max(0.001, outerR - innerR);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const r = Math.hypot(px, pz);
    const ang = Math.atan2(pz, px);
    const u = (ang - startAngle) / span;
    const v = (r - innerR) / rSpan;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

export function buildAmphitheater(textures: WorldTextureSet): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'LalonShahAmphitheater';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared materials calibrated for PBR contrast
  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e4de,
      map: textures.whiteBrickMap,
      bumpMap: textures.whiteBrickBump,
      bumpScale: 0.025,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const smoothConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3e1da,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const blackCurbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2024,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );

  const redCopingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd94343,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );

  const mosaicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brokenMosaicMap,
      roughness: 0.56,
      metalness: 0.02,
      envMapIntensity: 0.35,
    }),
  );

  const terraceGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.parkGrassMap,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const terraceFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.plazaPaverMap,
      bumpMap: textures.plazaPaverBump,
      bumpScale: 0.02,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  const creamRailingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xede6cf,
      roughness: 0.38,
      metalness: 0.45,
    }),
  );

  // =========================================================================
  // 1. MAIN CIRCULAR STAGE (8-Pointed Star Mosaic + Black Curb + Planters)
  // =========================================================================
  const stageGroup = new THREE.Group();
  stageGroup.position.set(STAGE_CENTER.x, 0, STAGE_CENTER.z);

  // Stage structural drum
  const stageBaseGeo = trackGeo(
    new THREE.CylinderGeometry(STAGE_RADIUS, STAGE_RADIUS + 0.08, STAGE_HEIGHT, 64),
  );
  const stageBase = new THREE.Mesh(stageBaseGeo, blackCurbMat);
  stageBase.position.y = STAGE_HEIGHT * 0.5;
  stageBase.castShadow = true;
  stageBase.receiveShadow = true;
  stageGroup.add(stageBase);

  // Star mosaic top cap (offset +0.008 above drum to avoid Z-fighting)
  const stageTopGeo = trackGeo(new THREE.CircleGeometry(STAGE_RADIUS - 0.14, 64));
  stageTopGeo.rotateX(-Math.PI / 2);
  const stageTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stageMosaicMap,
      bumpMap: textures.stageBumpMap,
      bumpScale: 0.015,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const stageTop = new THREE.Mesh(stageTopGeo, stageTopMat);
  stageTop.position.y = STAGE_HEIGHT + 0.008;
  stageTop.receiveShadow = true;
  stageGroup.add(stageTop);

  // Outer raised black curb ring around stage perimeter
  const stageRimGeo = trackGeo(new THREE.TorusGeometry(STAGE_RADIUS - 0.08, 0.14, 12, 64));
  stageRimGeo.rotateX(Math.PI / 2);
  const stageRim = new THREE.Mesh(stageRimGeo, blackCurbMat);
  stageRim.position.y = STAGE_HEIGHT - 0.04;
  stageRim.receiveShadow = true;
  stageGroup.add(stageRim);

  // Crescent green lawn planters tucked between stage and colonnade (seen in drone shot)
  for (const [angA, angB] of [
    [(18 * Math.PI) / 180, (70 * Math.PI) / 180],
    [(110 * Math.PI) / 180, (162 * Math.PI) / 180],
  ]) {
    const planterGeo = trackGeo(createArcRingGeometry(STAGE_RADIUS + 0.15, 8.95, angA, angB, 0.22, 24));
    const planter = new THREE.Mesh(planterGeo, terraceGrassMat);
    planter.receiveShadow = true;
    stageGroup.add(planter);
  }

  group.add(stageGroup);

  // =========================================================================
  // 2. DOUBLE-CURVED CONCRETE COLONNADE (4 Inner + 6 Outer Banded Columns + Beams)
  // =========================================================================
  const colonnadeGroup = new THREE.Group();
  colonnadeGroup.position.set(STAGE_CENTER.x, 0, STAGE_CENTER.z);

  const colHeight = 5.35;
  const plinthGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.24, 16));
  const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.32, colHeight - 0.44, 20));
  const bandRingGeo = trackGeo(new THREE.TorusGeometry(0.325, 0.025, 8, 24));
  bandRingGeo.rotateX(Math.PI / 2);
  const capitalGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.30, 0.22, 20));

  const createColumn = (x: number, z: number) => {
    const col = new THREE.Group();
    col.position.set(x, 0, z);

    const plinth = new THREE.Mesh(plinthGeo, blackCurbMat);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    col.add(plinth);

    const shaft = new THREE.Mesh(shaftGeo, smoothConcreteMat);
    shaft.position.y = 0.24 + (colHeight - 0.44) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    col.add(shaft);

    // Three signature horizontal band rings around lower-mid shaft (Screenshot_...164420)
    for (const bandY of [1.35, 1.50, 1.65]) {
      const band = new THREE.Mesh(bandRingGeo, smoothConcreteMat);
      band.position.y = bandY;
      col.add(band);
    }

    const cap = new THREE.Mesh(capitalGeo, smoothConcreteMat);
    cap.position.y = colHeight - 0.11;
    cap.castShadow = true;
    col.add(cap);

    return col;
  };

  const innerColCoords: Array<[number, number]> = [];
  for (const ang of COLONNADE_INNER_ANGLES) {
    const cx = Math.cos(ang) * COLONNADE_INNER_R;
    const cz = Math.sin(ang) * COLONNADE_INNER_R;
    innerColCoords.push([cx, cz]);
    colonnadeGroup.add(createColumn(cx, cz));
  }

  const outerColCoords: Array<[number, number]> = [];
  for (const ang of COLONNADE_OUTER_ANGLES) {
    const cx = Math.cos(ang) * COLONNADE_OUTER_R;
    const cz = Math.sin(ang) * COLONNADE_OUTER_R;
    outerColCoords.push([cx, cz]);
    colonnadeGroup.add(createColumn(cx, cz));
  }

  // Curved concrete top arch lintels (inner arc + outer arc)
  const beamHeight = 0.56;
  const innerBeamGeo = trackGeo(
    createArcRingGeometry(
      COLONNADE_INNER_R - 0.32,
      COLONNADE_INNER_R + 0.32,
      COLONNADE_INNER_ANGLES[0] - 0.03,
      COLONNADE_INNER_ANGLES[COLONNADE_INNER_ANGLES.length - 1] + 0.03,
      beamHeight,
      36,
    ),
  );
  const innerBeam = new THREE.Mesh(innerBeamGeo, smoothConcreteMat);
  innerBeam.position.y = colHeight - 0.05;
  innerBeam.castShadow = true;
  innerBeam.receiveShadow = true;
  colonnadeGroup.add(innerBeam);

  const outerBeamGeo = trackGeo(
    createArcRingGeometry(
      COLONNADE_OUTER_R - 0.34,
      COLONNADE_OUTER_R + 0.34,
      COLONNADE_OUTER_ANGLES[0] - 0.03,
      COLONNADE_OUTER_ANGLES[COLONNADE_OUTER_ANGLES.length - 1] + 0.03,
      beamHeight,
      44,
    ),
  );
  const outerBeam = new THREE.Mesh(outerBeamGeo, smoothConcreteMat);
  outerBeam.position.y = colHeight - 0.05;
  outerBeam.castShadow = true;
  outerBeam.receiveShadow = true;
  colonnadeGroup.add(outerBeam);

  // Radial concrete tie beams linking outer and inner arch rings (matching drone view)
  const radialBeamAngles = [
    COLONNADE_OUTER_ANGLES[0],
    COLONNADE_INNER_ANGLES[0],
    COLONNADE_INNER_ANGLES[1],
    COLONNADE_INNER_ANGLES[2],
    COLONNADE_INNER_ANGLES[3],
    COLONNADE_OUTER_ANGLES[5],
  ];
  const radialLen = COLONNADE_OUTER_R - COLONNADE_INNER_R + 0.5;
  const radialBeamGeo = trackGeo(new THREE.BoxGeometry(radialLen, beamHeight, 0.58));

  for (let i = 0; i < radialBeamAngles.length; i++) {
    const ang = radialBeamAngles[i];
    const midR = (COLONNADE_INNER_R + COLONNADE_OUTER_R) * 0.5;
    const beam = new THREE.Mesh(radialBeamGeo, smoothConcreteMat);
    beam.position.set(Math.cos(ang) * midR, colHeight - 0.05 + beamHeight * 0.5, Math.sin(ang) * midR);
    beam.rotation.y = -ang;
    beam.castShadow = true;
    beam.receiveShadow = true;
    colonnadeGroup.add(beam);
  }

  group.add(colonnadeGroup);

  // =========================================================================
  // 3. 5-TIER CURVED AMPHITHEATER GALLERY (Mosaic Benches + Grass Strips + Railings)
  // =========================================================================
  const galleryGroup = new THREE.Group();
  galleryGroup.position.set(GALLERY_CENTER.x, 0, GALLERY_CENTER.z);

  for (let t = 0; t < 5; t++) {
    const rIn = GALLERY_TIER_RADII[t];
    const rOut = GALLERY_TIER_RADII[t + 1];
    const tierTopY = (t + 1) * GALLERY_TIER_STEP_H;

    // Whitewashed brick structural step tier
    const stepGeo = trackGeo(
      createArcRingGeometry(rIn, rOut, GALLERY_START_ANGLE, GALLERY_END_ANGLE, tierTopY, 52),
    );
    const stepMesh = new THREE.Mesh(stepGeo, whiteConcreteMat);
    stepMesh.castShadow = true;
    stepMesh.receiveShadow = true;
    galleryGroup.add(stepMesh);

    // Paver walking deck on the back 62% of each tier
    const walkIn = rIn + 0.78;
    const walkGeo = trackGeo(
      createArcRingGeometry(walkIn, rOut - 0.05, GALLERY_START_ANGLE, GALLERY_END_ANGLE, 0.02, 52),
    );
    const walkMesh = new THREE.Mesh(walkGeo, terraceFloorMat);
    walkMesh.position.y = tierTopY + 0.005;
    walkMesh.receiveShadow = true;
    galleryGroup.add(walkMesh);

    // Narrow green grass border strip just behind the mosaic bench (Screenshot_...165311)
    const grassGeo = trackGeo(
      createArcRingGeometry(rIn + 0.68, rIn + 0.90, GALLERY_START_ANGLE + 0.04, GALLERY_END_ANGLE - 0.04, 0.03, 48),
    );
    const grassMesh = new THREE.Mesh(grassGeo, terraceGrassMat);
    grassMesh.position.y = tierTopY + 0.012;
    grassMesh.receiveShadow = true;
    galleryGroup.add(grassMesh);

    // Iconic colorful broken-tile mosaic seating bench cap on the front 0.72m of each tier
    const benchGeo = trackGeo(
      createArcRingGeometry(rIn - 0.04, rIn + 0.68, GALLERY_START_ANGLE, GALLERY_END_ANGLE, 0.08, 52),
    );
    const benchMesh = new THREE.Mesh(benchGeo, mosaicMat);
    benchMesh.position.y = tierTopY + 0.01;
    benchMesh.castShadow = true;
    benchMesh.receiveShadow = true;
    galleryGroup.add(benchMesh);

    // Black painted front edge curb trim under each bench
    const curbGeo = trackGeo(
      createArcRingGeometry(rIn - 0.06, rIn + 0.04, GALLERY_START_ANGLE, GALLERY_END_ANGLE, 0.12, 52),
    );
    const curbMesh = new THREE.Mesh(curbGeo, blackCurbMat);
    curbMesh.position.y = tierTopY - 0.03;
    galleryGroup.add(curbMesh);
  }

  // Rear earthen grass berm sloping down from the outer upper terrace (2.40m -> 0.0m)
  const bermSteps = 6;
  const bermStartR = GALLERY_TIER_RADII[5];
  const bermEndR = bermStartR + 4.3;
  for (let b = 0; b < bermSteps; b++) {
    const rA = bermStartR + ((bermEndR - bermStartR) * b) / bermSteps;
    const rB = bermStartR + ((bermEndR - bermStartR) * (b + 1)) / bermSteps;
    const h = 2.40 * (1 - (b + 0.5) / bermSteps);
    const bermGeo = trackGeo(
      createArcRingGeometry(rA, rB, GALLERY_START_ANGLE - 0.03, GALLERY_END_ANGLE + 0.03, h, 36),
    );
    const bermMesh = new THREE.Mesh(bermGeo, terraceGrassMat);
    bermMesh.receiveShadow = true;
    galleryGroup.add(bermMesh);
  }

  // Left and right radial stone stairs climbing the gallery wings (Screenshot_...165209)
  const stairStepGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.24, 0.95));
  for (const wingAngle of [GALLERY_START_ANGLE + 0.035, GALLERY_END_ANGLE - 0.035]) {
    for (let s = 0; s < 10; s++) {
      const sr = GALLERY_TIER_RADII[0] + s * 1.1;
      const sy = (s + 1) * 0.24;
      const step = new THREE.Mesh(stairStepGeo, smoothConcreteMat);
      step.position.set(Math.cos(wingAngle) * sr, sy * 0.5, Math.sin(wingAngle) * sr);
      step.scale.y = sy / 0.24;
      step.rotation.y = -wingAngle + Math.PI / 2;
      step.castShadow = true;
      step.receiveShadow = true;
      galleryGroup.add(step);
    }
  }

  // Sloped Whitewashed Brick Wing Walls with Coral-Red Coping Caps (Screenshot_...165311, 165333)
  const createWingWall = (angle: number) => {
    const r0 = GALLERY_TIER_RADII[0] - 0.4;
    const r1 = GALLERY_TIER_RADII[5] + 0.35;
    const len = r1 - r0;
    const h0 = 0.72;
    const h1 = 5 * GALLERY_TIER_STEP_H + 0.28;

    const wallShape = new THREE.Shape();
    wallShape.moveTo(0, 0);
    wallShape.lineTo(len, 0);
    wallShape.lineTo(len, h1);
    wallShape.lineTo(0, h0);
    wallShape.closePath();

    const wallGeo = trackGeo(
      new THREE.ExtrudeGeometry(wallShape, {
        depth: 0.36,
        bevelEnabled: false,
      }),
    );
    wallGeo.translate(0, 0, -0.18);

    const wingGroup = new THREE.Group();
    wingGroup.position.set(Math.cos(angle) * r0, 0, Math.sin(angle) * r0);
    wingGroup.rotation.y = -angle;

    const wallMesh = new THREE.Mesh(wallGeo, whiteConcreteMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    wingGroup.add(wallMesh);

    // Coral-red sloped coping cap along top edge
    const slopeLen = Math.hypot(len, h1 - h0) + 0.14;
    const slopeAng = Math.atan2(h1 - h0, len);
    const capGeo = trackGeo(new THREE.BoxGeometry(slopeLen, 0.10, 0.44));
    const capMesh = new THREE.Mesh(capGeo, redCopingMat);
    capMesh.position.set(len * 0.5, (h0 + h1) * 0.5 + 0.03, 0);
    capMesh.rotation.z = slopeAng;
    capMesh.castShadow = true;
    wingGroup.add(capMesh);

    return wingGroup;
  };

  galleryGroup.add(createWingWall(GALLERY_START_ANGLE - 0.022));
  galleryGroup.add(createWingWall(GALLERY_END_ANGLE + 0.022));

  // Upper Perimeter Cream X-Braced Safety Railing (Screenshot_...165209, 165311)
  const railRadius = GALLERY_TIER_RADII[5] - 0.18;
  const railBaseY = 5 * GALLERY_TIER_STEP_H;
  const railSegments = 22;
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.92, 8));
  const topRailGeo = trackGeo(
    createArcRingGeometry(railRadius - 0.04, railRadius + 0.04, GALLERY_START_ANGLE, GALLERY_END_ANGLE, 0.06, 44),
  );
  const topRail = new THREE.Mesh(topRailGeo, creamRailingMat);
  topRail.position.y = railBaseY + 0.86;
  topRail.castShadow = true;
  galleryGroup.add(topRail);

  const midRail = new THREE.Mesh(topRailGeo, creamRailingMat);
  midRail.position.y = railBaseY + 0.44;
  midRail.castShadow = true;
  galleryGroup.add(midRail);

  const xBarGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 6));
  for (let i = 0; i <= railSegments; i++) {
    const a = GALLERY_START_ANGLE + ((GALLERY_END_ANGLE - GALLERY_START_ANGLE) * i) / railSegments;
    const px = Math.cos(a) * railRadius;
    const pz = Math.sin(a) * railRadius;
    const post = new THREE.Mesh(postGeo, creamRailingMat);
    post.position.set(px, railBaseY + 0.46, pz);
    post.castShadow = true;
    galleryGroup.add(post);

    // Every 2nd panel features an X-braced cross frame (matching Screenshot_...165209)
    if (i < railSegments && i % 2 === 1) {
      const aMid = a + (GALLERY_END_ANGLE - GALLERY_START_ANGLE) / (railSegments * 2);
      const mx = Math.cos(aMid) * railRadius;
      const mz = Math.sin(aMid) * railRadius;
      for (const tilt of [0.75, -0.75]) {
        const brace = new THREE.Mesh(xBarGeo, creamRailingMat);
        brace.position.set(mx, railBaseY + 0.65, mz);
        brace.rotation.y = -aMid + Math.PI / 2;
        brace.rotation.z = tilt;
        brace.castShadow = true;
        galleryGroup.add(brace);
      }
    }
  }

  // Painted Bengali Mural Retaining Walls on the lower outer flanks (Screenshot_...165048, 164913)
  const muralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.muralWallMap,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  const eastMuralGeo = trackGeo(new THREE.BoxGeometry(10.5, 2.2, 0.28));
  const eastMural = new THREE.Mesh(eastMuralGeo, muralMat);
  eastMural.position.set(17.2, 1.1, -6.2);
  eastMural.rotation.y = -0.35;
  eastMural.castShadow = true;
  eastMural.receiveShadow = true;
  galleryGroup.add(eastMural);

  const westMural = new THREE.Mesh(eastMuralGeo, muralMat);
  westMural.position.set(-18.2, 1.1, -4.8);
  westMural.rotation.y = 0.78;
  westMural.castShadow = true;
  westMural.receiveShadow = true;
  galleryGroup.add(westMural);

  // Two young saplings wrapped in blue protective mesh guards on gallery Tier 3 (Screenshot_...164018, 165311)
  const blueMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2e75b6,
      roughness: 0.6,
      transparent: true,
      opacity: 0.78,
      wireframe: false,
    }),
  );
  const saplingLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4c8f32,
      roughness: 0.75,
    }),
  );
  const guardGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 1.45, 10, 1, true));
  const saplingTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.06, 2.1, 8));
  const saplingCrownGeo = trackGeo(new THREE.DodecahedronGeometry(0.52, 1));

  for (const ang of [-Math.PI * 0.68, -Math.PI * 0.32]) {
    const sr = 16.3;
    const sy = 3 * GALLERY_TIER_STEP_H;
    const sap = new THREE.Group();
    sap.position.set(Math.cos(ang) * sr, sy, Math.sin(ang) * sr);

    const guard = new THREE.Mesh(guardGeo, blueMeshMat);
    guard.position.y = 0.72;
    sap.add(guard);

    const trunk = new THREE.Mesh(saplingTrunkGeo, blackCurbMat);
    trunk.position.y = 1.05;
    sap.add(trunk);

    const crown = new THREE.Mesh(saplingCrownGeo, saplingLeafMat);
    crown.position.y = 2.25;
    crown.castShadow = true;
    sap.add(crown);

    galleryGroup.add(sap);
  }

  group.add(galleryGroup);

  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
