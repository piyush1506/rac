export type TrackId = 'summit-pass' | 'col-de-apex' | 'kacha-rasta';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type CarId = 'valkyrie-gt' | 'apex-stradale' | 'summit-v12' | 'kuro-rally';
export type CameraMode = 'chase' | 'cockpit' | 'hood';
export type SteeringMode = 'keys' | 'wheel';
export type PlowTier = 'none' | 'steel' | 'heavy';
export type RoomStatus = 'lobby' | 'countdown' | 'racing' | 'finished';
export type AppScreen = 'garage' | 'lobby' | 'racing' | 'results';

export interface CarSpec {
  id: CarId;
  name: string;
  classLabel: string;
  tagline: string;
  topSpeedKmh: number;
  accel: number; // m/s^2 base
  handling: number; // turn factor
  grip: number; // lateral damping multiplier
  driftCharge: number; // nitro charge per sec drifting
  nitroPower: number; // top speed + accel multiplier during nitro
  stats: {
    speed: number; // 0..100 display bar
    accel: number;
    handling: number;
    nitro: number;
  };
  defaultPaint: string;
  bodyStyle: 'coupe' | 'exotic' | 'hyper' | 'rally';
}

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'valkyrie-gt',
    name: 'Apex GT4',
    classLabel: 'GT4 Coupe',
    tagline: 'Widebody V8 racer with tri-bar aero & carbon wing',
    topSpeedKmh: 288,
    accel: 26.8,
    handling: 1.06,
    grip: 1.08,
    driftCharge: 0.3,
    nitroPower: 1.36,
    stats: { speed: 88, accel: 86, handling: 92, nitro: 88 },
    defaultPaint: '#1554f5',
    bodyStyle: 'coupe',
  },
  {
    id: 'apex-stradale',
    name: 'Apex Stradale',
    classLabel: 'Mid-Engine',
    tagline: 'Razor hairpin agility & fast nitro fill',
    topSpeedKmh: 294,
    accel: 27.5,
    handling: 1.12,
    grip: 1.06,
    driftCharge: 0.34,
    nitroPower: 1.36,
    stats: { speed: 89, accel: 90, handling: 94, nitro: 91 },
    defaultPaint: '#f59e0b',
    bodyStyle: 'exotic',
  },
  {
    id: 'summit-v12',
    name: 'Summit V12',
    classLabel: 'Hypercar',
    tagline: 'Long-tail V12 built for peak straight speed',
    topSpeedKmh: 312,
    accel: 28.5,
    handling: 0.96,
    grip: 0.98,
    driftCharge: 0.25,
    nitroPower: 1.4,
    stats: { speed: 98, accel: 93, handling: 82, nitro: 95 },
    defaultPaint: '#1d4ed8',
    bodyStyle: 'hyper',
  },
  {
    id: 'kuro-rally',
    name: 'Kuro Rally RS',
    classLabel: 'AWD Spec',
    tagline: 'Unstoppable traction through tight switchbacks',
    topSpeedKmh: 274,
    accel: 29.0,
    handling: 1.16,
    grip: 1.18,
    driftCharge: 0.32,
    nitroPower: 1.33,
    stats: { speed: 80, accel: 95, handling: 96, nitro: 86 },
    defaultPaint: '#0f766e',
    bodyStyle: 'rally',
  },
];

export const PAINT_SWATCHES: Array<{ id: string; name: string; hex: string; accent: string }> = [
  { id: 'cobalt-blue', name: 'Cobalt Blue', hex: '#1554f5', accent: '#0f172a' },
  { id: 'corsa-red', name: 'Corsa Red', hex: '#d92638', accent: '#1a1f28' },
  { id: 'solar-amber', name: 'Solar Amber', hex: '#f59e0b', accent: '#151921' },
  { id: 'emerald-gt', name: 'Emerald GT', hex: '#0f766e', accent: '#f59e0b' },
  { id: 'pearl-white', name: 'Pearl White', hex: '#e8edf2', accent: '#dc2626' },
  { id: 'obsidian', name: 'Obsidian', hex: '#1c222b', accent: '#06b6d4' },
  { id: 'titanium', name: 'Titanium', hex: '#64748b', accent: '#f97316' },
];

export interface TimeOfDayPreset {
  id: TimeOfDay;
  name: string;
  tagline: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  headlightAlpha: number;
  lampGlow: number;
  showStars: boolean;
  swatchTop: string;
  swatchBottom: string;
}

export const TIME_PRESETS: TimeOfDayPreset[] = [
  {
    id: 'day',
    name: 'Day',
    tagline: 'Crisp alpine sun',
    skyTop: '#0d4ca6',
    skyHorizon: '#6eb4f7',
    fogColor: '#87c0f2',
    fogDensity: 0.00055,
    hemiSky: '#b0dcff',
    hemiGround: '#2f3d28',
    hemiIntensity: 0.62,
    sunColor: '#fff1c4',
    sunIntensity: 3.15,
    sunDir: [160, 210, 120],
    rimColor: '#56a3ff',
    rimIntensity: 0.72,
    exposure: 1.08,
    headlightAlpha: 0.14,
    lampGlow: 0.68,
    showStars: false,
    swatchTop: '#1d4ed8',
    swatchBottom: '#93c5fd',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    tagline: 'Golden mountain glow',
    skyTop: '#2a2a72',
    skyHorizon: '#ff9642',
    fogColor: '#b56e4d',
    fogDensity: 0.00068,
    hemiSky: '#ffb074',
    hemiGround: '#241c2c',
    hemiIntensity: 0.62,
    sunColor: '#ff9d3b',
    sunIntensity: 3.1,
    sunDir: [-220, 68, -140],
    rimColor: '#6366f1',
    rimIntensity: 1.0,
    exposure: 1.08,
    headlightAlpha: 0.36,
    lampGlow: 1.75,
    showStars: false,
    swatchTop: '#312e81',
    swatchBottom: '#f97316',
  },
  {
    id: 'night',
    name: 'Night',
    tagline: 'Headlights & glowing peaks',
    skyTop: '#02050d',
    skyHorizon: '#0d1d42',
    fogColor: '#071126',
    fogDensity: 0.00088,
    hemiSky: '#3b6cd4',
    hemiGround: '#090e1a',
    hemiIntensity: 0.48,
    sunColor: '#7eb2ff',
    sunIntensity: 0.92,
    sunDir: [120, 180, -180],
    rimColor: '#2563eb',
    rimIntensity: 0.75,
    exposure: 1.24,
    headlightAlpha: 0.62,
    lampGlow: 2.45,
    showStars: true,
    swatchTop: '#020617',
    swatchBottom: '#1d4ed8',
  },
];

export interface RacerState {
  id: string;
  name: string;
  isAI: boolean;
  carId: CarId;
  paintHex: string;
  ready: boolean;
  s: number; // total progress along track (0..laps)
  lap: number; // current 1-based lap
  t: number; // normalized 0..1 spline pos on current lap
  lateral: number; // meters from road centerline (-halfWidth..halfWidth)
  speedKmh: number;
  heading: number; // radians yaw in world space
  pitch: number; // radians road slope pitch
  steer: number; // -1..1
  drifting: boolean;
  nitroActive: boolean;
  finished: boolean;
  finishTimeMs: number | null;
  topSpeedKmh: number;
  driftTimeSec: number;
  position: number; // 1..6
  connected: boolean;
  gridSlot: number; // 0..5
}

export interface RoomSnapshot {
  code: string;
  isPrivate: boolean;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  laps: number;
  status: RoomStatus;
  hostId: string;
  countdownSec: number;
  raceElapsedMs: number;
  racers: RacerState[];
}

export interface PlayerPrefs {
  name: string;
  carId: CarId;
  paintHex: string;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  steeringMode: SteeringMode;
  plowTier: PlowTier;
  plowAngleDeg: number; // -35..+35 degrees (negative = cast left, positive = cast right)
  muted: boolean;
  bestTimesMs: Partial<Record<TrackId, number>>;
}

const PREFS_KEY = 'apex_pass_prefs_v1';

export const DEFAULT_PREFS: PlayerPrefs = {
  name: 'Driver',
  carId: 'valkyrie-gt',
  paintHex: '#1554f5',
  trackId: 'summit-pass',
  timeOfDay: 'sunset',
  cameraMode: 'chase',
  steeringMode: 'keys',
  plowTier: 'steel',
  plowAngleDeg: 15,
  muted: false,
  bestTimesMs: {},
};

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS, bestTimesMs: {} };
    const p = JSON.parse(raw) as Partial<PlayerPrefs>;
    const validCars: CarId[] = ['valkyrie-gt', 'apex-stradale', 'summit-v12', 'kuro-rally'];
    const validTracks: TrackId[] = ['summit-pass', 'col-de-apex', 'kacha-rasta'];
    const validTod: TimeOfDay[] = ['day', 'sunset', 'night'];
    const validCam: CameraMode[] = ['chase', 'cockpit', 'hood'];
    const validSteer: SteeringMode[] = ['keys', 'wheel'];
    const validPlow: PlowTier[] = ['none', 'steel', 'heavy'];
    const rawAngle = typeof p.plowAngleDeg === 'number' && Number.isFinite(p.plowAngleDeg)
      ? Math.max(-35, Math.min(35, Math.round(p.plowAngleDeg)))
      : DEFAULT_PREFS.plowAngleDeg;
    return {
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 18) : DEFAULT_PREFS.name,
      carId: p.carId && validCars.includes(p.carId) ? p.carId : DEFAULT_PREFS.carId,
      paintHex: typeof p.paintHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.paintHex) ? p.paintHex : DEFAULT_PREFS.paintHex,
      trackId: p.trackId && validTracks.includes(p.trackId) ? p.trackId : DEFAULT_PREFS.trackId,
      timeOfDay: p.timeOfDay && validTod.includes(p.timeOfDay) ? p.timeOfDay : DEFAULT_PREFS.timeOfDay,
      cameraMode: p.cameraMode && validCam.includes(p.cameraMode) ? p.cameraMode : DEFAULT_PREFS.cameraMode,
      steeringMode: p.steeringMode && validSteer.includes(p.steeringMode) ? p.steeringMode : DEFAULT_PREFS.steeringMode,
      plowTier: p.plowTier && validPlow.includes(p.plowTier) ? p.plowTier : DEFAULT_PREFS.plowTier,
      plowAngleDeg: rawAngle,
      muted: Boolean(p.muted),
      bestTimesMs: p.bestTimesMs && typeof p.bestTimesMs === 'object' ? { ...p.bestTimesMs } : {},
    };
  } catch {
    return { ...DEFAULT_PREFS, bestTimesMs: {} };
  }
}

export function savePrefs(prefs: PlayerPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore sandboxed storage issues
  }
}

export interface HudSnapshot {
  screen: AppScreen;
  trackId: TrackId;
  timeOfDay: TimeOfDay;
  carId: CarId;
  paintHex: string;
  cameraMode: CameraMode;
  steeringMode: SteeringMode;
  plowTier: PlowTier;
  plowAngleDeg: number;
  snowClearedCount: number;
  hazardAlert: string | null;
  muted: boolean;
  isMultiplayer: boolean;
  connected: boolean;
  roomCode: string | null;
  room: RoomSnapshot | null;
  myId: string;
  countdownSec: number;
  raceElapsedMs: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  progressPct: number;
  speedKmh: number;
  rpmPct: number;
  gear: string;
  nitroPct: number; // 0..1
  nitroActive: boolean;
  drifting: boolean;
  wrongWay: boolean;
  steerVisual: number; // -1..1
  throttleInput: number; // -1..1
  brakeActive: boolean;
  topSpeedKmh: number;
  driftTimeSec: number;
  bestTimeMs: number | null;
  newRecord: boolean;
  finishedResults: RacerState[];
  errorMsg: string | null;
}

export function getCarSpec(id: CarId): CarSpec {
  return CAR_SPECS.find((c) => c.id === id) ?? CAR_SPECS[0];
}

export function formatRaceTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

export function formatOrdinal(pos: number): string {
  if (pos === 1) return '1st';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return `${pos}th`;
}
