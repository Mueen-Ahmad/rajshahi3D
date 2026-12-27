import * as THREE from 'three';
import {
  NW_SPINE_END,
  NW_SPINE_START,
  RIVER_NX,
  RIVER_NZ,
  RIVER_ORIGIN_Z,
  WATER_LEVEL_Y,
} from '../terrainMath';
import type { WorldTextureSet } from '../textures';

export interface WaterAtmosphereParams {
  elapsedTime: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  skyZenith: THREE.Color;
  skyHorizon: THREE.Color;
}

export interface RiverbankResult {
  group: THREE.Group;
  updateWater: (params: WaterAtmosphereParams) => void;
  dispose: () => void;
}

export function buildRiverbank(textures: WorldTextureSet): RiverbankResult {
  const group = new THREE.Group();
  group.name = 'PadmaRiverbankAndPark';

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

  // Angle of the diagonal riverside promenade (parallel to Padma shoreline)
  const riverAngle = Math.atan2(-RIVER_NX, RIVER_NZ); // ~ -0.4115 rad (-23.6 deg)

  // =========================================================================
  // 1. EXTENDED PARK LAWN BASE & COURTYARD BRICK PAVERS
  // =========================================================================
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.parkGrassMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  // Large park lawn extending inland to the horizon aligned cleanly to the shoreline tangent
  const parkLawnGeo = trackGeo(new THREE.PlaneGeometry(340, 220));
  parkLawnGeo.rotateX(-Math.PI / 2);
  const parkLawn = new THREE.Mesh(parkLawnGeo, grassMat);
  parkLawn.position.set(
    RIVER_NX * -110,
    -0.02,
    RIVER_ORIGIN_Z + RIVER_NZ * -110,
  );
  parkLawn.rotation.y = -riverAngle;
  parkLawn.receiveShadow = true;
  group.add(parkLawn);

  // Main Brick Paver Plaza Courtyard
  const paverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.plazaPaverMap,
      bumpMap: textures.plazaPaverBump,
      bumpScale: 0.02,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const plazaGeo = trackGeo(new THREE.CircleGeometry(21.5, 56));
  plazaGeo.rotateX(-Math.PI / 2);
  // Clip south side of circular plaza cleanly at the riverside promenade inland edge (sRiver <= -1.55)
  const plazaPos = plazaGeo.attributes.position;
  for (let i = 0; i < plazaPos.count; i++) {
    const wx = plazaPos.getX(i);
    const wz = plazaPos.getZ(i) - 2.5;
    const s = wx * RIVER_NX + (wz - RIVER_ORIGIN_Z) * RIVER_NZ;
    if (s > -1.55) {
      const excess = s - -1.55;
      plazaPos.setX(i, wx - RIVER_NX * excess);
      plazaPos.setZ(i, wz - RIVER_NZ * excess + 2.5);
    }
  }
  plazaPos.needsUpdate = true;
  plazaGeo.computeVertexNormals();
  const plazaMesh = new THREE.Mesh(plazaGeo, paverMat);
  plazaMesh.position.set(0, 0.005, -2.5);
  plazaMesh.receiveShadow = true;
  group.add(plazaMesh);

  // =========================================================================
  // 2. THREE-STRIPE CEREMONIAL RIVERSIDE PROMENADE & NW ENTRANCE RAMP
  // =========================================================================
  const promenadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.promenadeMap,
      roughness: 0.78,
      metalness: 0.03,
    }),
  );

  // Long riverside promenade running 170m along the Padma River edge
  const riverPromGeo = trackGeo(new THREE.BoxGeometry(3.4, 0.28, 175));
  const riverProm = new THREE.Mesh(riverPromGeo, promenadeMat);
  // Rotate so Z axis aligns along shoreline tangent, width 3.4m perpendicular
  riverProm.position.set(0, -0.02, RIVER_ORIGIN_Z);
  riverProm.rotation.y = Math.PI / 2 - riverAngle;
  riverProm.receiveShadow = true;
  group.add(riverProm);

  // NW Entrance Promenade Ramp (from southern apex up to NW city entrance stairs)
  const nwDx = NW_SPINE_END.x - NW_SPINE_START.x;
  const nwDz = NW_SPINE_END.z - NW_SPINE_START.z;
  const nwHorizLen = Math.hypot(nwDx, nwDz);
  const nwYaw = Math.atan2(nwDx, nwDz);
  const nwRise = 2.28;
  const nwSlopeLen = Math.hypot(nwHorizLen, nwRise);
  const nwPitch = Math.atan2(nwRise, nwHorizLen);

  const nwPromGeo = trackGeo(new THREE.BoxGeometry(4.2, 0.36, nwSlopeLen));
  const nwProm = new THREE.Mesh(nwPromGeo, promenadeMat);
  nwProm.position.set(
    (NW_SPINE_START.x + NW_SPINE_END.x) * 0.5,
    0.12 + nwRise * 0.5 - 0.16,
    (NW_SPINE_START.z + NW_SPINE_END.z) * 0.5,
  );
  nwProm.rotation.order = 'YXZ';
  nwProm.rotation.y = nwYaw;
  nwProm.rotation.x = -nwPitch;
  nwProm.receiveShadow = true;
  group.add(nwProm);

  // Brick Entry Stairs & Twin Cylindrical Gate Pillars at NW Entrance (Screenshot_...165333, 165354)
  const whiteBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e4de,
      map: textures.whiteBrickMap,
      bumpMap: textures.whiteBrickBump,
      bumpScale: 0.025,
      roughness: 0.85,
    }),
  );
  const redBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb66e4e,
      roughness: 0.88,
    }),
  );
  const yellowFenceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a336,
      roughness: 0.45,
      metalness: 0.45,
    }),
  );
  const flowerPinkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd93870,
      roughness: 0.72,
    }),
  );

  const nwGateGroup = new THREE.Group();
  nwGateGroup.position.set(NW_SPINE_END.x, 2.38, NW_SPINE_END.z);
  nwGateGroup.rotation.y = nwYaw;

  // Twin tall white gate pillars
  const gatePillarGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.42, 3.6, 16));
  const gateCapGeo = trackGeo(new THREE.CylinderGeometry(0.48, 0.44, 0.22, 16));
  for (const gx of [-2.4, 2.4]) {
    const pil = new THREE.Mesh(gatePillarGeo, whiteBrickMat);
    pil.position.set(gx, 1.8, 0);
    pil.castShadow = true;
    nwGateGroup.add(pil);

    const cap = new THREE.Mesh(gateCapGeo, whiteBrickMat);
    cap.position.set(gx, 3.65, 0);
    nwGateGroup.add(cap);
  }

  // Brick garden retaining wall + yellow chainlink frame + bougainvillea flowers
  const gardenWallGeo = trackGeo(new THREE.BoxGeometry(0.42, 1.0, 14.0));
  const gardenWall = new THREE.Mesh(gardenWallGeo, redBrickMat);
  gardenWall.position.set(-3.2, -0.4, -7.2);
  gardenWall.castShadow = true;
  nwGateGroup.add(gardenWall);

  const fenceFrameGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.35, 13.8));
  const fenceFrame = new THREE.Mesh(fenceFrameGeo, yellowFenceMat);
  fenceFrame.position.set(-3.2, 0.78, -7.2);
  nwGateGroup.add(fenceFrame);

  // Bougainvillea clusters spilling over the yellow fence (Screenshot_...165354)
  const bushGeo = trackGeo(new THREE.IcosahedronGeometry(0.62, 0));
  for (let b = 0; b < 7; b++) {
    const flower = new THREE.Mesh(bushGeo, b % 2 === 0 ? flowerPinkMat : grassMat);
    flower.position.set(-3.1 + (b % 2) * 0.15, 1.32 + (b % 3) * 0.16, -12.8 + b * 2.0);
    flower.scale.set(0.85, 0.72, 1.05);
    flower.rotation.set(b * 0.4, b * 0.9, 0.2);
    nwGateGroup.add(flower);
  }
  group.add(nwGateGroup);

  // =========================================================================
  // 3. BLUE & GREEN RIVERSIDE SAFETY RAILINGS (Screenshot_...164420, 165048)
  // =========================================================================
  const blueRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x245aa8,
      roughness: 0.42,
      metalness: 0.55,
    }),
  );
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.05, 0.06));
  const railBarGeo = trackGeo(new THREE.BoxGeometry(160, 0.05, 0.05));

  const railGroup = new THREE.Group();
  railGroup.position.set(0, 0.12, RIVER_ORIGIN_Z);
  railGroup.rotation.y = -riverAngle;

  const topRailBar = new THREE.Mesh(railBarGeo, blueRailMat);
  topRailBar.position.set(0, 1.02, 1.65);
  topRailBar.castShadow = true;
  railGroup.add(topRailBar);

  const midRailBar = new THREE.Mesh(railBarGeo, blueRailMat);
  midRailBar.position.set(0, 0.52, 1.65);
  midRailBar.castShadow = true;
  railGroup.add(midRailBar);

  for (let x = -72; x <= 72; x += 2.6) {
    const p = new THREE.Mesh(railPostGeo, blueRailMat);
    p.position.set(x, 0.52, 1.65);
    p.castShadow = true;
    railGroup.add(p);
  }
  group.add(railGroup);

  // =========================================================================
  // 4. SLOPED CC-BLOCK EMBANKMENT & PADMA SANDY CHAR SHORE (Screenshot_...164548)
  // =========================================================================
  const embankmentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.embankmentMap,
      bumpMap: textures.embankmentBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  // Sloped revetment face from sRiver=1.7 (y=0.12) to sRiver=12.7 (y=-2.10)
  const slopeRun = 11.0;
  const slopeDrop = 2.22;
  const slopeHyp = Math.hypot(slopeRun, slopeDrop);
  const slopeTilt = Math.atan2(slopeDrop, slopeRun);

  const embGroup = new THREE.Group();
  embGroup.position.set(0, 0, RIVER_ORIGIN_Z);
  embGroup.rotation.y = -riverAngle;

  const embGeo = trackGeo(new THREE.PlaneGeometry(340, slopeHyp));
  embGeo.rotateX(-Math.PI / 2 + slopeTilt);
  const embMesh = new THREE.Mesh(embGeo, embankmentMat);
  embMesh.position.set(0, 0.12 - slopeDrop * 0.5, 1.7 + slopeRun * 0.5);
  embMesh.receiveShadow = true;
  embGroup.add(embMesh);

  // Sandy Padma floodplain shore sloping from embankment toe (sRiver=12.7, y=-2.10) beneath water (sRiver=17.8, y=-2.70)
  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.riverSandMap,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const sandGeo = trackGeo(new THREE.PlaneGeometry(340, 5.4));
  sandGeo.rotateX(-Math.PI / 2 + 0.12);
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.position.set(0, -2.40, 15.2);
  sandMesh.receiveShadow = true;
  embGroup.add(sandMesh);

  // =========================================================================
  // 5. ANIMATED PADMA RIVER WATER (Ripples, Fresnel Sky & Sunlight Reflections)
  // =========================================================================
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.5) },
    uSunColor: { value: new THREE.Color(0xfff1d4) },
    uSkyZenith: { value: new THREE.Color(0x3a86d6) },
    uSkyHorizon: { value: new THREE.Color(0xcce2f2) },
  };
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b636b,
      roughness: 0.16,
      metalness: 0.35,
      envMapIntensity: 1.35,
    }),
  );

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uSkyZenith = waterUniforms.uSkyZenith;
    shader.uniforms.uSkyHorizon = waterUniforms.uSkyHorizon;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vWaveHeight;
        varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float w1 = sin(transformed.x * 0.28 + uTime * 1.25) * 0.07;
        float w2 = cos(transformed.y * 0.44 - uTime * 0.95) * 0.05;
        float w3 = sin((transformed.x + transformed.y) * 0.65 + uTime * 1.65) * 0.025;
        transformed.z += w1 + w2 + w3;
        vWaveHeight = w1 + w2 + w3;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyZenith;
        uniform vec3 uSkyHorizon;
        varying float vWaveHeight;
        varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Procedural normal ripples for realistic Padma river sparkle & sky Fresnel reflection
        vec2 wp = vWaterWorldPos.xz;
        float rx = cos(wp.x * 1.45 + uTime * 1.9 + sin(wp.y * 0.7)) * 0.085
                 + cos((wp.x - wp.y) * 2.6 - uTime * 2.3) * 0.05;
        float rz = sin(wp.y * 1.65 - uTime * 1.5 + cos(wp.x * 0.6)) * 0.085
                 + sin((wp.x + wp.y) * 2.4 + uTime * 2.1) * 0.05;
        vec3 rippleN = normalize(vec3(rx, 1.0, rz));
        vec3 viewDir = normalize(cameraPosition - vWaterWorldPos);

        // Fresnel term (grazing angles reflect bright horizon/sky, steep angles show river silt teal)
        float ndotv = clamp(dot(rippleN, viewDir), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.2);
        vec3 reflDir = reflect(-viewDir, rippleN);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(reflDir.y * 1.4, 0.0, 1.0));

        // Base alluvial Padma river gradient with crest foam tint
        vec3 baseWater = mix(vec3(0.24, 0.39, 0.43), vec3(0.32, 0.48, 0.52), smoothstep(-0.06, 0.09, vWaveHeight));
        diffuseColor.rgb = mix(baseWater, skyRefl, clamp(fresnel * 0.78 + 0.12, 0.0, 0.88));

        // Crisp sun/moon specular glint path across rippling waves
        vec3 sunDirN = normalize(uSunDir);
        vec3 halfVec = normalize(sunDirN + viewDir);
        float spec = pow(max(dot(rippleN, halfVec), 0.0), 96.0);
        float broadSpec = pow(max(dot(rippleN, halfVec), 0.0), 18.0);
        diffuseColor.rgb += uSunColor * (spec * 0.95 + broadSpec * 0.16);`,
      );
  };

  const waterGeo = trackGeo(new THREE.PlaneGeometry(420, 240, 84, 56));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, WATER_LEVEL_Y, 136);
  waterMesh.receiveShadow = true;
  embGroup.add(waterMesh);

  // Far Padma Char (distant green sandbar island across the wide river, seen in 165422 & unnamed__7)
  const charGeo = trackGeo(new THREE.BoxGeometry(380, 1.6, 28));
  const charMesh = new THREE.Mesh(charGeo, grassMat);
  charMesh.position.set(0, WATER_LEVEL_Y + 0.3, 215);
  embGroup.add(charMesh);

  group.add(embGroup);

  // =========================================================================
  // 6. NORTHEAST SQUARE RED-TRIMMED PLANTERS & WEST FLOWER GARDEN (Screenshot_...164548)
  // =========================================================================
  const redTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd94343,
      roughness: 0.72,
    }),
  );
  const planterBaseGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.24, 3.2));
  const planterLawnGeo = trackGeo(new THREE.BoxGeometry(2.7, 0.28, 2.7));
  const planterGridCoords: Array<[number, number]> = [
    [22.5, -16.5],
    [27.5, -19.5],
    [24.5, -23.0],
    [29.5, -26.0],
  ];
  for (const [px, pz] of planterGridCoords) {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    pg.rotation.y = -riverAngle;

    const base = new THREE.Mesh(planterBaseGeo, redTrimMat);
    base.position.y = 0.12;
    base.receiveShadow = true;
    pg.add(base);

    const lawn = new THREE.Mesh(planterLawnGeo, grassMat);
    lawn.position.y = 0.14;
    lawn.receiveShadow = true;
    pg.add(lawn);
    group.add(pg);
  }

  // Circular Ornamental Flower Garden West of the Stage (Screenshot_...164548, 164018)
  const gardenCenter = new THREE.Group();
  gardenCenter.position.set(-16.5, 0.02, 5.5);
  const flowerBedOuter = trackGeo(new THREE.CylinderGeometry(3.2, 3.4, 0.16, 24));
  const flowerBedInner = trackGeo(new THREE.CylinderGeometry(1.4, 1.5, 0.24, 20));
  const marigoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeba126, roughness: 0.8 }),
  );
  const bedMesh = new THREE.Mesh(flowerBedOuter, grassMat);
  bedMesh.position.y = 0.08;
  gardenCenter.add(bedMesh);
  const bedCenter = new THREE.Mesh(flowerBedInner, marigoldMat);
  bedCenter.position.y = 0.14;
  gardenCenter.add(bedCenter);
  group.add(gardenCenter);

  // =========================================================================
  // 7. DISTANT RAJSHAHI CITY HORIZON & EIDGAH ARCHWAY (Screenshot_...164018, 164913)
  // =========================================================================
  const cityGroup = new THREE.Group();
  const bldgWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e4e6, roughness: 0.88 }),
  );
  const bldgBrickMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b5a49, roughness: 0.88 }),
  );
  const bldgCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9ceb8, roughness: 0.88 }),
  );

  const buildings: Array<[number, number, number, number, number, THREE.Material]> = [
    [-42, -38, 14, 22, 11, bldgWhiteMat], // Tall white apartment on NW corner (165354)
    [-26, -44, 12, 13, 10, bldgBrickMat],
    [-10, -48, 15, 18, 12, bldgWhiteMat],
    [8, -50, 16, 15, 11, bldgCreamMat],
    [28, -46, 14, 24, 12, bldgWhiteMat], // Tall white tower seen in 164913
    [48, -42, 18, 12, 10, bldgBrickMat],
    [-58, -26, 12, 16, 12, bldgCreamMat],
  ];

  for (const [bx, bz, bw, bh, bd, mat] of buildings) {
    const bGeo = trackGeo(new THREE.BoxGeometry(bw, bh, bd));
    const bMesh = new THREE.Mesh(bGeo, mat);
    bMesh.position.set(bx, bh * 0.5, bz);
    bMesh.receiveShadow = true;
    cityGroup.add(bMesh);
  }

  // Iconic Red-and-White Rajshahi Eidgah / Stadium Gateway Wall in north park (Screenshot_...164913)
  const eidgahGroup = new THREE.Group();
  eidgahGroup.position.set(16, 0, -34);
  eidgahGroup.rotation.y = 0.25;
  const gateWallGeo = trackGeo(new THREE.BoxGeometry(22, 3.4, 0.8));
  const gateWall = new THREE.Mesh(gateWallGeo, bldgBrickMat);
  gateWall.position.y = 1.7;
  eidgahGroup.add(gateWall);

  const domeGeo = trackGeo(new THREE.SphereGeometry(0.65, 12, 10));
  for (let d = -9; d <= 9; d += 3) {
    const dome = new THREE.Mesh(domeGeo, bldgWhiteMat);
    dome.position.set(d, 3.6, 0);
    dome.scale.set(1, 0.75, 1);
    eidgahGroup.add(dome);
  }
  cityGroup.add(eidgahGroup);
  group.add(cityGroup);

  return {
    group,
    updateWater: (params: WaterAtmosphereParams) => {
      waterUniforms.uTime.value = params.elapsedTime;
      waterUniforms.uSunDir.value.copy(params.sunDir);
      waterUniforms.uSunColor.value.copy(params.sunColor);
      waterUniforms.uSkyZenith.value.copy(params.skyZenith);
      waterUniforms.uSkyHorizon.value.copy(params.skyHorizon);
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
