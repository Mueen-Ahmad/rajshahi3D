import * as THREE from 'three';

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  update: (params: {
    elapsed: number;
    sunDir: THREE.Vector3;
    zenithColor: THREE.Color;
    midSkyColor: THREE.Color;
    horizonColor: THREE.Color;
    sunColor: THREE.Color;
    cloudColor: THREE.Color;
    cloudShadowColor: THREE.Color;
    cloudDensity: number;
    starIntensity: number;
    sunDiscIntensity: number;
  }) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadowColor;
  uniform float uCloudDensity;
  uniform float uStarIntensity;
  uniform float uSunDiscIntensity;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmClouds(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise2D(p);
      p = rot * p * 2.03 + vec2(11.3, 7.1);
      amp *= 0.5;
    }
    return v;
  }

  float starField(vec3 dir, float scale) {
    vec3 grid = floor(dir * scale);
    vec3 local = fract(dir * scale) - 0.5;
    float rnd = hash31(grid);
    if (rnd < 0.980) return 0.0;
    vec3 jitter = vec3(hash31(grid + 1.7), hash31(grid + 3.1), hash31(grid + 5.9)) - 0.5;
    float dist = length(local - jitter * 0.42);
    float sparkle = smoothstep(0.24, 0.02, dist);
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.8 + rnd * 4.5) + rnd * 42.0);
    return sparkle * twinkle * smoothstep(0.980, 1.0, rnd);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.15, 1.0);
    float hPos = max(h, 0.0);

    // Rich vertical atmospheric gradient: Horizon -> Mid Sky -> Zenith
    vec3 skyCol = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.22, hPos));
    skyCol = mix(skyCol, uZenithColor, smoothstep(0.18, 0.72, hPos));

    // Subtle warm/bright atmospheric horizon scattering toward sun azimuth
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float horizonGlow = pow(1.0 - hPos, 3.6) * pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0), 2.0);
    skyCol += uSunColor * horizonGlow * 0.34 * uSunDiscIntensity;

    // Solar / sunset halo & crisp sun disc
    float sunHalo = pow(sunDot, 10.0) * 0.28 + pow(sunDot, 64.0) * 0.48;
    float sunDisc = smoothstep(0.9986, 0.99945, sunDot);
    skyCol += uSunColor * (sunHalo * uSunDiscIntensity + sunDisc * 1.45 * uSunDiscIntensity);

    // Starfield & soft silver moon in Twilight mode
    if (uStarIntensity > 0.01 && hPos > 0.02) {
      float starFade = smoothstep(0.02, 0.22, hPos) * uStarIntensity;
      float stars = starField(dir, 115.0) * 1.45 + starField(dir + 0.37, 185.0) * 0.85;
      skyCol += vec3(0.92, 0.95, 1.0) * stars * starFade;

      // Soft silver moon in the upper river sky
      vec3 moonDir = normalize(vec3(0.28, 0.36, 0.89));
      float moonDot = max(dot(dir, moonDir), 0.0);
      float moonHalo = pow(moonDot, 45.0) * 0.28;
      float moonDisc = smoothstep(0.9990, 0.99945, moonDot);
      skyCol += vec3(0.90, 0.94, 1.0) * (moonHalo + moonDisc * 1.1) * uStarIntensity;
    }

    // Drifting procedural FBM clouds projected onto sky ceiling
    if (hPos > 0.015 && uCloudDensity > 0.01) {
      vec2 cloudUv = dir.xz / (hPos + 0.22);
      vec2 wind = vec2(uTime * 0.014, uTime * 0.006);
      float n1 = fbmClouds(cloudUv * 1.15 + wind);
      float n2 = fbmClouds(cloudUv * 2.4 - wind * 0.65 + vec2(4.2, 9.8));
      float cloudShape = n1 * 0.72 + n2 * 0.28;
      float cloudMask = smoothstep(0.47, 0.76, cloudShape) * uCloudDensity;

      // Fade clouds gently into atmospheric haze near horizon
      float horizonFade = smoothstep(0.015, 0.22, hPos);
      cloudMask *= horizonFade;

      // Self-shadowed undersides + sun-rimmed bright tops
      float shade = clamp(n2 * 1.15 + sunDot * 0.35, 0.0, 1.0);
      vec3 litCloud = mix(uCloudShadowColor, uCloudColor, shade);
      litCloud += uSunColor * pow(sunDot, 6.0) * 0.26 * uSunDiscIntensity;

      skyCol = mix(skyCol, litCloud, clamp(cloudMask, 0.0, 0.92));
    }

    // Below-horizon fill matches horizon fog smoothly
    if (h < 0.0) {
      skyCol = mix(skyCol, uHorizonColor, smoothstep(0.0, -0.10, h));
    }

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

export function createSkyDome(): SkyDomeHandle {
  const geo = new THREE.SphereGeometry(950, 32, 24);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.5) },
    uZenithColor: { value: new THREE.Color(0x3a86d6) },
    uMidSkyColor: { value: new THREE.Color(0x7eb9eb) },
    uHorizonColor: { value: new THREE.Color(0xcce2f2) },
    uSunColor: { value: new THREE.Color(0xfff1d4) },
    uCloudColor: { value: new THREE.Color(0xffffff) },
    uCloudShadowColor: { value: new THREE.Color(0xb8c9dc) },
    uCloudDensity: { value: 0.85 },
    uStarIntensity: { value: 0.0 },
    uSunDiscIntensity: { value: 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ProceduralSkyDome';
  mesh.frustumCulled = false;

  return {
    mesh,
    update: (params) => {
      uniforms.uTime.value = params.elapsed;
      uniforms.uSunDir.value.copy(params.sunDir);
      uniforms.uZenithColor.value.copy(params.zenithColor);
      uniforms.uMidSkyColor.value.copy(params.midSkyColor);
      uniforms.uHorizonColor.value.copy(params.horizonColor);
      uniforms.uSunColor.value.copy(params.sunColor);
      uniforms.uCloudColor.value.copy(params.cloudColor);
      uniforms.uCloudShadowColor.value.copy(params.cloudShadowColor);
      uniforms.uCloudDensity.value = params.cloudDensity;
      uniforms.uStarIntensity.value = params.starIntensity;
      uniforms.uSunDiscIntensity.value = params.sunDiscIntensity;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
