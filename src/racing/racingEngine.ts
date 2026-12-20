import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CarBuildShared, SupercarRig, createSupercar } from './carModel';
import { MultiplayerClient, RaceTickRacer } from './multiplayerClient';
import { RacingSoundEngine } from './sound';
import {
  AsphaltTexSet,
  createAsphaltTextures,
  createCarbonTexture,
  createGlowSpriteTexture,
  createHeadlightBeamTexture,
  createRadialShadowTexture,
  createSmokeTexture,
} from './textures';
import {
  BuiltTrackData,
  getBuiltTrack,
  getMountainTerrainHeight,
  getTrackHazards,
  isFeatureAt,
  projectOntoTrack,
  sampleTrackAt,
} from './tracks';
import {
  AppScreen,
  CAR_SPECS,
  CameraMode,
  HudSnapshot,
  PlayerPrefs,
  PlowTier,
  RacerState,
  RoomSnapshot,
  SteeringMode,
  TIME_PRESETS,
  TimeOfDay,
  TimeOfDayPreset,
  TrackId,
  getCarSpec,
  loadPrefs,
  savePrefs,
} from './types';
import { BuiltMountainWorld, buildMountainWorld } from './worldBuilder';

const MAX_SMOKE = 180;
const MAX_SPARKS = 90;
const AI_SOLO_NAMES = ['K. Takahashi', 'M. Rossi', 'S. Lindqvist', 'A. Verma', 'J. Morales'];
const AI_SOLO_PAINTS = ['#d92638', '#1d4ed8', '#0f766e', '#e8edf2', '#64748b'];

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface RivalActor {
  state: RacerState;
  rig: SupercarRig;
  targetT: number;
  targetLateral: number;
  targetHeading: number;
  targetPitch: number;
  targetSteer: number;
  renderX: number;
  renderY: number;
  renderZ: number;
  renderHeading: number;
  renderPitch: number;
  wheelSpin: number;
  // Solo AI physics helpers
  aiSpeedMs: number;
  aiLaneTarget: number;
  aiLaneTimer: number;
  aiSkill: number;
  aiNitroTimer: number;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function lerpAngle(a: number, b: number, alpha: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * alpha;
}

const _camGoal = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

export class MountainRacingEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapTimer = 0;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private headlightSpot: THREE.SpotLight;

  private maxAniso: number;
  private asphaltTex: AsphaltTexSet;
  private sharedCarAssets: CarBuildShared;
  private smokeTex: THREE.CanvasTexture;

  private track: BuiltTrackData;
  private world: BuiltMountainWorld;
  private activePreset: TimeOfDayPreset;
  private playerRig: SupercarRig;
  private rivals = new Map<string, RivalActor>();

  private sound: RacingSoundEngine;
  private mp: MultiplayerClient;

  // Particle buffers
  private smokeGeo: THREE.BufferGeometry;
  private smokeMat: THREE.PointsMaterial;
  private smokePos: Float32Array;
  private smokePool: Particle[] = [];
  private smokeCursor = 0;

  private sparkGeo: THREE.BufferGeometry;
  private sparkPos: Float32Array;
  private sparkPool: Particle[] = [];
  private sparkCursor = 0;

  private snowGeo: THREE.BufferGeometry;
  private snowMat: THREE.PointsMaterial;
  private snowPos: Float32Array;
  private snowPool: Particle[] = [];
  private snowCursor = 0;
  private readonly maxSnow = 220;

  // Hazards & snow plow runtime state
  private clearedSnowIds = new Set<number>();
  private snowClearedCount = 0;
  private plowBounce = 0;
  private hazardAlert: string | null = null;
  private hazardAlertTimer = 0;
  private mudSlipActive = false;
  private washboardActive = false;

  // Lifecycle & state
  private disposed = false;
  private frameId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private netSendTimer = 0;

  public prefs: PlayerPrefs;
  private screen: AppScreen = 'garage';
  private isMultiplayer = false;
  private connected = false;
  private myId = 'local';
  private room: RoomSnapshot | null = null;
  private countdownSec = 0;
  private countdownLocalTimer = 0;
  private lastBeepSec = 0;
  private raceElapsedMs = 0;
  private finishedResults: RacerState[] = [];
  private errorMsg: string | null = null;
  private newRecord = false;
  private garageOrbitAngle = 2.48;

  // Input
  private keys = new Set<string>();
  private virtualInput = { throttle: 0, steer: 0, drift: false, nitro: false };

  // Local player kinematics
  private px = 0;
  private py = 0;
  private pz = 0;
  private heading = 0;
  private pitch = 0;
  private vx = 0;
  private vz = 0;
  private speedMs = 0;
  private trackT = 0.015;
  private totalS = 0;
  private lap = 1;
  private lateral = 0;
  private steerVisual = 0;
  private throttleInput = 0;
  private brakeActive = false;
  private wheelSpin = 0;
  private suspRoll = 0;
  private suspPitch = 0;
  private shakeAmp = 0;
  private drifting = false;
  private nitroPct = 0.65;
  private nitroActive = false;
  private wrongWay = false;
  private topSpeedKmh = 0;
  private driftTimeSec = 0;
  private raceFinishedLocal = false;
  private localFinishTimeMs: number | null = null;
  private bumpCooldown = 0;
  private currentPosition = 1;
  private totalLaps = 1;
  private lastCamMode: CameraMode = 'chase';

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.prefs = loadPrefs();
    this.sound = new RacingSoundEngine(this.prefs.muted);
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.activePreset = TIME_PRESETS.find((p) => p.id === this.prefs.timeOfDay) ?? TIME_PRESETS[1];
    this.scene.background = new THREE.Color(this.activePreset.fogColor);
    this.scene.fog = new THREE.FogExp2(this.activePreset.fogColor, this.activePreset.fogDensity);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.35, 2800);

    // Three-point alpine motorsport lighting rig
    this.hemiLight = new THREE.HemisphereLight(
      this.activePreset.hemiSky,
      this.activePreset.hemiGround,
      this.activePreset.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(this.activePreset.sunColor, this.activePreset.sunIntensity);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    this.sunLight.shadow.camera.left = -90;
    this.sunLight.shadow.camera.right = 90;
    this.sunLight.shadow.camera.top = 90;
    this.sunLight.shadow.camera.bottom = -90;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(this.activePreset.rimColor, this.activePreset.rimIntensity);
    this.rimLight.position.set(-120, 80, -140);
    this.scene.add(this.rimLight);

    // Real forward headlight beam illuminating mountain asphalt ahead without blocking the camera
    this.headlightSpot = new THREE.SpotLight(
      '#e0f2fe',
      this.activePreset.headlightAlpha * 165,
      105,
      Math.PI * 0.24,
      0.78,
      1.15,
    );
    this.headlightSpot.castShadow = false;
    this.scene.add(this.headlightSpot);
    this.scene.add(this.headlightSpot.target);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.asphaltTex = createAsphaltTextures(this.maxAniso);
    this.sharedCarAssets = {
      carbonTex: createCarbonTexture(this.maxAniso),
      shadowTex: createRadialShadowTexture(),
      glowTex: createGlowSpriteTexture(),
      headlightBeamTex: createHeadlightBeamTexture(),
    };
    this.smokeTex = createSmokeTexture();

    this.track = getBuiltTrack(this.prefs.trackId);
    this.totalLaps = this.track.def.defaultLaps;
    this.world = buildMountainWorld(this.track, this.asphaltTex, this.maxAniso, this.activePreset);
    this.scene.add(this.world.group);

    this.playerRig = createSupercar(this.prefs.carId, this.prefs.paintHex, this.sharedCarAssets);
    this.playerRig.setHeadlightAlpha(this.activePreset.headlightAlpha);
    this.playerRig.setPlow(this.prefs.plowTier, this.prefs.plowAngleDeg);
    this.scene.add(this.playerRig.root);
    this.placePlayerAtStartGrid(0);

    // Smoke & Spark particles
    this.smokePos = new Float32Array(MAX_SMOKE * 3);
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokePos[i * 3 + 1] = -999;
      this.smokePool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
    }
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePos, 3));
    const isDirtInit = this.track.def.surface === 'dirt';
    this.smokeMat = new THREE.PointsMaterial({
      map: this.smokeTex,
      color: isDirtInit ? '#c4986a' : '#dce4ed',
      size: isDirtInit ? 2.4 : 1.55,
      transparent: true,
      opacity: isDirtInit ? 0.58 : 0.45,
      depthWrite: false,
    });
    const smokePoints = new THREE.Points(this.smokeGeo, this.smokeMat);
    smokePoints.frustumCulled = false;
    this.scene.add(smokePoints);

    this.sparkPos = new Float32Array(MAX_SPARKS * 3);
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkPos[i * 3 + 1] = -999;
      this.sparkPool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35 });
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    const sparkPoints = new THREE.Points(
      this.sparkGeo,
      new THREE.PointsMaterial({
        color: '#ffcf54',
        size: 0.55,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sparkPoints.frustumCulled = false;
    this.scene.add(sparkPoints);

    // Bright directional snow-spray particles blasted sideways by the angled Snow Plow blade!
    this.snowPos = new Float32Array(this.maxSnow * 3);
    for (let i = 0; i < this.maxSnow; i++) {
      this.snowPos[i * 3 + 1] = -999;
      this.snowPool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.7 });
    }
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      map: this.smokeTex,
      color: '#f0f9ff',
      size: 1.95,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    snowPoints.frustumCulled = false;
    this.scene.add(snowPoints);

    // WebSocket multiplayer client
    this.mp = new MultiplayerClient({
      onConnectionChange: (c) => {
        this.connected = c;
        this.emitHud();
      },
      onWelcome: (id) => {
        this.myId = id;
        this.emitHud();
      },
      onRoomSnapshot: (room) => this.handleRoomSnapshot(room),
      onCountdown: (sec) => {
        if (sec !== this.countdownSec && sec > 0) {
          this.sound.unlock();
          this.sound.playCountdownBeep(false);
        }
        this.countdownSec = sec;
        this.emitHud();
      },
      onTick: (elapsedMs, racers) => this.handleServerTick(elapsedMs, racers),
      onRacerFinished: (racerId, _name, finishTimeMs) => {
        if (racerId === this.myId && !this.raceFinishedLocal) {
          this.raceFinishedLocal = true;
          this.localFinishTimeMs = finishTimeMs;
          this.recordPersonalBest(finishTimeMs);
          this.sound.playFinishFanfare();
        }
      },
      onRaceFinished: (room) => {
        this.room = room;
        this.finishedResults = [...room.racers].sort((a, b) => a.position - b.position);
        this.screen = 'results';
        this.playerRig.setCockpitHide('chase');
        this.sound.updateContinuous(false, 0, false, false);
        this.sound.playFinishFanfare();
        this.emitHud();
      },
      onRoomLeft: () => {
        this.room = null;
        this.isMultiplayer = false;
        this.screen = 'garage';
        this.clearRivals();
        this.playerRig.setCockpitHide('chase');
        this.placePlayerAtStartGrid(0);
        this.emitHud();
      },
      onError: (msg) => {
        this.errorMsg = msg;
        this.emitHud();
        window.setTimeout(() => {
          if (this.errorMsg === msg) {
            this.errorMsg = null;
            this.emitHud();
          }
        }, 4000);
      },
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.applyTimeOfDay(this.prefs.timeOfDay);
    this.emitHud();
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
    if (canvas) this.drawMinimap();
  }

  private handleContextLost = (e: Event) => e.preventDefault();

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth);
    const height = Math.max(240, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.sound.unlock();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) && this.screen === 'racing') {
      e.preventDefault();
    }
    if (code === 'KeyC' && !e.repeat && this.screen === 'racing') {
      this.cycleCameraMode();
    }
    if (code === 'KeyH' && !e.repeat && this.screen === 'racing') {
      this.sound.playHorn();
    }
    if (code === 'KeyR' && !e.repeat && this.screen === 'racing') {
      this.respawnOnTrackCenter();
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  public setVirtualInput(patch: Partial<{ throttle: number; steer: number; drift: boolean; nitro: boolean }>): void {
    this.sound.unlock();
    this.virtualInput = { ...this.virtualInput, ...patch };
  }

  public honk(): void {
    this.sound.unlock();
    this.sound.playHorn();
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.prefs.muted = !this.prefs.muted;
    this.sound.setMuted(this.prefs.muted);
    savePrefs(this.prefs);
    this.emitHud();
  }

  public setDriverName(name: string): void {
    this.prefs.name = name.trim().slice(0, 18) || 'Driver';
    savePrefs(this.prefs);
    if (this.room && this.screen === 'lobby') {
      this.mp.updatePlayer(this.prefs.name, this.prefs.carId, this.prefs.paintHex);
    }
    this.emitHud();
  }

  public selectCar(carId: PlayerPrefs['carId']): void {
    this.prefs.carId = carId;
    const spec = getCarSpec(carId);
    this.prefs.paintHex = spec.defaultPaint;
    savePrefs(this.prefs);
    this.rebuildPlayerCar();
    if (this.room && this.screen === 'lobby') {
      this.mp.updatePlayer(this.prefs.name, this.prefs.carId, this.prefs.paintHex);
    }
    this.emitHud();
  }

  public selectPaint(hex: string): void {
    this.prefs.paintHex = hex;
    savePrefs(this.prefs);
    this.playerRig.setPaint(hex);
    if (this.room && this.screen === 'lobby') {
      this.mp.updatePlayer(this.prefs.name, this.prefs.carId, this.prefs.paintHex);
    }
    this.emitHud();
  }

  public selectTrack(trackId: TrackId): void {
    if (this.room && this.screen === 'lobby' && this.room.hostId === this.myId) {
      this.mp.updateConfig(trackId, this.prefs.timeOfDay);
    }
    if (this.prefs.trackId === trackId) return;
    this.prefs.trackId = trackId;
    savePrefs(this.prefs);
    this.rebuildWorld(trackId);
    this.emitHud();
  }

  public selectTimeOfDay(tod: TimeOfDay): void {
    this.prefs.timeOfDay = tod;
    savePrefs(this.prefs);
    this.applyTimeOfDay(tod);
    if (this.room && this.screen === 'lobby' && this.room.hostId === this.myId) {
      this.mp.updateConfig(this.prefs.trackId, tod);
    }
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode): void {
    this.prefs.cameraMode = mode;
    savePrefs(this.prefs);
    if (this.screen === 'racing') {
      this.playerRig.setCockpitHide(mode);
    }
    this.emitHud();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'cockpit', 'hood'];
    const idx = order.indexOf(this.prefs.cameraMode);
    this.setCameraMode(order[(idx + 1) % order.length]);
  }

  public setSteeringMode(mode: SteeringMode): void {
    this.prefs.steeringMode = mode;
    this.virtualInput = { throttle: 0, steer: 0, drift: false, nitro: false };
    savePrefs(this.prefs);
    this.emitHud();
  }

  public setPlowTier(tier: PlowTier): void {
    this.prefs.plowTier = tier;
    savePrefs(this.prefs);
    this.playerRig.setPlow(tier, this.prefs.plowAngleDeg);
    this.emitHud();
  }

  public setPlowAngle(angleDeg: number): void {
    const clamped = Math.max(-35, Math.min(35, Math.round(angleDeg)));
    this.prefs.plowAngleDeg = clamped;
    savePrefs(this.prefs);
    this.playerRig.setPlow(this.prefs.plowTier, clamped);
    this.emitHud();
  }

  // ---- Mode Launchers ----

  public startSoloRace(): void {
    this.sound.unlock();
    this.isMultiplayer = false;
    this.room = null;
    this.clearRivals();
    this.rebuildWorld(this.prefs.trackId);
    this.world.resetHazards();
    this.clearedSnowIds.clear();
    this.snowClearedCount = 0;
    this.hazardAlert = null;
    this.hazardAlertTimer = 0;
    this.totalLaps = this.track.def.defaultLaps;
    this.spawnSoloRivals();
    this.resetRaceMetrics();
    this.placePlayerAtStartGrid(0);
    this.screen = 'racing';
    this.countdownSec = 3;
    this.countdownLocalTimer = 3.0;
    this.lastBeepSec = 4;
    this.playerRig.setCockpitHide(this.prefs.cameraMode);
    if (this.prefs.cameraMode === 'chase') {
      const fx = Math.sin(this.heading);
      const fz = Math.cos(this.heading);
      this.camera.position.set(this.px - fx * 7.2, this.py + 2.65, this.pz - fz * 7.2);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.px + fx * 8, this.py + 1.1, this.pz + fz * 8);
    }
    this.emitHud();
  }

  public quickMatch(): void {
    this.sound.unlock();
    this.errorMsg = null;
    this.isMultiplayer = true;
    this.mp.quickMatch(this.prefs.name, this.prefs.carId, this.prefs.paintHex, this.prefs.trackId, this.prefs.timeOfDay);
  }

  public createPrivateRoom(): void {
    this.sound.unlock();
    this.errorMsg = null;
    this.isMultiplayer = true;
    this.mp.createRoom(this.prefs.name, this.prefs.carId, this.prefs.paintHex, this.prefs.trackId, this.prefs.timeOfDay);
  }

  public joinPrivateRoom(code: string): void {
    this.sound.unlock();
    this.errorMsg = null;
    this.isMultiplayer = true;
    this.mp.joinRoom(code.trim().toUpperCase(), this.prefs.name, this.prefs.carId, this.prefs.paintHex);
  }

  public startMultiplayerRace(): void {
    this.sound.unlock();
    this.mp.startRace();
  }

  public rematch(): void {
    this.sound.unlock();
    if (this.isMultiplayer && this.room) {
      this.mp.rematch();
    } else {
      this.startSoloRace();
    }
  }

  public returnToGarage(): void {
    if (this.isMultiplayer && this.room) {
      this.mp.leaveRoom();
    }
    this.isMultiplayer = false;
    this.room = null;
    this.screen = 'garage';
    this.clearRivals();
    this.sound.updateContinuous(false, 0, false, false);
    this.playerRig.setCockpitHide('chase');
    this.placePlayerAtStartGrid(0);
    this.emitHud();
  }

  private handleRoomSnapshot(room: RoomSnapshot): void {
    const prevTrack = this.track.def.id;
    this.room = room;
    this.totalLaps = room.laps;
    this.isMultiplayer = true;

    if (room.trackId !== prevTrack) {
      this.prefs.trackId = room.trackId;
      this.rebuildWorld(room.trackId);
    }
    if (room.timeOfDay !== this.activePreset.id) {
      this.prefs.timeOfDay = room.timeOfDay;
      this.applyTimeOfDay(room.timeOfDay);
    }

    if (room.status === 'lobby') {
      this.screen = 'lobby';
      this.clearRivals();
      this.placePlayerAtStartGrid(0);
      this.playerRig.setCockpitHide('chase');
      this.sound.updateContinuous(false, 0, false, false);
    } else if (room.status === 'countdown') {
      this.resetRaceMetrics();
      const me = room.racers.find((r) => r.id === this.myId);
      this.placePlayerAtStartGrid(me ? me.gridSlot : 0);
      this.syncRivalModels(room.racers);
      this.screen = 'racing';
      this.countdownSec = room.countdownSec;
      this.playerRig.setCockpitHide(this.prefs.cameraMode);
    } else if (room.status === 'racing') {
      if (this.countdownSec > 0) {
        this.countdownSec = 0;
        this.sound.playCountdownBeep(true);
      }
      this.syncRivalModels(room.racers);
      this.screen = 'racing';
      this.playerRig.setCockpitHide(this.prefs.cameraMode);
    } else if (room.status === 'finished') {
      this.finishedResults = [...room.racers].sort((a, b) => a.position - b.position);
      this.screen = 'results';
      this.playerRig.setCockpitHide('chase');
      this.sound.updateContinuous(false, 0, false, false);
    }
    this.emitHud();
  }

  private handleServerTick(elapsedMs: number, tickRacers: RaceTickRacer[]): void {
    this.raceElapsedMs = elapsedMs;
    const room = this.room;
    if (!room) return;

    for (const tr of tickRacers) {
      if (tr.id === this.myId) {
        this.currentPosition = tr.position;
        continue;
      }
      const rival = this.rivals.get(tr.id);
      if (!rival) continue;
      Object.assign(rival.state, tr);
      rival.targetT = tr.t;
      rival.targetLateral = tr.lateral;
      rival.targetHeading = tr.heading;
      rival.targetPitch = tr.pitch;
      rival.targetSteer = tr.steer;
    }
  }

  private syncRivalModels(racers: RacerState[]): void {
    const aliveIds = new Set<string>();
    for (const r of racers) {
      if (r.id === this.myId) continue;
      aliveIds.add(r.id);
      const existing = this.rivals.get(r.id);
      if (existing) {
        existing.state = { ...r };
        existing.targetT = r.t;
        existing.targetLateral = r.lateral;
        continue;
      }
      const rig = createSupercar(r.carId, r.paintHex, this.sharedCarAssets, {
        name: r.name,
        isAI: r.isAI,
      });
      rig.setHeadlightAlpha(this.activePreset.headlightAlpha);
      const sp = sampleTrackAt(this.track, r.t);
      const x = sp.pos.x + sp.right.x * r.lateral;
      const y = sp.pos.y;
      const z = sp.pos.z + sp.right.z * r.lateral;
      rig.root.position.set(x, y, z);
      rig.root.rotation.set(0, r.heading, 0);
      this.scene.add(rig.root);

      this.rivals.set(r.id, {
        state: { ...r },
        rig,
        targetT: r.t,
        targetLateral: r.lateral,
        targetHeading: r.heading,
        targetPitch: r.pitch,
        targetSteer: r.steer,
        renderX: x,
        renderY: y,
        renderZ: z,
        renderHeading: r.heading,
        renderPitch: r.pitch,
        wheelSpin: 0,
        aiSpeedMs: 0,
        aiLaneTarget: r.lateral,
        aiLaneTimer: 1.5,
        aiSkill: 0.86,
        aiNitroTimer: 0,
      });
    }
    for (const [id, rv] of this.rivals.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(rv.rig.root);
        rv.rig.dispose();
        this.rivals.delete(id);
      }
    }
  }

  private spawnSoloRivals(): void {
    this.clearRivals();
    const gridCount = 5;
    for (let i = 0; i < gridCount; i++) {
      const slot = i + 1;
      const spec = CAR_SPECS[i % CAR_SPECS.length];
      const spPos = this.gridSpawnForSlot(slot);
      const sp = sampleTrackAt(this.track, spPos.t);
      const x = sp.pos.x + sp.right.x * spPos.lateral;
      const z = sp.pos.z + sp.right.z * spPos.lateral;
      const heading = Math.atan2(sp.tangent.x, sp.tangent.z);
      const id = `solo-ai-${i}`;
      const rig = createSupercar(spec.id, AI_SOLO_PAINTS[i % AI_SOLO_PAINTS.length], this.sharedCarAssets, {
        name: AI_SOLO_NAMES[i],
        isAI: true,
      });
      rig.setHeadlightAlpha(this.activePreset.headlightAlpha);
      rig.root.position.set(x, sp.pos.y, z);
      rig.root.rotation.y = heading;
      this.scene.add(rig.root);

      this.rivals.set(id, {
        state: {
          id,
          name: AI_SOLO_NAMES[i],
          isAI: true,
          carId: spec.id,
          paintHex: AI_SOLO_PAINTS[i % AI_SOLO_PAINTS.length],
          ready: true,
          s: 0,
          lap: 1,
          t: spPos.t,
          lateral: spPos.lateral,
          speedKmh: 0,
          heading,
          pitch: sp.pitch,
          steer: 0,
          drifting: false,
          nitroActive: false,
          finished: false,
          finishTimeMs: null,
          topSpeedKmh: 0,
          driftTimeSec: 0,
          position: slot + 1,
          connected: true,
          gridSlot: slot,
        },
        rig,
        targetT: spPos.t,
        targetLateral: spPos.lateral,
        targetHeading: heading,
        targetPitch: sp.pitch,
        targetSteer: 0,
        renderX: x,
        renderY: sp.pos.y,
        renderZ: z,
        renderHeading: heading,
        renderPitch: sp.pitch,
        wheelSpin: 0,
        aiSpeedMs: 0,
        aiLaneTarget: spPos.lateral * 0.7,
        aiLaneTimer: 1.4 + Math.random() * 2,
        aiSkill: 0.78 + (i % 4) * 0.052,
        aiNitroTimer: 0,
      });
    }
  }

  private clearRivals(): void {
    for (const rv of this.rivals.values()) {
      this.scene.remove(rv.rig.root);
      rv.rig.dispose();
    }
    this.rivals.clear();
  }

  private rebuildPlayerCar(): void {
    const pos = this.playerRig.root.position.clone();
    const rot = this.playerRig.root.rotation.y;
    this.scene.remove(this.playerRig.root);
    this.playerRig.dispose();
    this.playerRig = createSupercar(this.prefs.carId, this.prefs.paintHex, this.sharedCarAssets);
    this.playerRig.setHeadlightAlpha(this.activePreset.headlightAlpha);
    this.playerRig.setPlow(this.prefs.plowTier, this.prefs.plowAngleDeg);
    this.playerRig.root.position.copy(pos);
    this.playerRig.root.rotation.y = rot;
    this.scene.add(this.playerRig.root);
  }

  private rebuildWorld(trackId: TrackId): void {
    this.scene.remove(this.world.group);
    this.world.dispose();
    this.track = getBuiltTrack(trackId);
    this.totalLaps = this.track.def.defaultLaps;
    this.world = buildMountainWorld(this.track, this.asphaltTex, this.maxAniso, this.activePreset);
    this.scene.add(this.world.group);
    const isDirt = this.track.def.surface === 'dirt';
    this.smokeMat.color.set(isDirt ? '#c4986a' : '#dce4ed');
    this.smokeMat.size = isDirt ? 2.4 : 1.55;
    this.smokeMat.opacity = isDirt ? 0.58 : 0.45;
    this.placePlayerAtStartGrid(0);
    this.drawMinimap();
  }

  private applyTimeOfDay(tod: TimeOfDay): void {
    const preset = TIME_PRESETS.find((p) => p.id === tod) ?? TIME_PRESETS[1];
    this.activePreset = preset;
    this.scene.background = new THREE.Color(preset.fogColor);
    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;
    this.sunLight.color.set(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;
    this.rimLight.color.set(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity;
    this.headlightSpot.intensity = preset.headlightAlpha * 165;
    this.renderer.toneMappingExposure = preset.exposure;
    this.world.applyTimeOfDay(preset);
    this.playerRig.setHeadlightAlpha(preset.headlightAlpha);
    for (const rv of this.rivals.values()) rv.rig.setHeadlightAlpha(preset.headlightAlpha);
  }

  private gridSpawnForSlot(slot: number): { t: number; lateral: number } {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const lateral = side * 4.2;
    const backMeters = row * 7.5 + 2.5;
    const rawT = this.track.def.isLoop
      ? (1 - backMeters / this.track.totalLength) % 1
      : Math.max(0.004, 0.015 - backMeters / this.track.totalLength);
    return { t: rawT, lateral };
  }

  private placePlayerAtStartGrid(slot: number): void {
    const g = this.gridSpawnForSlot(slot);
    const sp = sampleTrackAt(this.track, g.t);
    this.trackT = g.t;
    this.lateral = g.lateral;
    this.px = sp.pos.x + sp.right.x * g.lateral;
    this.py = sp.pos.y;
    this.pz = sp.pos.z + sp.right.z * g.lateral;
    this.heading = Math.atan2(sp.tangent.x, sp.tangent.z);
    this.pitch = sp.pitch;
    this.vx = 0;
    this.vz = 0;
    this.speedMs = 0;
    this.totalS = 0;
    this.lap = 1;
    this.steerVisual = 0;
    this.suspRoll = 0;
    this.suspPitch = 0;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.set(-this.pitch, this.heading, 0, 'YXZ');
  }

  private resetRaceMetrics(): void {
    this.raceElapsedMs = 0;
    this.topSpeedKmh = 0;
    this.driftTimeSec = 0;
    this.nitroPct = 0.7;
    this.nitroActive = false;
    this.drifting = false;
    this.wrongWay = false;
    this.raceFinishedLocal = false;
    this.localFinishTimeMs = null;
    this.newRecord = false;
    this.finishedResults = [];
    this.currentPosition = 1;
  }

  private respawnOnTrackCenter(): void {
    const sp = sampleTrackAt(this.track, this.trackT);
    this.px = sp.pos.x;
    this.py = sp.pos.y;
    this.pz = sp.pos.z;
    this.heading = Math.atan2(sp.tangent.x, sp.tangent.z);
    this.vx = 0;
    this.vz = 0;
    this.speedMs = 0;
  }

  private recordPersonalBest(ms: number): void {
    const prev = this.prefs.bestTimesMs[this.track.def.id];
    if (!prev || ms < prev) {
      this.prefs.bestTimesMs[this.track.def.id] = ms;
      this.newRecord = true;
      savePrefs(this.prefs);
    }
  }

  private emitSmoke(x: number, y: number, z: number): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = (Math.random() - 0.5) * 2.2;
    p.vy = 1.4 + Math.random() * 1.4;
    p.vz = (Math.random() - 0.5) * 2.2;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.35;
  }

  private emitSpark(x: number, y: number, z: number, nx: number, nz: number): void {
    for (let i = 0; i < 4; i++) {
      const p = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = nx * (5 + Math.random() * 6) + (Math.random() - 0.5) * 5;
      p.vy = 2.5 + Math.random() * 4;
      p.vz = nz * (5 + Math.random() * 6) + (Math.random() - 0.5) * 5;
      p.life = 0;
      p.maxLife = 0.25 + Math.random() * 0.2;
    }
  }

  private emitSnowSpray(x: number, y: number, z: number, castX: number, castZ: number, power: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.snowPool[this.snowCursor];
      this.snowCursor = (this.snowCursor + 1) % this.maxSnow;
      p.x = x + (Math.random() - 0.5) * 1.4;
      p.y = y + 0.18 + Math.random() * 0.45;
      p.z = z + (Math.random() - 0.5) * 1.4;
      p.vx = castX * (5 + Math.random() * 9) * power + (Math.random() - 0.5) * 3.5;
      p.vy = 3.2 + Math.random() * 5.2 * power;
      p.vz = castZ * (5 + Math.random() * 9) * power + (Math.random() - 0.5) * 3.5;
      p.life = 0;
      p.maxLife = 0.48 + Math.random() * 0.42;
    }
  }

  private stepLocalPlayer(dt: number): void {
    const spec = getCarSpec(this.prefs.carId);

    let throttle = this.virtualInput.throttle;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    else if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle = -1;

    let rawSteer = this.virtualInput.steer;
    let keySteer = false;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      rawSteer = 1;
      keySteer = true;
    } else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      rawSteer = -1;
      keySteer = true;
    }

    const wantDrift = this.keys.has('Space') || this.virtualInput.drift;
    const wantNitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualInput.nitro;

    // Smooth steering wheel feel with high-speed stability
    const steerResp = keySteer ? 7.2 : Math.abs(rawSteer) > 0.01 ? 18 : 6.2;
    this.steerVisual = THREE.MathUtils.damp(this.steerVisual, rawSteer, steerResp, dt);
    const steer = this.steerVisual;

    this.throttleInput = throttle;
    const minNitroThreshold = this.nitroActive ? 0.004 : 0.05;
    const wasNitroActive = this.nitroActive;
    this.nitroActive = wantNitro && this.nitroPct >= minNitroThreshold && throttle >= 0 && !this.raceFinishedLocal;
    if (this.nitroActive) {
      this.nitroPct = Math.max(0, this.nitroPct - dt * 0.24);
      if (!wasNitroActive) {
        this.shakeAmp = Math.max(this.shakeAmp, 0.22);
      }
    } else {
      // Passive trickle recharge + bigger boost when drifting!
      this.nitroPct = Math.min(1, this.nitroPct + dt * 0.032);
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    let vFwd = this.vx * fwdX + this.vz * fwdZ;
    let vLat = this.vx * rightX + this.vz * rightZ;

    this.brakeActive = (throttle < 0 && vFwd > 2) || wantDrift;

    const maxMs = (spec.topSpeedKmh / 3.6) * (this.nitroActive ? spec.nitroPower : 1.0);
    const accel = spec.accel * (this.nitroActive ? 2.15 : 1.0);
    const effectiveThrottle = this.nitroActive ? 1 : throttle;
    if (this.nitroActive && !wasNitroActive && vFwd < maxMs * 0.92) {
      vFwd += 3.8;
    }
    if (effectiveThrottle > 0) {
      vFwd += effectiveThrottle * accel * dt;
    } else if (effectiveThrottle < 0) {
      const bForce = vFwd > 0.5 ? accel * 1.9 : accel * 0.65;
      vFwd -= bForce * dt;
    }

    // Slope gravity feel (climbing slows slightly, diving accelerates fast!)
    vFwd -= Math.sin(this.pitch) * 6.2 * dt;

    const drag = this.nitroActive ? 0.08 : throttle === 0 ? 0.85 : 0.22;
    vFwd *= Math.exp(-drag * dt);
    vFwd = THREE.MathUtils.clamp(vFwd, -24, maxMs);

    const speedAbs = Math.abs(vFwd);
    const dirSign = vFwd >= -0.4 ? 1 : -1;
    // Slight high-speed steering damping so mountain straights feel planted
    const speedTurnScale = Math.min(1, speedAbs / 8) * (1 - Math.min(0.42, (speedAbs / 90) * 0.42));
    const driftTurnBoost = wantDrift ? 1.48 : 1.0;
    const turnRate = 1.95 * spec.handling * driftTurnBoost * speedTurnScale;
    this.heading += steer * turnRate * dirSign * dt;

    const nfX = Math.sin(this.heading);
    const nfZ = Math.cos(this.heading);
    const nrX = Math.cos(this.heading);
    const nrZ = -Math.sin(this.heading);

    const isDirt = this.track.def.surface === 'dirt';
    const plowTier = this.prefs.plowTier;
    const plowMassFactor = plowTier === 'heavy' ? 0.96 : plowTier === 'steel' ? 0.98 : 1.0;
    const latDampBase = wantDrift ? (isDirt ? 1.75 : 2.1) : (isDirt ? 6.6 : 9.2) * spec.grip;
    const latDamp = this.mudSlipActive ? latDampBase * 0.46 : latDampBase;
    vLat *= Math.exp(-latDamp * dt);
    if (wantDrift && Math.abs(steer) > 0.12 && speedAbs > 16) {
      vLat -= steer * (isDirt ? 6.4 : 5.6) * dt;
    }

    this.vx = nfX * vFwd * plowMassFactor + nrX * vLat;
    this.vz = nfZ * vFwd * plowMassFactor + nrZ * vLat;
    this.speedMs = Math.hypot(this.vx, this.vz);
    const kmh = Math.round(this.speedMs * 3.6);
    if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Project onto mountain highway spline for exact height, progress, lap & guardrail collision!
    const prevT = this.trackT;
    const proj = projectOntoTrack(this.track, this.px, this.pz, prevT, 34);
    this.trackT = proj.t;
    this.py = proj.sample.pos.y;
    this.pitch = proj.sample.pitch;
    this.lateral = proj.lateral;

    // Wrong-way check
    const align = nfX * proj.sample.tangent.x + nfZ * proj.sample.tangent.z;
    this.wrongWay = align < -0.35 && this.speedMs > 8;

    // Track spline progress (handling closed loops safely!)
    let dtProgress = this.trackT - prevT;
    if (this.track.def.isLoop) {
      if (dtProgress < -0.5) dtProgress += 1;
      else if (dtProgress > 0.5) dtProgress -= 1;
    }
    this.totalS = Math.max(0, this.totalS + dtProgress);
    this.lap = this.track.def.isLoop
      ? Math.min(this.totalLaps, Math.floor(this.totalS) + 1)
      : 1;

    // Steel highway guardrail collision + spark burst!
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    const maxLat = this.track.def.halfWidth - 1.15;
    if (Math.abs(this.lateral) > maxLat) {
      const side = Math.sign(this.lateral);
      const excess = Math.abs(this.lateral) - maxLat;
      this.px -= proj.sample.right.x * side * excess;
      this.pz -= proj.sample.right.z * side * excess;
      this.lateral = side * maxLat;

      const vn = this.vx * proj.sample.right.x * side + this.vz * proj.sample.right.z * side;
      if (vn > 0) {
        this.vx -= proj.sample.right.x * side * vn * 1.45;
        this.vz -= proj.sample.right.z * side * vn * 1.45;
        this.vx *= 0.92;
        this.vz *= 0.92;
        if (this.bumpCooldown <= 0 && vn > 3) {
          this.sound.playBump(Math.min(1, vn / 18));
          this.shakeAmp = Math.min(0.42, vn * 0.025);
          this.emitSpark(this.px, this.py + 0.55, this.pz, -proj.sample.right.x * side, -proj.sample.right.z * side);
          this.bumpCooldown = 0.22;
        }
      }
    }

    // Soft car-to-car bump check
    for (const rv of this.rivals.values()) {
      const dx = this.px - rv.renderX;
      const dz = this.pz - rv.renderZ;
      const d = Math.hypot(dx, dz);
      if (d > 0.1 && d < 2.6) {
        const nx = dx / d;
        const nz = dz / d;
        const push = (2.6 - d) * 0.55;
        this.px += nx * push;
        this.pz += nz * push;
        this.vx += nx * 4.5;
        this.vz += nz * 4.5;
        if (this.bumpCooldown <= 0) {
          this.sound.playBump(0.55);
          this.shakeAmp = 0.24;
          this.emitSpark((this.px + rv.renderX) * 0.5, this.py + 0.6, (this.pz + rv.renderZ) * 0.5, nx, nz);
          this.bumpCooldown = 0.35;
        }
      }
    }

    // Re-clamp guardrail boundary AFTER rival bumps so cars can never be shoved into mountainsides
    const postBumpProj = projectOntoTrack(this.track, this.px, this.pz, this.trackT, 18);
    const hardMaxLat = this.track.def.halfWidth - 1.3;
    if (Math.abs(postBumpProj.lateral) > hardMaxLat) {
      const side = Math.sign(postBumpProj.lateral);
      const excess = Math.abs(postBumpProj.lateral) - hardMaxLat;
      this.px -= postBumpProj.sample.right.x * side * excess;
      this.pz -= postBumpProj.sample.right.z * side * excess;
      this.py = postBumpProj.sample.pos.y;
      this.trackT = postBumpProj.t;
      this.lateral = side * hardMaxLat;
      const vn = this.vx * postBumpProj.sample.right.x * side + this.vz * postBumpProj.sample.right.z * side;
      if (vn > 0) {
        this.vx -= postBumpProj.sample.right.x * side * vn * 1.15;
        this.vz -= postBumpProj.sample.right.z * side * vn * 1.15;
      }
    }

    // Drift state, dust trail & Nitro charging
    const slip = this.speedMs > 12 ? Math.abs(vLat) / this.speedMs : 0;
    this.drifting = this.speedMs > 14 && (wantDrift || slip > 0.22);
    if (this.drifting) {
      this.driftTimeSec += dt;
      this.nitroPct = Math.min(1, this.nitroPct + spec.driftCharge * dt);
      if (Math.random() < (isDirt ? 0.92 : 0.72)) {
        this.emitSmoke(this.px - nfX * 1.4 - nrX * 0.85, this.py + 0.22, this.pz - nfZ * 1.4 - nrZ * 0.85);
        this.emitSmoke(this.px - nfX * 1.4 + nrX * 0.85, this.py + 0.22, this.pz - nfZ * 1.4 + nrZ * 0.85);
      }
    } else if (isDirt && this.speedMs > 10 && Math.random() < Math.min(0.65, this.speedMs / 65)) {
      // Kacha Rasta kicks up warm dusty plumes behind rear wheels at speed
      this.emitSmoke(this.px - nfX * 1.5 - nrX * 0.85, this.py + 0.2, this.pz - nfZ * 1.5 - nrZ * 0.85);
      this.emitSmoke(this.px - nfX * 1.5 + nrX * 0.85, this.py + 0.2, this.pz - nfZ * 1.5 + nrZ * 0.85);
    }

    // 6. Track Hazards & Heavy Snow-Clearing Physics!
    this.hazardAlertTimer = Math.max(0, this.hazardAlertTimer - dt);
    if (this.hazardAlertTimer <= 0) this.hazardAlert = null;
    this.mudSlipActive = false;
    this.washboardActive = false;
    this.plowBounce = THREE.MathUtils.damp(this.plowBounce, 0, 11, dt);

    const bladeWidthBonus = plowTier === 'heavy' ? 1.45 : plowTier === 'steel' ? 0.95 : 0;
    const angleRad = THREE.MathUtils.degToRad(this.prefs.plowAngleDeg);
    // Cast direction perpendicular-ish to blade face based on user's adjustable angle slider
    const castSign = Math.abs(this.prefs.plowAngleDeg) < 4 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(this.prefs.plowAngleDeg);
    const castDirX = nrX * castSign * (0.75 + Math.abs(Math.sin(angleRad)) * 0.65) + nfX * 0.35;
    const castDirZ = nrZ * castSign * (0.75 + Math.abs(Math.sin(angleRad)) * 0.65) + nfZ * 0.35;

    for (const h of getTrackHazards(this.track)) {
      if (Math.abs(h.t - this.trackT) > 0.045) continue;
      const dx = this.px - h.x;
      const dz = this.pz - h.z;
      const d = Math.hypot(dx, dz);
      const hitRad = h.radius + (h.kind === 'snowdrift' ? bladeWidthBonus : 0);
      if (d > hitRad) continue;

      if (h.kind === 'snowdrift') {
        const alreadyCleared = this.clearedSnowIds.has(h.id);
        if (plowTier === 'none') {
          if (!alreadyCleared) {
            // Heavy snowdrag without a plow blade!
            this.vx *= Math.exp(-2.85 * dt);
            this.vz *= Math.exp(-2.85 * dt);
            this.shakeAmp = Math.max(this.shakeAmp, 0.2);
            this.hazardAlert = 'DEEP SNOW';
            this.hazardAlertTimer = 0.6;
            if (this.speedMs > 5 && Math.random() < 0.75) {
              this.emitSnowSpray(this.px + nfX * 1.9, this.py + 0.35, this.pz + nfZ * 1.9, nrX * (Math.random() - 0.5) * 2, nrZ * (Math.random() - 0.5) * 2, 0.55, 5);
            }
          }
        } else {
          // Active Snow Plow cutting & throwing snow sideways according to blade angle!
          const isHeavy = plowTier === 'heavy';
          const dragRate = isHeavy ? 0.14 : 0.58;
          if (!alreadyCleared) {
            this.vx *= Math.exp(-dragRate * dt);
            this.vz *= Math.exp(-dragRate * dt);
            // Subtle realistic counter-steering kick from angled moldboard pushing heavy snow
            const sideKick = Math.sin(angleRad) * (isHeavy ? 1.8 : 2.9);
            this.vx -= nrX * sideKick * dt;
            this.vz -= nrZ * sideKick * dt;
            this.plowBounce = isHeavy ? 0.9 : 0.65;
            this.shakeAmp = Math.max(this.shakeAmp, isHeavy ? 0.26 : 0.18);
            this.sound.playBump(isHeavy ? 0.42 : 0.32);

            this.clearedSnowIds.add(h.id);
            this.snowClearedCount += 1;
            const mg = this.world.snowdriftMeshes.get(h.id);
            if (mg) {
              // Flatten snowbank dramatically to show cleared lane!
              mg.scale.set(1.15, 0.16, 0.88);
            }
            this.emitSnowSpray(
              this.px + nfX * 2.5,
              this.py + 0.35,
              this.pz + nfZ * 2.5,
              castDirX,
              castDirZ,
              isHeavy ? 1.45 : 1.05,
              isHeavy ? 26 : 16,
            );
            this.hazardAlert = isHeavy ? 'HEAVY CLEAR!' : 'SNOW CLEARED!';
            this.hazardAlertTimer = 1.1;
          } else if (this.speedMs > 8 && Math.random() < 0.45) {
            this.emitSnowSpray(this.px + nfX * 2.3, this.py + 0.25, this.pz + nfZ * 2.3, castDirX, castDirZ, 0.65, 3);
          }
        }
      } else if (h.kind === 'mud') {
        this.mudSlipActive = true;
        this.vx *= Math.exp(-1.1 * dt);
        this.vz *= Math.exp(-1.1 * dt);
        this.hazardAlert = 'MUDDY PATCH';
        this.hazardAlertTimer = 0.5;
        if (this.speedMs > 8 && Math.random() < 0.65) {
          this.emitSmoke(this.px - nfX * 1.4 - nrX * 0.85, this.py + 0.2, this.pz - nfZ * 1.4 - nrZ * 0.85);
        }
      } else if (h.kind === 'washboard') {
        this.washboardActive = true;
        this.shakeAmp = Math.max(this.shakeAmp, 0.14);
        this.hazardAlert = 'ROUGH ROAD';
        this.hazardAlertTimer = 0.4;
      } else if (h.kind === 'rock') {
        const push = (hitRad - d) * 0.72 + 0.35;
        const nx = d > 0.01 ? dx / d : nrX;
        const nz = d > 0.01 ? dz / d : nrZ;
        this.px += nx * push;
        this.pz += nz * push;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= nx * vn * 1.55;
          this.vz -= nz * vn * 1.55;
        }
        this.vx *= plowTier === 'heavy' ? 0.88 : 0.76;
        this.vz *= plowTier === 'heavy' ? 0.88 : 0.76;
        if (this.bumpCooldown <= 0) {
          this.sound.playBump(0.85);
          this.shakeAmp = 0.38;
          this.emitSpark(h.x, h.y + 0.7, h.z, nx, nz);
          this.bumpCooldown = 0.28;
        }
        this.hazardAlert = 'ROCK HIT!';
        this.hazardAlertTimer = 0.75;
      }
    }

    // Body roll/pitch & wheel spin
    const washJolt = this.washboardActive && this.speedMs > 8 ? Math.sin(this.elapsed * 46) * 0.048 : 0;
    this.suspRoll = THREE.MathUtils.damp(this.suspRoll, -steer * Math.min(1, this.speedMs / 36) * 0.085, 9, dt);
    this.suspPitch = THREE.MathUtils.damp(this.suspPitch, -throttle * 0.035 + (this.nitroActive ? -0.025 : 0) + washJolt, 8, dt);
    this.wheelSpin += vFwd * dt * 2.8;

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.set(-this.pitch, this.heading, 0);
    this.playerRig.bodyGroup.rotation.set(this.suspPitch, 0, this.suspRoll);
    this.playerRig.setPlowImpact(this.plowBounce);
    for (const p of this.playerRig.frontWheelPivots) p.rotation.y = steer * 0.42;
    for (const w of this.playerRig.wheels) w.rotation.x = this.wheelSpin;
    this.playerRig.setBraking(this.brakeActive);
    this.playerRig.setNitroActive(this.nitroActive, this.elapsed);

    const rpmRatio = Math.min(1, 0.14 + (this.speedMs / (spec.topSpeedKmh / 3.6)) * 0.8 + (this.nitroActive ? 0.15 : 0));
    this.sound.updateContinuous(true, rpmRatio, this.drifting, this.nitroActive);

    // Check solo finish
    if (!this.isMultiplayer && this.totalS >= this.totalLaps && !this.raceFinishedLocal) {
      this.raceFinishedLocal = true;
      this.localFinishTimeMs = this.raceElapsedMs;
      this.recordPersonalBest(this.raceElapsedMs);
      this.finishSoloRace();
    }
  }

  private stepSoloAI(dt: number): void {
    const half = this.track.def.halfWidth - 2.2;
    for (const rv of this.rivals.values()) {
      const r = rv.state;
      if (r.finished) continue;
      const spec = getCarSpec(r.carId);
      const sp = sampleTrackAt(this.track, r.t);
      const ahead = sampleTrackAt(this.track, r.t + 0.032);
      const sev = Math.max(Math.abs(sp.curvature), Math.abs(ahead.curvature));

      const rubber = Math.max(0.92, Math.min(1.08, 1 + (this.totalS - r.s) * 0.3));
      const baseMax = (spec.topSpeedKmh / 3.6) * rv.aiSkill * rubber;
      const cornerCap = Math.max(22, baseMax * (1 - Math.min(0.45, sev * 24)));
      if (sev < 0.008 && rv.aiSpeedMs > baseMax * 0.65 && Math.random() < 0.015) {
        rv.aiNitroTimer = 1.4 + Math.random() * 1.2;
      }
      if (rv.aiNitroTimer > 0) rv.aiNitroTimer = Math.max(0, rv.aiNitroTimer - dt);

      const targetMs = Math.min(baseMax * (rv.aiNitroTimer > 0 ? 1.18 : 1.0), cornerCap);
      const rate = targetMs > rv.aiSpeedMs ? spec.accel * 0.72 : 25;
      rv.aiSpeedMs += Math.sign(targetMs - rv.aiSpeedMs) * Math.min(Math.abs(targetMs - rv.aiSpeedMs), rate * dt);
      r.speedKmh = Math.round(rv.aiSpeedMs * 3.6);
      if (r.speedKmh > r.topSpeedKmh) r.topSpeedKmh = r.speedKmh;
      r.nitroActive = rv.aiNitroTimer > 0;
      r.drifting = sev > 0.011 && rv.aiSpeedMs > 28;
      if (r.drifting) r.driftTimeSec += dt;

      rv.aiLaneTimer -= dt;
      if (rv.aiLaneTimer <= 0) {
        rv.aiLaneTimer = 1.6 + Math.random() * 2.2;
        const apex = ahead.curvature > 0.004 ? -2.8 : ahead.curvature < -0.004 ? 2.8 : 0;
        rv.aiLaneTarget = Math.max(-half, Math.min(half, apex + (Math.random() - 0.5) * 4.5));
      }
      r.lateral += (rv.aiLaneTarget - r.lateral) * Math.min(1, dt * 1.8);

      const ds = (rv.aiSpeedMs * dt) / this.track.totalLength;
      r.s += ds;
      if (this.track.def.isLoop) {
        r.t = (r.t + ds) % 1;
        r.lap = Math.min(this.totalLaps, Math.floor(r.s) + 1);
      } else {
        r.t = Math.min(1, r.s);
        r.lap = 1;
      }
      rv.targetT = r.t;
      rv.targetLateral = r.lateral;
      const nsp = sampleTrackAt(this.track, r.t);
      rv.targetHeading = Math.atan2(nsp.tangent.x, nsp.tangent.z);
      rv.targetPitch = nsp.pitch;
      rv.targetSteer = Math.max(-1, Math.min(1, ahead.curvature * 55));

      if (r.s >= this.totalLaps && !r.finished) {
        r.finished = true;
        r.finishTimeMs = this.raceElapsedMs;
      }
    }

    // Recompute solo standings
    const list: Array<{ id: string; s: number; fin: boolean; finMs: number }> = [
      { id: this.myId, s: this.totalS, fin: this.raceFinishedLocal, finMs: this.localFinishTimeMs ?? Infinity },
    ];
    for (const rv of this.rivals.values()) {
      list.push({ id: rv.state.id, s: rv.state.s, fin: rv.state.finished, finMs: rv.state.finishTimeMs ?? Infinity });
    }
    list.sort((a, b) => {
      if (a.fin && b.fin) return a.finMs - b.finMs;
      if (a.fin) return -1;
      if (b.fin) return 1;
      return b.s - a.s;
    });
    list.forEach((item, idx) => {
      if (item.id === this.myId) this.currentPosition = idx + 1;
      else {
        const rv = this.rivals.get(item.id);
        if (rv) rv.state.position = idx + 1;
      }
    });
  }

  private finishSoloRace(): void {
    const results: RacerState[] = [
      {
        id: this.myId,
        name: this.prefs.name,
        isAI: false,
        carId: this.prefs.carId,
        paintHex: this.prefs.paintHex,
        ready: true,
        s: this.totalLaps,
        lap: this.totalLaps,
        t: this.trackT,
        lateral: this.lateral,
        speedKmh: Math.round(this.speedMs * 3.6),
        heading: this.heading,
        pitch: this.pitch,
        steer: this.steerVisual,
        drifting: false,
        nitroActive: false,
        finished: true,
        finishTimeMs: Math.round(this.raceElapsedMs),
        topSpeedKmh: this.topSpeedKmh,
        driftTimeSec: this.driftTimeSec,
        position: 1,
        connected: true,
        gridSlot: 0,
      },
    ];
    for (const rv of this.rivals.values()) {
      const r = { ...rv.state };
      if (!r.finished) {
        const rem = Math.max(0.01, (this.totalLaps - r.s) / Math.max(0.1, this.totalLaps));
        r.finishTimeMs = Math.round(this.raceElapsedMs + rem * 32000);
        r.finished = true;
      }
      results.push(r);
    }
    results.sort((a, b) => (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0));
    results.forEach((r, i) => {
      r.position = i + 1;
    });
    this.finishedResults = results;
    this.screen = 'results';
    this.playerRig.setCockpitHide('chase');
    this.sound.updateContinuous(false, 0, false, false);
    this.sound.playFinishFanfare();
    this.emitHud();
  }

  private interpolateRivals(dt: number): void {
    for (const rv of this.rivals.values()) {
      const sp = sampleTrackAt(this.track, rv.targetT);
      const tx = sp.pos.x + sp.right.x * rv.targetLateral;
      const ty = sp.pos.y;
      const tz = sp.pos.z + sp.right.z * rv.targetLateral;

      rv.renderX = THREE.MathUtils.damp(rv.renderX, tx, 14, dt);
      rv.renderY = THREE.MathUtils.damp(rv.renderY, ty, 14, dt);
      rv.renderZ = THREE.MathUtils.damp(rv.renderZ, tz, 14, dt);
      rv.renderHeading = lerpAngle(rv.renderHeading, rv.targetHeading, Math.min(1, dt * 12));
      rv.renderPitch = THREE.MathUtils.damp(rv.renderPitch, rv.targetPitch, 12, dt);
      rv.wheelSpin += (rv.state.speedKmh / 3.6) * dt * 2.8;

      rv.rig.root.position.set(rv.renderX, rv.renderY, rv.renderZ);
      rv.rig.root.rotation.order = 'YXZ';
      rv.rig.root.rotation.set(-rv.renderPitch, rv.renderHeading, 0);
      for (const p of rv.rig.frontWheelPivots) p.rotation.y = rv.targetSteer * 0.4;
      for (const w of rv.rig.wheels) w.rotation.x = rv.wheelSpin;
      rv.rig.setNitroActive(rv.state.nitroActive, this.elapsed);
      rv.rig.setBraking(rv.state.drifting);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_SMOKE; i++) {
      const p = this.smokePool[i];
      if (p.y < -50) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.y = -999;
        this.smokePos[i * 3 + 1] = -999;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.smokePos[i * 3] = p.x;
      this.smokePos[i * 3 + 1] = p.y;
      this.smokePos[i * 3 + 2] = p.z;
    }
    this.smokeGeo.attributes.position.needsUpdate = true;

    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this.sparkPool[i];
      if (p.y < -50) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.y = -999;
        this.sparkPos[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.sparkPos[i * 3] = p.x;
      this.sparkPos[i * 3 + 1] = p.y;
      this.sparkPos[i * 3 + 2] = p.z;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;

    for (let i = 0; i < this.maxSnow; i++) {
      const p = this.snowPool[i];
      if (p.y < -50) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.y = -999;
        this.snowPos[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 10.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.snowPos[i * 3] = p.x;
      this.snowPos[i * 3 + 1] = p.y;
      this.snowPos[i * 3 + 2] = p.z;
    }
    this.snowGeo.attributes.position.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 14, dt);
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;

    if (this.screen === 'garage' || this.screen === 'lobby' || this.screen === 'results') {
      this.garageOrbitAngle += dt * 0.14;
      const dist = 8.1;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 45, 6, dt);
      this.camera.near = 0.35;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(
        this.px + Math.sin(this.garageOrbitAngle) * dist,
        this.py + 2.15,
        this.pz + Math.cos(this.garageOrbitAngle) * dist,
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.px, this.py + 0.85, this.pz);
      const sd = this.activePreset.sunDir;
      this.sunLight.position.set(this.px + sd[0], this.py + sd[1], this.pz + sd[2]);
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      return;
    }

    const mode = this.prefs.cameraMode;
    if (mode !== this.lastCamMode) {
      this.lastCamMode = mode;
      this.playerRig.setCockpitHide(mode);
    }

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);
    const speedRatio = Math.min(1, this.speedMs / 75);

    if (mode === 'cockpit') {
      const targetFov = 68 + speedRatio * 10 + (this.nitroActive ? 9 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.near = 0.15;
      this.camera.updateProjectionMatrix();
      const eyeX = this.px + fwdX * 0.18 + rightX * 0.25 + sx * 0.3;
      const eyeY = this.py + 1.08 + sy * 0.25;
      const eyeZ = this.pz + fwdZ * 0.18 + rightZ * 0.25;
      const lookYaw = this.heading + this.steerVisual * 0.16;
      this.camera.up.set(-rightX * this.suspRoll * 0.26, 1, -rightZ * this.suspRoll * 0.26).normalize();
      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(
        eyeX + Math.sin(lookYaw) * 28,
        eyeY - Math.sin(-this.pitch) * 18 + 0.08,
        eyeZ + Math.cos(lookYaw) * 28,
      );
    } else if (mode === 'hood') {
      const targetFov = 72 + speedRatio * 12 + (this.nitroActive ? 10 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.near = 0.2;
      this.camera.updateProjectionMatrix();
      const eyeX = this.px + fwdX * 0.95 + sx * 0.3;
      const eyeY = this.py + 1.02 + sy * 0.25;
      const eyeZ = this.pz + fwdZ * 0.95;
      this.camera.up.set(0, 1, 0);
      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(eyeX + fwdX * 32, eyeY + Math.sin(this.pitch) * 22, eyeZ + fwdZ * 32);
    } else {
      // Dynamic Asphalt-style Chase Camera
      const targetFov = 54 + speedRatio * 13 + (this.nitroActive ? 11 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.near = 0.35;
      this.camera.updateProjectionMatrix();
      const dist = 6.9 + speedRatio * 1.4 + (this.nitroActive ? 0.9 : 0);
      const kick = this.drifting ? -this.steerVisual * 1.25 : 0;
      _camGoal.set(
        this.px - fwdX * dist + rightX * kick,
        this.py + 2.55 - Math.sin(this.pitch) * 2.2,
        this.pz - fwdZ * dist + rightZ * kick,
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 9.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 9.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 9.5, dt);

      // Keep chase camera cleanly above hillsides (and below roof inside tunnels) so view never clips into rock
      if (isFeatureAt(this.track.def, this.trackT, 'tunnel')) {
        const minTunnelY = this.py + 1.5;
        const maxTunnelY = this.py + this.track.def.halfWidth - 2.2;
        this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, minTunnelY, maxTunnelY);
      } else {
        const terrY = getMountainTerrainHeight(this.track, this.camera.position.x, this.camera.position.z).height;
        const minCamY = Math.max(this.py + 1.75, terrY + 2.4);
        if (this.camera.position.y < minCamY) {
          this.camera.position.y = minCamY;
        }
      }

      _lookTarget.set(
        this.px + fwdX * 8 + sx,
        this.py + 1.05 + Math.sin(this.pitch) * 4 + sy,
        this.pz + fwdZ * 8,
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(_lookTarget);
    }

    const sd = this.activePreset.sunDir;
    this.sunLight.position.set(this.px + sd[0] * 0.55, this.py + sd[1] * 0.55, this.pz + sd[2] * 0.55);
    this.sunLight.target.position.set(this.px, this.py, this.pz);

    this.headlightSpot.position.set(this.px + fwdX * 2.2, this.py + 0.85, this.pz + fwdZ * 2.2);
    this.headlightSpot.target.position.set(
      this.px + fwdX * 36,
      this.py + 0.25 + Math.sin(this.pitch) * 14,
      this.pz + fwdZ * 36,
    );
  }

  private drawMinimap(): void {
    const canvas = this.minimapCanvas;
    const ctx = this.minimapCtx;
    if (!canvas || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const b = this.track.bounds;
    const pad = 16;
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5 - b.minX * scale;
    const offZ = (h - spanZ * scale) * 0.5 - b.minZ * scale;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(11, 15, 22, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Road outline
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    this.track.samples.forEach((s, i) => {
      if (i % 4 !== 0) return;
      const x = s.pos.x * scale + offX;
      const y = s.pos.z * scale + offZ;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (this.track.def.isLoop) ctx.closePath();
    ctx.stroke();

    // Start marker
    const s0 = this.track.samples[0].pos;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(s0.x * scale + offX - 3, s0.z * scale + offZ - 3, 6, 6);

    // Rivals
    for (const rv of this.rivals.values()) {
      ctx.fillStyle = rv.state.isAI ? '#ef4444' : '#06b6d4';
      ctx.beginPath();
      ctx.arc(rv.renderX * scale + offX, rv.renderZ * scale + offZ, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(this.px * scale + offX, this.pz * scale + offZ, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private getGearLabel(): string {
    const kmh = this.speedMs * 3.6;
    if (this.throttleInput < 0 && kmh < 5) return 'R';
    if (kmh < 4) return 'N';
    if (kmh < 55) return '1';
    if (kmh < 102) return '2';
    if (kmh < 150) return '3';
    if (kmh < 198) return '4';
    if (kmh < 245) return '5';
    return '6';
  }

  private emitHud(): void {
    const spec = getCarSpec(this.prefs.carId);
    const kmh = Math.round(this.speedMs * 3.6);
    const maxKmh = spec.topSpeedKmh * (this.nitroActive ? spec.nitroPower : 1);
    const gearSpeeds = [0, 55, 102, 150, 198, 245, maxKmh];
    const gIdx = kmh < 4 ? 0 : kmh < 55 ? 1 : kmh < 102 ? 2 : kmh < 150 ? 3 : kmh < 198 ? 4 : kmh < 245 ? 5 : 6;
    const gLow = gearSpeeds[Math.max(0, gIdx - 1)];
    const gHigh = Math.max(gLow + 20, gearSpeeds[gIdx] || 60);
    const rpmPct = kmh < 4 ? 0.14 : Math.max(0.28, Math.min(1, (kmh - gLow) / (gHigh - gLow)));

    this.onHudUpdate({
      screen: this.screen,
      trackId: this.track.def.id,
      timeOfDay: this.activePreset.id,
      carId: this.prefs.carId,
      paintHex: this.prefs.paintHex,
      cameraMode: this.prefs.cameraMode,
      steeringMode: this.prefs.steeringMode,
      plowTier: this.prefs.plowTier,
      plowAngleDeg: this.prefs.plowAngleDeg,
      snowClearedCount: this.snowClearedCount,
      hazardAlert: this.hazardAlert,
      muted: this.prefs.muted,
      isMultiplayer: this.isMultiplayer,
      connected: this.connected,
      roomCode: this.room?.code ?? null,
      room: this.room,
      myId: this.myId,
      countdownSec: this.countdownSec,
      raceElapsedMs: this.raceElapsedMs,
      position: this.currentPosition,
      totalRacers: 1 + this.rivals.size,
      lap: this.lap,
      totalLaps: this.totalLaps,
      progressPct: Math.min(100, Math.max(0, (this.totalS / Math.max(1, this.totalLaps)) * 100)),
      speedKmh: kmh,
      rpmPct,
      gear: this.getGearLabel(),
      nitroPct: this.nitroPct,
      nitroActive: this.nitroActive,
      drifting: this.drifting,
      wrongWay: this.wrongWay,
      steerVisual: this.steerVisual,
      throttleInput: this.throttleInput,
      brakeActive: this.brakeActive,
      topSpeedKmh: this.topSpeedKmh,
      driftTimeSec: this.driftTimeSec,
      bestTimeMs: this.prefs.bestTimesMs[this.track.def.id] ?? null,
      newRecord: this.newRecord,
      finishedResults: this.finishedResults,
      errorMsg: this.errorMsg,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    if (this.screen === 'racing') {
      if (!this.isMultiplayer && this.countdownLocalTimer > 0) {
        this.countdownLocalTimer -= dt;
        const sec = Math.max(0, Math.min(3, Math.ceil(this.countdownLocalTimer)));
        if (sec !== this.lastBeepSec && sec >= 1 && sec <= 3) {
          this.lastBeepSec = sec;
          this.sound.playCountdownBeep(false);
        }
        this.countdownSec = sec;
        if (this.countdownLocalTimer <= 0) {
          this.countdownSec = 0;
          this.sound.playCountdownBeep(true);
        }
      }

      if (this.countdownSec <= 0) {
        if (!this.isMultiplayer) {
          this.raceElapsedMs += dt * 1000;
          this.stepSoloAI(dt);
        }
        this.stepLocalPlayer(dt);

        if (this.isMultiplayer) {
          this.netSendTimer += dt;
          if (this.netSendTimer >= 0.055) {
            this.netSendTimer = 0;
            this.mp.sendRaceState({
              s: this.totalS,
              t: this.trackT,
              lap: this.lap,
              lateral: this.lateral,
              speedKmh: Math.round(this.speedMs * 3.6),
              heading: this.heading,
              pitch: this.pitch,
              steer: this.steerVisual,
              drifting: this.drifting,
              nitroActive: this.nitroActive,
              topSpeedKmh: this.topSpeedKmh,
              driftTimeSec: this.driftTimeSec,
            });
          }
        }
      } else {
        // Revving idle engine during countdown
        const rev = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 0.62 : 0.16;
        this.sound.updateContinuous(true, rev, false, false);
      }

      this.interpolateRivals(dt);
    }

    this.updateParticles(dt);
    this.updateCamera(dt);
    this.world.update(this.elapsed);
    this.renderer.render(this.scene, this.camera);

    this.minimapTimer += dt;
    if (this.minimapTimer >= 0.12 && this.screen === 'racing') {
      this.minimapTimer = 0;
      this.drawMinimap();
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.06) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.mp.dispose();
    this.sound.dispose();
    this.clearRivals();
    this.playerRig.dispose();
    this.world.dispose();
    this.asphaltTex.map.dispose();
    this.asphaltTex.roughnessMap.dispose();
    this.asphaltTex.bumpMap.dispose();
    this.sharedCarAssets.carbonTex.dispose();
    this.sharedCarAssets.shadowTex.dispose();
    this.sharedCarAssets.glowTex.dispose();
    this.sharedCarAssets.headlightBeamTex?.dispose();
    this.smokeTex.dispose();
    this.smokeMat.dispose();
    this.smokeGeo.dispose();
    this.sparkGeo.dispose();
    this.snowMat.dispose();
    this.snowGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
