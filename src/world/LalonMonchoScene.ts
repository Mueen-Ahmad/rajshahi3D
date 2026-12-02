import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RiversideAudioEngine } from './ambientAudio';
import { buildAmphitheater } from './builders/buildAmphitheater';
import { buildPropsAndFoliage } from './builders/buildPropsAndFoliage';
import { buildRiverbank } from './builders/buildRiverbank';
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
  fogColor: THREE.Color;
  fogDensity: number;
  exposure: number;
  lampIntensity: number;
  turbidity: number;
  rayleigh: number;
}

const LIGHTING_PROFILES: Record<TimeOfDay, LightingProfile> = {
  morning: {
    sunElevationDeg: 38,
    sunAzimuthDeg: 148,
    sunColor: new THREE.Color(0xfff5e4),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color(0xb8dcf5),
    hemiGround: new THREE.Color(0x6d6a58),
    hemiIntensity: 0.92,
    fogColor: new THREE.Color(0xc2d8e8),
    fogDensity: 0.0022,
    exposure: 1.05,
    lampIntensity: 0.0,
    turbidity: 3.5,
    rayleigh: 1.4,
  },
  golden: {
    sunElevationDeg: 11,
    sunAzimuthDeg: 228,
    sunColor: new THREE.Color(0xffb86c),
    sunIntensity: 2.55,
    hemiSky: new THREE.Color(0x9fb8db),
    hemiGround: new THREE.Color(0x5e4a38),
    hemiIntensity: 0.78,
    fogColor: new THREE.Color(0xd9b89c),
    fogDensity: 0.0028,
    exposure: 1.08,
    lampIntensity: 1.4,
    turbidity: 7.5,
    rayleigh: 2.6,
  },
  twilight: {
    sunElevationDeg: 2.5,
    sunAzimuthDeg: 245,
    sunColor: new THREE.Color(0xf28b5b),
    sunIntensity: 0.95,
    hemiSky: new THREE.Color(0x465d88),
    hemiGround: new THREE.Color(0x28272b),
    hemiIntensity: 0.68,
    fogColor: new THREE.Color(0x3a4761),
    fogDensity: 0.0042,
    exposure: 1.05,
    lampIntensity: 18.0,
    turbidity: 9.5,
    rayleigh: 3.4,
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
  private sky: Sky;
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
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

    // Sky dome + Horizon-matched exponential fog
    this.sky = new Sky();
    this.sky.scale.setScalar(1100);
    this.scene.add(this.sky);

    const initProf = LIGHTING_PROFILES.morning;
    this.currentProfile = {
      ...initProf,
      sunColor: initProf.sunColor.clone(),
      hemiSky: initProf.hemiSky.clone(),
      hemiGround: initProf.hemiGround.clone(),
      fogColor: initProf.fogColor.clone(),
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
    this.dirLight.castShadow = !this.isSoftwareGl;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 160;
    const d = 42;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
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
      this.currentProfile.fogDensity = target.fogDensity;
      this.currentProfile.exposure = target.exposure;
      this.currentProfile.lampIntensity = target.lampIntensity;
      this.currentProfile.turbidity = target.turbidity;
      this.currentProfile.rayleigh = target.rayleigh;
      this.currentProfile.sunColor.copy(target.sunColor);
      this.currentProfile.hemiSky.copy(target.hemiSky);
      this.currentProfile.hemiGround.copy(target.hemiGround);
      this.currentProfile.fogColor.copy(target.fogColor);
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
    const phi = THREE.MathUtils.degToRad(90 - prof.sunElevationDeg);
    const theta = THREE.MathUtils.degToRad(prof.sunAzimuthDeg);
    _sunVec.setFromSphericalCoords(1, phi, theta);

    const uniforms = this.sky.material.uniforms;
    uniforms['sunPosition'].value.copy(_sunVec);
    uniforms['turbidity'].value = prof.turbidity;
    uniforms['rayleigh'].value = prof.rayleigh;
    uniforms['mieCoefficient'].value = 0.006;
    uniforms['mieDirectionalG'].value = 0.82;

    this.dirLight.position.copy(_sunVec).multiplyScalar(75);
    this.dirLight.color.copy(prof.sunColor);
    this.dirLight.intensity = prof.sunIntensity;

    this.hemiLight.color.copy(prof.hemiSky);
    this.hemiLight.groundColor.copy(prof.hemiGround);
    this.hemiLight.intensity = prof.hemiIntensity;

    this.fog.color.copy(prof.fogColor);
    this.fog.density = prof.fogDensity;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(prof.fogColor);
    }

    this.renderer.toneMappingExposure = prof.exposure;

    for (const pt of this.props.lampLights) {
      pt.intensity = prof.lampIntensity;
    }
    const emissiveStrength = prof.lampIntensity > 1 ? 1.4 : 0.1;
    for (const hm of this.props.lampHeadMats) {
      hm.emissiveIntensity = emissiveStrength;
    }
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
    this.currentProfile.turbidity = THREE.MathUtils.damp(
      this.currentProfile.turbidity,
      target.turbidity,
      lambda,
      dt,
    );
    this.currentProfile.rayleigh = THREE.MathUtils.damp(
      this.currentProfile.rayleigh,
      target.rayleigh,
      lambda,
      dt,
    );

    const alpha = 1 - Math.exp(-lambda * dt);
    this.currentProfile.sunColor.lerp(target.sunColor, alpha);
    this.currentProfile.hemiSky.lerp(target.hemiSky, alpha);
    this.currentProfile.hemiGround.lerp(target.hemiGround, alpha);
    this.currentProfile.fogColor.lerp(target.fogColor, alpha);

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
    this.riverbank.updateWater(elapsed);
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
