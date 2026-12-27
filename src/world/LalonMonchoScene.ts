import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RiversideAudioEngine } from './ambientAudio';
import { buildAmphitheater } from './builders/buildAmphitheater';
import { buildPropsAndFoliage } from './builders/buildPropsAndFoliage';
import { buildRiverbank } from './builders/buildRiverbank';
import { createSkyDome, type SkyDomeHandle } from './skyDome';
import {
  buildWorldColliders,
  computeHorizontalMoveVector,
  getSurfaceTypeAt,
  getZoneLabelAt,
  groundHeightAt,
  LANDMARKS,
  normalizeControlCode,
  PLAYER_EYE_HEIGHT,
  resolvePlayerPosition,
  type TimeOfDay,
} from './terrainMath';
import { createWorldTextures } from './textures';

export type WorldMode = 'title' | 'playing' | 'paused';

export interface SceneCallbacks {
  onZoneChange?: (zone: string, elevationMeters: number) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onPauseRequest?: () => void;
  onActiveKeysChange?: (activeCodes: string[]) => void;
}

interface LightingProfile {
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  envIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  exposure: number;
  lampIntensity: number;
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  cloudColor: THREE.Color;
  cloudShadowColor: THREE.Color;
  cloudDensity: number;
  starIntensity: number;
  sunDiscIntensity: number;
}

const LIGHTING_PROFILES: Record<TimeOfDay, LightingProfile> = {
  morning: {
    sunElevationDeg: 28,
    sunAzimuthDeg: 118,
    sunColor: new THREE.Color(0xfff1d6),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color(0x8ec5f2),
    hemiGround: new THREE.Color(0x5d5a48),
    hemiIntensity: 0.56,
    envIntensity: 0.36,
    fogColor: new THREE.Color(0xc5dff2),
    fogDensity: 0.0020,
    exposure: 1.0,
    lampIntensity: 0.0,
    skyZenith: new THREE.Color(0x2d78cb),
    skyMid: new THREE.Color(0x70b2ea),
    skyHorizon: new THREE.Color(0xc8e2f6),
    cloudColor: new THREE.Color(0xffffff),
    cloudShadowColor: new THREE.Color(0xb4c7db),
    cloudDensity: 0.88,
    starIntensity: 0.0,
    sunDiscIntensity: 0.95,
  },
  golden: {
    sunElevationDeg: 11,
    sunAzimuthDeg: 222,
    sunColor: new THREE.Color(0xffac5e),
    sunIntensity: 2.65,
    hemiSky: new THREE.Color(0xd19f7e),
    hemiGround: new THREE.Color(0x4b382a),
    hemiIntensity: 0.48,
    envIntensity: 0.30,
    fogColor: new THREE.Color(0xebb886),
    fogDensity: 0.0024,
    exposure: 1.0,
    lampIntensity: 2.5,
    skyZenith: new THREE.Color(0x3a5c91),
    skyMid: new THREE.Color(0xd48556),
    skyHorizon: new THREE.Color(0xffc374),
    cloudColor: new THREE.Color(0xffe1b0),
    cloudShadowColor: new THREE.Color(0x9e6a5e),
    cloudDensity: 0.82,
    starIntensity: 0.0,
    sunDiscIntensity: 1.25,
  },
  twilight: {
    sunElevationDeg: -5,
    sunAzimuthDeg: 248,
    sunColor: new THREE.Color(0xc2775f),
    sunIntensity: 0.35,
    hemiSky: new THREE.Color(0x233863),
    hemiGround: new THREE.Color(0x11131a),
    hemiIntensity: 0.32,
    envIntensity: 0.16,
    fogColor: new THREE.Color(0x18233b),
    fogDensity: 0.0036,
    exposure: 1.06,
    lampIntensity: 30.0,
    skyZenith: new THREE.Color(0x050914),
    skyMid: new THREE.Color(0x0f1c3a),
    skyHorizon: new THREE.Color(0x293457),
    cloudColor: new THREE.Color(0x344163),
    cloudShadowColor: new THREE.Color(0x131a2e),
    cloudDensity: 0.32,
    starIntensity: 1.0,
    sunDiscIntensity: 0.08,
  },
};

// Pre-allocated scratch math objects (zero GC in render loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _sunVec = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class LalonMonchoScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private skyDome: SkyDomeHandle;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private envMapTex: THREE.Texture;

  private textures: ReturnType<typeof createWorldTextures>;
  private amphitheater: ReturnType<typeof buildAmphitheater>;
  private riverbank: ReturnType<typeof buildRiverbank>;
  private props: ReturnType<typeof buildPropsAndFoliage>;
  private colliders = buildWorldColliders();
  public audio = new RiversideAudioEngine();

  private isSoftwareGl: boolean;
  private mode: WorldMode = 'title';
  private timeOfDay: TimeOfDay = 'morning';
  private currentProfile: LightingProfile;

  // Player state
  private playerX = LANDMARKS[0].x;
  private playerY = LANDMARKS[0].y;
  private playerZ = LANDMARKS[0].z;
  private velocityY = 0;
  private isGrounded = true;
  private yaw = LANDMARKS[0].yaw;
  private pitch = LANDMARKS[0].pitch;
  private bobPhase = 0;

  // Input state
  private physicalKeys = new Set<string>();
  private virtualKeys = new Set<string>();
  private lastReportedKeySig = '';
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;

  // Loop & lifecycle
  private frameId = 0;
  private startMs = performance.now();
  private lastFrameMs = performance.now();
  private elapsedSeconds = 0;
  private lastTelemetryTime = 0;
  private lastZoneReported = '';
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.setAttribute('data-testid', 'lalon-moncho-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 1600);

    // Zero-dependency procedural RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMapTex = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMapTex;
    roomEnv.dispose();
    pmrem.dispose();

    // Dynamic Procedural Sky Dome (Morning blue clouds, Golden sunset, Starry Twilight)
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    const initProf = LIGHTING_PROFILES.morning;
    this.currentProfile = {
      ...initProf,
      sunColor: initProf.sunColor.clone(),
      hemiSky: initProf.hemiSky.clone(),
      hemiGround: initProf.hemiGround.clone(),
      fogColor: initProf.fogColor.clone(),
      skyZenith: initProf.skyZenith.clone(),
      skyMid: initProf.skyMid.clone(),
      skyHorizon: initProf.skyHorizon.clone(),
      cloudColor: initProf.cloudColor.clone(),
      cloudShadowColor: initProf.cloudShadowColor.clone(),
    };

    this.fog = new THREE.FogExp2(this.currentProfile.fogColor.getHex(), this.currentProfile.fogDensity);
    this.scene.fog = this.fog;
    this.scene.background = this.currentProfile.fogColor.clone();

    // Warm Key Sun + Cool Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight(
      this.currentProfile.hemiSky,
      this.currentProfile.hemiGround,
      this.currentProfile.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(
      this.currentProfile.sunColor,
      this.currentProfile.sunIntensity,
    );
    this.dirLight.castShadow = true;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.dirLight.shadow.radius = 3.5;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 160;
    const d = 44;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.025;
    this.dirLight.target.position.set(0, 0, -2);
    this.scene.add(this.dirLight.target);
    this.scene.add(this.dirLight);

    // Build all procedural textures & 3D world sections
    this.textures = createWorldTextures(this.renderer);
    this.amphitheater = buildAmphitheater(this.textures);
    this.riverbank = buildRiverbank(this.textures);
    this.props = buildPropsAndFoliage(this.textures);

    this.scene.add(this.amphitheater.group);
    this.scene.add(this.riverbank.group);
    this.scene.add(this.props.group);

    this.applyLightingValues(this.currentProfile);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resetToLandmark('plaza');
    this.tick();
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', this.handleTouchEnd);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private renderImmediate() {
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderImmediate();
  };

  private emitActiveKeys() {
    if (!this.callbacks.onActiveKeysChange) return;
    const merged = new Set<string>([...this.physicalKeys, ...this.virtualKeys]);
    const sorted = Array.from(merged).sort();
    const sig = sorted.join(',');
    if (sig !== this.lastReportedKeySig) {
      this.lastReportedKeySig = sig;
      this.callbacks.onActiveKeysChange(sorted);
    }
  }

  private isControlActive(code: string): boolean {
    return this.physicalKeys.has(code) || this.virtualKeys.has(code);
  }

  public triggerJump() {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.isGrounded) {
      this.velocityY = 5.2;
      this.isGrounded = false;
    }
  }

  public setVirtualControl(code: string, active: boolean) {
    if (this.disposed) return;
    if (active) {
      if (this.mode !== 'playing') return;
      this.audio.unlock();
      if (code === 'Space') {
        this.triggerJump();
      }
      this.virtualKeys.add(code);
    } else {
      this.virtualKeys.delete(code);
    }
    this.emitActiveKeys();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.mode === 'playing') {
        this.callbacks.onPauseRequest?.();
      }
      return;
    }

    const normalized = normalizeControlCode(e.code, e.key);
    if (!normalized) return;

    if (this.mode === 'playing') {
      this.audio.unlock();
      if (normalized === 'Space' || normalized.startsWith('Arrow')) {
        e.preventDefault();
      }
      if (normalized === 'Space') {
        this.triggerJump();
      }
    }

    this.physicalKeys.add(normalized);
    this.emitActiveKeys();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const normalized = normalizeControlCode(e.code, e.key);
    if (normalized) {
      this.physicalKeys.delete(normalized);
    }
    this.physicalKeys.delete(e.code);
    this.emitActiveKeys();
  };

  private handleBlur = () => {
    this.physicalKeys.clear();
    this.virtualKeys.clear();
    this.isDragging = false;
    this.emitActiveKeys();
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.physicalKeys.clear();
      this.virtualKeys.clear();
      this.isDragging = false;
      this.emitActiveKeys();
    }
  };

  private handlePointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.callbacks.onPointerLockChange?.(locked);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing') return;
    const sensitivity = 0.0024;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.yaw -= e.movementX * sensitivity;
      this.pitch -= e.movementY * sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 1.25);
    } else if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * sensitivity * 1.35;
      this.pitch -= dy * sensitivity * 1.35;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 1.25);
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (!this.isDragging) return;
    this.isDragging = false;
    // If user performed a clean click (not a drag) in playing mode, optionally enter PointerLock
    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (
      this.mode === 'playing' &&
      moved < 4 &&
      document.pointerLockElement !== this.renderer.domElement &&
      !this.isSoftwareGl
    ) {
      this.renderer.domElement.requestPointerLock?.();
    }
  };

  private handleTouchStart = (e: TouchEvent) => {
    if (this.mode !== 'playing' || e.touches.length === 0) return;
    this.audio.unlock();
    this.isDragging = true;
    this.lastPointerX = e.touches[0].clientX;
    this.lastPointerY = e.touches[0].clientY;
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.mode !== 'playing' || !this.isDragging || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - this.lastPointerX;
    const dy = e.touches[0].clientY - this.lastPointerY;
    this.lastPointerX = e.touches[0].clientX;
    this.lastPointerY = e.touches[0].clientY;
    this.yaw -= dx * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.25, 1.25);
  };

  private handleTouchEnd = () => {
    this.isDragging = false;
  };

  public setMode(mode: WorldMode) {
    this.mode = mode;
    this.physicalKeys.clear();
    this.virtualKeys.clear();
    this.isDragging = false;
    this.emitActiveKeys();

    if (mode === 'playing') {
      this.audio.setPaused(false);
      this.renderer.domElement.focus();
      this.syncFirstPersonCamera(0);
      this.reportZone(true);
    } else {
      this.audio.setPaused(true);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      if (mode === 'title') {
        this.updateTitleFlyover(this.elapsedSeconds);
      }
    }
    this.renderImmediate();
  }

  public setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    if (this.isSoftwareGl) {
      const target = LIGHTING_PROFILES[tod];
      this.currentProfile.sunElevationDeg = target.sunElevationDeg;
      this.currentProfile.sunAzimuthDeg = target.sunAzimuthDeg;
      this.currentProfile.sunIntensity = target.sunIntensity;
      this.currentProfile.hemiIntensity = target.hemiIntensity;
      this.currentProfile.envIntensity = target.envIntensity;
      this.currentProfile.fogDensity = target.fogDensity;
      this.currentProfile.exposure = target.exposure;
      this.currentProfile.lampIntensity = target.lampIntensity;
      this.currentProfile.cloudDensity = target.cloudDensity;
      this.currentProfile.starIntensity = target.starIntensity;
      this.currentProfile.sunDiscIntensity = target.sunDiscIntensity;
      this.currentProfile.sunColor.copy(target.sunColor);
      this.currentProfile.hemiSky.copy(target.hemiSky);
      this.currentProfile.hemiGround.copy(target.hemiGround);
      this.currentProfile.fogColor.copy(target.fogColor);
      this.currentProfile.skyZenith.copy(target.skyZenith);
      this.currentProfile.skyMid.copy(target.skyMid);
      this.currentProfile.skyHorizon.copy(target.skyHorizon);
      this.currentProfile.cloudColor.copy(target.cloudColor);
      this.currentProfile.cloudShadowColor.copy(target.cloudShadowColor);
      this.applyLightingValues(this.currentProfile);
      this.renderImmediate();
    }
  }

  public resetToLandmark(id: string) {
    const lm = LANDMARKS.find((l) => l.id === id) ?? LANDMARKS[0];
    this.playerX = lm.x;
    this.playerZ = lm.z;
    this.playerY = groundHeightAt(lm.x, lm.z);
    this.velocityY = 0;
    this.isGrounded = true;
    this.yaw = lm.yaw;
    this.pitch = lm.pitch;
    this.syncFirstPersonCamera(0);
    this.reportZone(true);
    if (this.mode !== 'title') {
      this.renderImmediate();
    }
  }

  private applyLightingValues(prof: LightingProfile) {
    const clampedElev = Math.max(6, prof.sunElevationDeg);
    const phi = THREE.MathUtils.degToRad(90 - prof.sunElevationDeg);
    const theta = THREE.MathUtils.degToRad(prof.sunAzimuthDeg);
    _sunVec.setFromSphericalCoords(1, phi, theta);

    // Keep shadow directional light slightly above horizon even at Twilight so rim shadows remain well-defined
    const shadowPhi = THREE.MathUtils.degToRad(90 - clampedElev);
    const sx = Math.sin(shadowPhi) * Math.sin(theta);
    const sy = Math.cos(shadowPhi);
    const sz = Math.sin(shadowPhi) * Math.cos(theta);
    this.dirLight.position.set(sx * 75, sy * 75, sz * 75);
    this.dirLight.color.copy(prof.sunColor);
    this.dirLight.intensity = prof.sunIntensity;

    this.hemiLight.color.copy(prof.hemiSky);
    this.hemiLight.groundColor.copy(prof.hemiGround);
    this.hemiLight.intensity = prof.hemiIntensity;
    this.scene.environmentIntensity = prof.envIntensity;

    this.fog.color.copy(prof.fogColor);
    this.fog.density = prof.fogDensity;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(prof.fogColor);
    }

    this.renderer.toneMappingExposure = prof.exposure;

    for (const pt of this.props.lampLights) {
      pt.intensity = prof.lampIntensity;
    }
    const emissiveStrength = prof.lampIntensity > 1 ? 2.6 : 0.1;
    for (const hm of this.props.lampHeadMats) {
      hm.emissiveIntensity = emissiveStrength;
    }
    const glowOpacity = THREE.MathUtils.clamp((prof.lampIntensity - 1.0) / 18.0, 0, 0.92);
    for (const sp of this.props.lampGlowSprites) {
      sp.material.opacity = glowOpacity;
      sp.visible = glowOpacity > 0.02;
    }

    this.skyDome.update({
      elapsed: this.elapsedSeconds,
      sunDir: _sunVec,
      zenithColor: prof.skyZenith,
      midSkyColor: prof.skyMid,
      horizonColor: prof.skyHorizon,
      sunColor: prof.sunColor,
      cloudColor: prof.cloudColor,
      cloudShadowColor: prof.cloudShadowColor,
      cloudDensity: prof.cloudDensity,
      starIntensity: prof.starIntensity,
      sunDiscIntensity: prof.sunDiscIntensity,
    });
  }

  private updateLighting(dt: number) {
    const target = LIGHTING_PROFILES[this.timeOfDay];
    const lambda = 3.2;
    this.currentProfile.sunElevationDeg = THREE.MathUtils.damp(
      this.currentProfile.sunElevationDeg,
      target.sunElevationDeg,
      lambda,
      dt,
    );
    this.currentProfile.sunAzimuthDeg = THREE.MathUtils.damp(
      this.currentProfile.sunAzimuthDeg,
      target.sunAzimuthDeg,
      lambda,
      dt,
    );
    this.currentProfile.sunIntensity = THREE.MathUtils.damp(
      this.currentProfile.sunIntensity,
      target.sunIntensity,
      lambda,
      dt,
    );
    this.currentProfile.hemiIntensity = THREE.MathUtils.damp(
      this.currentProfile.hemiIntensity,
      target.hemiIntensity,
      lambda,
      dt,
    );
    this.currentProfile.envIntensity = THREE.MathUtils.damp(
      this.currentProfile.envIntensity,
      target.envIntensity,
      lambda,
      dt,
    );
    this.currentProfile.fogDensity = THREE.MathUtils.damp(
      this.currentProfile.fogDensity,
      target.fogDensity,
      lambda,
      dt,
    );
    this.currentProfile.exposure = THREE.MathUtils.damp(
      this.currentProfile.exposure,
      target.exposure,
      lambda,
      dt,
    );
    this.currentProfile.lampIntensity = THREE.MathUtils.damp(
      this.currentProfile.lampIntensity,
      target.lampIntensity,
      lambda,
      dt,
    );
    this.currentProfile.cloudDensity = THREE.MathUtils.damp(
      this.currentProfile.cloudDensity,
      target.cloudDensity,
      lambda,
      dt,
    );
    this.currentProfile.starIntensity = THREE.MathUtils.damp(
      this.currentProfile.starIntensity,
      target.starIntensity,
      lambda,
      dt,
    );
    this.currentProfile.sunDiscIntensity = THREE.MathUtils.damp(
      this.currentProfile.sunDiscIntensity,
      target.sunDiscIntensity,
      lambda,
      dt,
    );

    const alpha = 1 - Math.exp(-lambda * dt);
    this.currentProfile.sunColor.lerp(target.sunColor, alpha);
    this.currentProfile.hemiSky.lerp(target.hemiSky, alpha);
    this.currentProfile.hemiGround.lerp(target.hemiGround, alpha);
    this.currentProfile.fogColor.lerp(target.fogColor, alpha);
    this.currentProfile.skyZenith.lerp(target.skyZenith, alpha);
    this.currentProfile.skyMid.lerp(target.skyMid, alpha);
    this.currentProfile.skyHorizon.lerp(target.skyHorizon, alpha);
    this.currentProfile.cloudColor.lerp(target.cloudColor, alpha);
    this.currentProfile.cloudShadowColor.lerp(target.cloudShadowColor, alpha);

    this.applyLightingValues(this.currentProfile);
  }

  private updatePlayer(dt: number) {
    // Keyboard & on-screen look support (Q/E or ArrowLeft/ArrowRight)
    const turnSpeed = 1.65;
    if (this.isControlActive('KeyQ') || this.isControlActive('ArrowLeft')) this.yaw += turnSpeed * dt;
    if (this.isControlActive('KeyE') || this.isControlActive('ArrowRight')) this.yaw -= turnSpeed * dt;

    const move = computeHorizontalMoveVector(this.yaw, {
      forward: this.isControlActive('KeyW') || this.isControlActive('ArrowUp'),
      backward: this.isControlActive('KeyS') || this.isControlActive('ArrowDown'),
      left: this.isControlActive('KeyA'),
      right: this.isControlActive('KeyD'),
      sprint: this.isControlActive('ShiftLeft'),
    });

    let distMoved = 0;
    if (move.moving) {
      const stepX = move.vx * dt;
      const stepZ = move.vz * dt;

      const resolved = resolvePlayerPosition(
        this.playerX + stepX,
        this.playerZ + stepZ,
        this.colliders,
      );
      distMoved = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);
      this.playerX = resolved.x;
      this.playerZ = resolved.z;
      this.bobPhase += distMoved * 2.1;
    }

    // Vertical ground climb + gravity
    const targetGroundY = groundHeightAt(this.playerX, this.playerZ);
    if (!this.isGrounded || this.velocityY > 0) {
      this.velocityY -= 15.5 * dt;
      this.playerY += this.velocityY * dt;
      if (this.playerY <= targetGroundY) {
        this.playerY = targetGroundY;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      // Smoothly climb amphitheater steps and sloped embankment
      this.playerY = THREE.MathUtils.damp(this.playerY, targetGroundY, 14, dt);
    }

    const surface = getSurfaceTypeAt(this.playerX, this.playerZ);
    this.audio.updateSpatial(this.playerX, this.playerZ, distMoved, surface);
    this.syncFirstPersonCamera(distMoved > 0.001 ? Math.sin(this.bobPhase) * 0.032 : 0);
    this.reportZone(false);
  }

  private syncFirstPersonCamera(bobOffsetY: number) {
    this.camera.position.set(this.playerX, this.playerY + PLAYER_EYE_HEIGHT + bobOffsetY, this.playerZ);
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  private reportZone(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastTelemetryTime < 140) return;
    this.lastTelemetryTime = now;
    const zone = getZoneLabelAt(this.playerX, this.playerZ);
    if (force || zone !== this.lastZoneReported) {
      this.lastZoneReported = zone;
      this.callbacks.onZoneChange?.(zone, this.playerY);
    }
  }

  private updateTitleFlyover(elapsed: number) {
    // Sweeping architectural flyover from riverfront SE/SW looking toward stage, colonnade, and mosaic gallery
    const angle = Math.PI * 0.48 + Math.sin(elapsed * 0.14) * 0.42;
    const radius = 29.0;
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const cy = 11.0 + Math.sin(elapsed * 0.25) * 1.2;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 1.2, -3.5);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = Math.max(0, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    const dt = Math.min(rawDt, this.isSoftwareGl ? 0.12 : 0.05);
    this.elapsedSeconds = (nowMs - this.startMs) / 1000;
    const elapsed = this.elapsedSeconds;

    this.updateLighting(dt);
    this.riverbank.updateWater({
      elapsedTime: elapsed,
      sunDir: _sunVec,
      sunColor: this.currentProfile.sunColor,
      skyZenith: this.currentProfile.skyZenith,
      skyHorizon: this.currentProfile.skyHorizon,
    });
    this.props.updateDynamicProps(elapsed);

    if (this.mode === 'title') {
      this.updateTitleFlyover(elapsed);
    } else if (this.mode === 'playing') {
      this.updatePlayer(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.unbindEvents();
    this.audio.dispose();
    this.skyDome.dispose();
    this.amphitheater.dispose();
    this.riverbank.dispose();
    this.props.dispose();
    this.textures.dispose();
    this.envMapTex.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}
