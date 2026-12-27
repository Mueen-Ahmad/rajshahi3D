import * as THREE from 'three';
import {
  groundHeightAt,
  RIVER_NX,
  RIVER_NZ,
  RIVER_ORIGIN_Z,
  WATER_LEVEL_Y,
} from '../terrainMath';
import type { WorldTextureSet } from '../textures';

export interface PropsAndFoliageResult {
  group: THREE.Group;
  lampLights: THREE.PointLight[];
  lampHeadMats: THREE.MeshStandardMaterial[];
  lampGlowSprites: THREE.Sprite[];
  updateDynamicProps: (elapsedTime: number) => void;
  dispose: () => void;
}

export function buildPropsAndFoliage(textures: WorldTextureSet): PropsAndFoliageResult {
  const group = new THREE.Group();
  group.name = 'RajshahiFoliageAndProps';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const lampLights: THREE.PointLight[] = [];
  const lampHeadMats: THREE.MeshStandardMaterial[] = [];
  const lampGlowSprites: THREE.Sprite[] = [];
  const foliageSwayClusters: Array<{
    mesh: THREE.Object3D;
    baseRotX: number;
    baseRotZ: number;
    phase: number;
    amp: number;
  }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4d3e,
      map: textures.barkMap,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const canopyDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6928,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const canopyMidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f8433,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );
  const canopySunMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x679c42,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );

  // =========================================================================
  // 1. COMPOSITE RAIN TREES & PARK CANOPY TREES (Multi-limb TubeGeometry + Canopy Clusters)
  // =========================================================================
  const lobeGeo = trackGeo(new THREE.IcosahedronGeometry(1.0, 0));

  const createCompositeRainTree = (
    x: number,
    z: number,
    scale: number,
    spreadFactor: number,
    seed: number,
  ) => {
    const tree = new THREE.Group();
    const gy = groundHeightAt(x, z);
    tree.position.set(x, gy, z);
    tree.rotation.y = seed * 1.7;

    // Grounded contact shadow disc
    const shGeo = trackGeo(new THREE.CircleGeometry(4.2 * scale, 20));
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, shadowMat);
    sh.position.y = 0.03;
    tree.add(sh);

    // Flared base root collar + main trunk via TubeGeometry
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.15 * scale, 1.4 * scale, 0.05 * scale),
      new THREE.Vector3(-0.08 * scale, 3.1 * scale, -0.05 * scale),
    ]);
    const trunkGeo = trackGeo(new THREE.TubeGeometry(trunkCurve, 8, 0.42 * scale, 8, false));
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const rootCollarGeo = trackGeo(new THREE.CylinderGeometry(0.45 * scale, 0.75 * scale, 0.85 * scale, 8));
    const rootCollar = new THREE.Mesh(rootCollarGeo, barkMat);
    rootCollar.position.y = 0.42 * scale;
    tree.add(rootCollar);

    // 5 Spreading primary limbs + clustered tropical foliage sub-canopies
    const branchCount = 5;
    const canopyMats = [canopyDarkMat, canopyMidMat, canopySunMat];
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + seed * 0.4;
      const reach = (2.7 + (b % 2) * 0.9) * scale * spreadFactor;
      const tipY = (4.5 + (b % 3) * 0.45) * scale;
      const bx = Math.cos(ang) * reach;
      const bz = Math.sin(ang) * reach;

      const limbCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 2.8 * scale, 0),
        new THREE.Vector3(bx * 0.45, 3.85 * scale, bz * 0.45),
        new THREE.Vector3(bx, tipY, bz),
      ]);
      const limbGeo = trackGeo(new THREE.TubeGeometry(limbCurve, 6, 0.16 * scale, 7, false));
      const limb = new THREE.Mesh(limbGeo, barkMat);
      limb.castShadow = true;
      tree.add(limb);

      // 4 Overlapping irregular foliage clusters per branch tip
      for (let k = 0; k < 4; k++) {
        const subAng = ang + (k - 1.5) * 0.55;
        const subDist = (0.65 + (k % 2) * 0.55) * scale * spreadFactor;
        const lobe = new THREE.Mesh(lobeGeo, canopyMats[(b + k) % canopyMats.length]);
        const lScale = (0.95 + (k % 3) * 0.28) * scale * spreadFactor;
        lobe.position.set(
          bx * 0.85 + Math.cos(subAng) * subDist,
          tipY + ((k % 2 === 0 ? 0.35 : -0.18) + k * 0.08) * scale,
          bz * 0.85 + Math.sin(subAng) * subDist,
        );
        lobe.scale.set(lScale * 1.22, lScale * 0.68, lScale * 1.15);
        lobe.rotation.set(k * 0.35, subAng, b * 0.25);
        lobe.castShadow = true;
        lobe.receiveShadow = true;
        tree.add(lobe);
        foliageSwayClusters.push({
          mesh: lobe,
          baseRotX: lobe.rotation.x,
          baseRotZ: lobe.rotation.z,
          phase: seed * 1.7 + b * 0.8 + k * 0.6,
          amp: 0.032 + (k % 2) * 0.015,
        });
      }
    }

    // Layered crown center dome clusters
    for (let c = 0; c < 3; c++) {
      const crownCap = new THREE.Mesh(lobeGeo, c === 2 ? canopySunMat : canopyMidMat);
      crownCap.position.set((c - 1) * 0.7 * scale, (5.4 + (c % 2) * 0.4) * scale, (c - 1) * 0.4 * scale);
      crownCap.scale.set(1.65 * scale * spreadFactor, 0.92 * scale, 1.55 * scale * spreadFactor);
      crownCap.rotation.y = c * 1.1;
      crownCap.castShadow = true;
      tree.add(crownCap);
      foliageSwayClusters.push({
        mesh: crownCap,
        baseRotX: crownCap.rotation.x,
        baseRotZ: crownCap.rotation.z,
        phase: seed + c * 1.2,
        amp: 0.022,
      });
    }

    return tree;
  };

  // Hero Rajshahi Rain Tree & surrounding trees matching aerial & gallery photos
  const treeSpecs: Array<[number, number, number, number, number]> = [
    [-6.5, -29.5, 1.75, 1.35, 0.5], // Iconic massive Rain Tree behind top gallery
    [-19.5, -24.5, 1.25, 1.15, 1.4],
    [13.5, -25.5, 1.28, 1.18, 2.1],
    [22.5, -16.5, 1.05, 1.05, 3.0], // Planter trees NE
    [27.5, -19.5, 1.02, 1.05, 4.2],
    [24.5, -23.0, 0.96, 1.0, 5.1],
    [-28.5, 4.5, 1.22, 1.15, 1.8],
    [-34.0, -14.0, 1.18, 1.1, 2.7],
    [39.0, -24.0, 1.32, 1.15, 3.6],
    [48.0, -18.0, 1.25, 1.1, 4.8],
  ];
  for (const [tx, tz, sc, sp, seed] of treeSpecs) {
    group.add(createCompositeRainTree(tx, tz, sc, sp, seed));
  }

  // =========================================================================
  // 2. MOORED BANGLADESHI COUNTRY BOATS ("NOUKA") ON PADMA SHORE (Screenshot_...164913)
  // =========================================================================
  const boatHullMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.85, metalness: 0.04 }),
  );
  const boatTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d4a2f, roughness: 0.78 }),
  );
  const chhoiMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2a26c, roughness: 0.90, side: THREE.DoubleSide }),
  );
  const bambooMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9c8652, roughness: 0.82 }),
  );

  const boats: Array<{
    mesh: THREE.Group;
    baseY: number;
    phase: number;
    alongStart: number;
    outFromShore: number;
    cruiseSpeed: number;
    yawOffset: number;
  }> = [];
  const riverAngle = Math.atan2(-RIVER_NX, RIVER_NZ);

  const createNoukaBoat = (
    alongShoreOffset: number,
    outFromShore: number,
    yawOffset: number,
    phase: number,
    cruiseSpeed = 0,
  ) => {
    const boat = new THREE.Group();
    const s = 18.8 + outFromShore;
    const tx = -RIVER_NZ * alongShoreOffset + RIVER_NX * s;
    const tz = RIVER_ORIGIN_Z + RIVER_NX * alongShoreOffset + RIVER_NZ * s;
    const baseY = WATER_LEVEL_Y + 0.14;
    boat.position.set(tx, baseY, tz);
    boat.rotation.y = -riverAngle + yawOffset;

    // Tapered curved wooden hull
    const hullGeo = trackGeo(new THREE.CylinderGeometry(0.72, 0.48, 6.4, 12, 1, false, 0, Math.PI));
    hullGeo.rotateZ(Math.PI / 2);
    hullGeo.rotateX(Math.PI);
    const hull = new THREE.Mesh(hullGeo, boatHullMat);
    hull.scale.set(1.0, 0.78, 1.38);
    hull.castShadow = true;
    boat.add(hull);

    // Interior wooden deck plank
    const deckGeo = trackGeo(new THREE.BoxGeometry(5.0, 0.06, 1.15));
    const deck = new THREE.Mesh(deckGeo, boatTrimMat);
    deck.position.y = 0.04;
    boat.add(deck);

    // Painted wooden gunwale rim & bow/stern stems
    const stemGeo = trackGeo(new THREE.ConeGeometry(0.18, 1.25, 6));
    for (const sx of [-3.4, 3.4]) {
      const stem = new THREE.Mesh(stemGeo, boatTrimMat);
      stem.position.set(sx, 0.38, 0);
      stem.rotation.z = sx < 0 ? 0.85 : -0.85;
      boat.add(stem);
    }

    // Traditional arched bamboo Chhoi canopy
    const chhoiGeo = trackGeo(
      new THREE.CylinderGeometry(0.78, 0.78, 2.4, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
    );
    chhoiGeo.rotateZ(Math.PI / 2);
    const chhoi = new THREE.Mesh(chhoiGeo, chhoiMat);
    chhoi.position.set(-0.2, 0.36, 0);
    chhoi.castShadow = true;
    boat.add(chhoi);

    if (cruiseSpeed === 0) {
      // Mooring bamboo stake planted in shallow water for moored shore boats
      const stakeGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.6, 6));
      const stake = new THREE.Mesh(stakeGeo, bambooMat);
      stake.position.set(3.5, 0.15, 0.75);
      stake.rotation.z = 0.14;
      boat.add(stake);
    }

    group.add(boat);
    boats.push({
      mesh: boat,
      baseY,
      phase,
      alongStart: alongShoreOffset,
      outFromShore,
      cruiseSpeed,
      yawOffset,
    });
  };

  // Moored wooden shore boats
  createNoukaBoat(8.5, 1.5, 0.25, 0.0, 0);
  createNoukaBoat(17.5, 2.8, -0.18, 1.8, 0);
  createNoukaBoat(-12.0, 2.2, -0.22, 4.9, 0);

  // Slowly cruising Nouka river boats gliding along the Padma channel
  createNoukaBoat(-24.0, 12.5, 0.04, 2.6, 1.35);
  createNoukaBoat(36.0, 22.0, Math.PI - 0.05, 5.4, -1.15);
  createNoukaBoat(10.0, 34.0, 0.02, 0.9, 0.85);

  // =========================================================================
  // 3. RIVERSIDE STREET-FOOD & TEA CARTS (Screenshot_...164913, 165109, 165135)
  // =========================================================================
  const steelFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.4, metalness: 0.75 }),
  );
  const glassBoxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9eef5,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.55,
    }),
  );

  const createFoodCart = (x: number, z: number, rotY: number, bodyColor: number, canopyColor: number) => {
    const cart = new THREE.Group();
    const gy = groundHeightAt(x, z);
    cart.position.set(x, gy, z);
    cart.rotation.y = rotY;

    const shGeo = trackGeo(new THREE.PlaneGeometry(2.1, 1.3));
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, shadowMat);
    sh.position.y = 0.02;
    cart.add(sh);

    const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.65 }));
    const canopyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.78, side: THREE.DoubleSide }),
    );

    // 4 frame legs + wheels
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6));
    for (const lx of [-0.72, 0.72]) {
      for (const lz of [-0.38, 0.38]) {
        const leg = new THREE.Mesh(legGeo, steelFrameMat);
        leg.position.set(lx, 0.42, lz);
        leg.castShadow = true;
        cart.add(leg);
      }
    }

    // Painted cart cabinet
    const cabGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.58, 0.86));
    const cab = new THREE.Mesh(cabGeo, bodyMat);
    cab.position.y = 0.68;
    cab.castShadow = true;
    cab.receiveShadow = true;
    cart.add(cab);

    // Glass snack display vitrine
    const glassGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.46, 0.52));
    const glass = new THREE.Mesh(glassGeo, glassBoxMat);
    glass.position.set(-0.15, 1.20, 0);
    cart.add(glass);

    // Umbrella / Canopy pole + tent roof
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 8));
    const pole = new THREE.Mesh(poleGeo, steelFrameMat);
    pole.position.set(0.45, 1.6, 0);
    pole.castShadow = true;
    cart.add(pole);

    const canopyGeo = trackGeo(new THREE.ConeGeometry(1.15, 0.42, 6));
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0.15, 2.22, 0);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    cart.add(canopy);

    group.add(cart);
  };

  createFoodCart(13.2, 6.4, -0.65, 0xd46a2c, 0xc93535);
  createFoodCart(18.2, 4.4, -0.45, 0x2c6b9e, 0xe0a628);
  createFoodCart(-11.8, 8.8, 0.55, 0x9b3e3e, 0x26798f);

  // =========================================================================
  // 4. LED STREETLAMP POLES & OVERHEAD POWER WIRES (Screenshot_...164420, 165333)
  // =========================================================================
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.35, metalness: 0.68 }),
  );
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 6.8, 10));
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 1.45, 8));
  const luminaireGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.10, 0.24));

  const poleCoords: Array<[number, number, number]> = [
    [10.2, 7.6, -0.4],
    [22.5, 2.2, -0.4],
    [-10.8, 7.2, 0.5],
    [-19.0, -5.0, 0.8],
    [2.5, -24.8, 0.0],
  ];

  const poleTops: THREE.Vector3[] = [];
  for (let i = 0; i < poleCoords.length; i++) {
    const [px, pz, rotY] = poleCoords[i];
    const gy = groundHeightAt(px, pz);
    const poleGrp = new THREE.Group();
    poleGrp.position.set(px, gy, pz);
    poleGrp.rotation.y = rotY;

    const mast = new THREE.Mesh(poleGeo, poleMat);
    mast.position.y = 3.4;
    mast.castShadow = true;
    poleGrp.add(mast);

    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0.55, 6.85, 0);
    arm.rotation.z = -1.15;
    poleGrp.add(arm);

    const headMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4f6f8,
        emissive: 0xffe2a8,
        emissiveIntensity: 0.1,
        roughness: 0.25,
      }),
    );
    lampHeadMats.push(headMat);

    const head = new THREE.Mesh(luminaireGeo, headMat);
    head.position.set(1.15, 7.05, 0);
    head.rotation.z = -0.15;
    poleGrp.add(head);

    // Warm glowing halo sprite around luminaire head (illuminates brightly in Twilight mode)
    const glowMat = trackMat(
      new THREE.SpriteMaterial({
        map: textures.lampGlowMap,
        color: 0xffd58a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(1.15, 6.96, 0);
    glowSprite.scale.set(4.2, 4.2, 1);
    poleGrp.add(glowSprite);
    lampGlowSprites.push(glowSprite);

    // Keep unshadowed PointLight budget <= 4
    if (i < 4) {
      const pt = new THREE.PointLight(0xffcb7a, 0, 26, 1.45);
      pt.position.set(px + Math.cos(rotY) * 1.15, gy + 6.75, pz - Math.sin(rotY) * 1.15);
      group.add(pt);
      lampLights.push(pt);
    }

    poleTops.push(new THREE.Vector3(px, gy + 6.45, pz));
    group.add(poleGrp);
  }

  // Overhead catenary wires spanning between poles (matching Screenshot_...164420, 165354)
  const wireMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x25282c }));
  for (let i = 0; i < poleTops.length - 1; i++) {
    const p1 = poleTops[i];
    const p2 = poleTops[i + 1];
    const mid = p1.clone().lerp(p2, 0.5);
    mid.y -= 0.75;
    const wireCurve = new THREE.CatmullRomCurve3([p1, mid, p2]);
    const wireGeo = trackGeo(new THREE.TubeGeometry(wireCurve, 12, 0.015, 4, false));
    group.add(new THREE.Mesh(wireGeo, wireMat));
  }

  // =========================================================================
  // 5. SOARING RIVER BIRDS ABOVE THE PADMA
  // =========================================================================
  const birdMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x252d36, side: THREE.DoubleSide }));
  const birdGeo = trackGeo(new THREE.BufferGeometry());
  const birdVerts = new Float32Array([
    -0.45, 0.08, 0,
    0, 0, 0.14,
    0, 0, -0.12,
    0.45, 0.08, 0,
    0, 0, -0.12,
    0, 0, 0.14,
  ]);
  birdGeo.setAttribute('position', new THREE.BufferAttribute(birdVerts, 3));
  birdGeo.computeVertexNormals();

  const birds: Array<{ mesh: THREE.Mesh; radius: number; speed: number; offset: number; baseY: number }> = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(birdGeo, birdMat);
    const radius = 26 + i * 5;
    const baseY = 12 + (i % 3) * 3.5;
    b.position.set(0, baseY, 35);
    group.add(b);
    birds.push({ mesh: b, radius, speed: 0.16 + i * 0.02, offset: i * 1.1, baseY });
  }

  return {
    group,
    lampLights,
    lampHeadMats,
    lampGlowSprites,
    updateDynamicProps: (elapsedTime: number) => {
      // Gentle wind sway across Rain Tree leaf clusters
      for (const f of foliageSwayClusters) {
        const gust = Math.sin(elapsedTime * 1.45 + f.phase) + Math.sin(elapsedTime * 2.6 + f.phase * 1.7) * 0.4;
        f.mesh.rotation.z = f.baseRotZ + gust * f.amp;
        f.mesh.rotation.x = f.baseRotX + Math.cos(elapsedTime * 1.2 + f.phase) * f.amp * 0.7;
      }

      // Gentle Padma river swell bobbing + slow cruising motion for river boats
      const span = 140;
      for (const b of boats) {
        if (b.cruiseSpeed !== 0) {
          const raw = b.alongStart + elapsedTime * b.cruiseSpeed;
          const wrapped = ((((raw + span * 0.5) % span) + span) % span) - span * 0.5;
          const s = 18.8 + b.outFromShore;
          b.mesh.position.x = -RIVER_NZ * wrapped + RIVER_NX * s;
          b.mesh.position.z = RIVER_ORIGIN_Z + RIVER_NX * wrapped + RIVER_NZ * s;
        }
        b.mesh.position.y = b.baseY + Math.sin(elapsedTime * 1.4 + b.phase) * 0.06;
        b.mesh.rotation.z = Math.sin(elapsedTime * 1.1 + b.phase) * 0.032;
        b.mesh.rotation.x = Math.cos(elapsedTime * 0.9 + b.phase) * 0.022;
      }

      // Graceful soaring river birds
      for (const bird of birds) {
        const t = elapsedTime * bird.speed + bird.offset;
        bird.mesh.position.x = Math.cos(t) * bird.radius + 8;
        bird.mesh.position.z = Math.sin(t) * bird.radius + 32;
        bird.mesh.position.y = bird.baseY + Math.sin(elapsedTime * 2.2 + bird.offset) * 0.6;
        bird.mesh.rotation.y = -t;
      }
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
