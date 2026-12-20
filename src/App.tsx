import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Flame,
  Gauge,
  LogOut,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DrivingControls } from './components/DrivingControls';
import { GarageOverlay } from './components/GarageOverlay';
import { LobbyPanel } from './components/LobbyPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { MountainRacingEngine } from './racing/racingEngine';
import {
  CameraMode,
  DEFAULT_PREFS,
  HudSnapshot,
  formatOrdinal,
  formatRaceTime,
} from './racing/types';

const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'hood', label: 'Hood' },
];

const INITIAL_HUD: HudSnapshot = {
  screen: 'garage',
  trackId: DEFAULT_PREFS.trackId,
  timeOfDay: DEFAULT_PREFS.timeOfDay,
  carId: DEFAULT_PREFS.carId,
  paintHex: DEFAULT_PREFS.paintHex,
  cameraMode: DEFAULT_PREFS.cameraMode,
  steeringMode: DEFAULT_PREFS.steeringMode,
  muted: false,
  isMultiplayer: false,
  connected: false,
  roomCode: null,
  room: null,
  myId: 'local',
  countdownSec: 0,
  raceElapsedMs: 0,
  position: 1,
  totalRacers: 6,
  lap: 1,
  totalLaps: 1,
  progressPct: 0,
  speedKmh: 0,
  rpmPct: 0.14,
  gear: 'N',
  nitroPct: 0.7,
  nitroActive: false,
  drifting: false,
  wrongWay: false,
  steerVisual: 0,
  throttleInput: 0,
  brakeActive: false,
  topSpeedKmh: 0,
  driftTimeSec: 0,
  bestTimeMs: null,
  newRecord: false,
  finishedResults: [],
  errorMsg: null,
  plowTier: DEFAULT_PREFS.plowTier,
  plowAngleDeg: DEFAULT_PREFS.plowAngleDeg,
  snowClearedCount: 0,
  hazardAlert: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MountainRacingEngine | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [driverName, setDriverName] = useState(DEFAULT_PREFS.name);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new MountainRacingEngine(el, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    setDriverName(engine.prefs.name);
    if (minimapRef.current) engine.setMinimapCanvas(minimapRef.current);
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startSoloRace();
    }
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapRef.current);
  }, [hud.screen]);

  useEffect(() => {
    document.body.dataset.state =
      hud.screen === 'racing' ? 'playing' : hud.screen === 'results' ? 'gameover' : 'title';
  }, [hud.screen]);

  useEffect(() => {
    if (hud.screen !== 'garage') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.startSoloRace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.screen]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orient = screen.orientation as unknown as { lock?: (m: string) => Promise<void> };
        if (orient && typeof orient.lock === 'function') {
          await orient.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignored in sandboxed iframes
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0f14] text-white">
      {/* Isolated Full-Viewport 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Error Toast */}
      {hud.errorMsg && (
        <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-red-400/50 bg-[#2a1216]/95 px-4 py-2 text-xs font-semibold text-red-200 shadow-xl">
          {hud.errorMsg}
        </div>
      )}

      {/* GARAGE & MULTIPLAYER ENTRY */}
      {hud.screen === 'garage' && (
        <GarageOverlay
          hud={hud}
          driverName={driverName}
          isFullscreen={isFullscreen}
          onDriverNameChange={(name) => {
            setDriverName(name);
            engineRef.current?.setDriverName(name);
          }}
          onToggleFullscreen={() => void toggleFullscreen()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSelectCar={(id) => engineRef.current?.selectCar(id)}
          onSelectPaint={(hex) => engineRef.current?.selectPaint(hex)}
          onSelectTrack={(id) => engineRef.current?.selectTrack(id)}
          onSelectTimeOfDay={(tod) => engineRef.current?.selectTimeOfDay(tod)}
          onSetCameraMode={(mode) => engineRef.current?.setCameraMode(mode)}
          onSetSteeringMode={(mode) => engineRef.current?.setSteeringMode(mode)}
          onSetPlowTier={(tier) => engineRef.current?.setPlowTier(tier)}
          onSetPlowAngle={(deg) => engineRef.current?.setPlowAngle(deg)}
          onStartSolo={() => engineRef.current?.startSoloRace()}
          onQuickMatch={() => engineRef.current?.quickMatch()}
          onCreateRoom={() => engineRef.current?.createPrivateRoom()}
          onJoinRoom={(code) => engineRef.current?.joinPrivateRoom(code)}
        />
      )}

      {/* REAL-TIME MULTIPLAYER LOBBY */}
      {hud.screen === 'lobby' && (
        <LobbyPanel
          hud={hud}
          onStartRace={() => engineRef.current?.startMultiplayerRace()}
          onLeave={() => engineRef.current?.returnToGarage()}
          onSelectTrack={(t) => engineRef.current?.selectTrack(t)}
          onSelectTimeOfDay={(tod) => engineRef.current?.selectTimeOfDay(tod)}
        />
      )}

      {/* ACTIVE RACE HUD */}
      {hud.screen === 'racing' && (
        <>
          {/* Center Countdown Overlay */}
          {hud.countdownSec > 0 && (
            <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
              <div
                key={hud.countdownSec}
                className="animate-countdown font-display text-8xl font-extrabold text-[#f59e0b] sm:text-9xl"
                style={{ textShadow: '0 8px 36px rgba(0,0,0,0.8)' }}
              >
                {hud.countdownSec}
              </div>
            </div>
          )}

          {/* Wrong Way Warning */}
          {hud.wrongWay && (
            <div className="pointer-events-none fixed top-24 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-red-400 bg-[#3a0d12]/95 px-5 py-2 font-display text-lg font-bold tracking-wider text-red-200 shadow-2xl">
              WRONG WAY
            </div>
          )}

          {/* Hazard & Snow-Clear Alert Chip */}
          {hud.hazardAlert && (
            <div
              className={`pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 rounded-lg border px-4 py-1.5 font-display text-sm font-bold tracking-wider shadow-2xl ${
                hud.wrongWay ? 'top-36' : 'top-20 sm:top-24'
              } ${
                hud.hazardAlert.includes('CLEAR')
                  ? 'border-cyan-300/80 bg-[#082f49]/95 text-cyan-200'
                  : hud.hazardAlert.includes('ROCK') || hud.hazardAlert.includes('DEEP')
                    ? 'border-red-400/80 bg-[#3a0d12]/95 text-red-200'
                    : 'border-amber-400/80 bg-[#382107]/95 text-amber-200'
              }`}
            >
              {hud.hazardAlert}
            </div>
          )}

          {/* Top Bar */}
          <div className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-start justify-between gap-2 sm:top-4 sm:right-4 sm:left-4">
            {/* Position & Progress */}
            <div className="rounded-lg border border-white/14 bg-[#0b0f14]/90 px-4 py-2 shadow-xl">
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-3xl font-extrabold leading-none text-[#f59e0b]">
                  {formatOrdinal(hud.position)}
                </span>
                <span className="font-mono-num text-xs font-semibold text-slate-400">
                  / {hud.totalRacers}
                </span>
                <span className="text-slate-600" aria-hidden="true">|</span>
                <span className="text-xs font-semibold text-slate-200">
                  {hud.totalLaps > 1 ? `Lap ${hud.lap}/${hud.totalLaps}` : `${Math.round(hud.progressPct)}%`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-sm bg-slate-800 sm:w-44">
                <div
                  className="h-full bg-[#f59e0b] transition-[width] duration-100"
                  style={{ width: `${Math.min(100, hud.progressPct)}%` }}
                />
              </div>
              {hud.plowTier !== 'none' && hud.snowClearedCount > 0 && (
                <div className="mt-1 flex items-center justify-between text-[10px] font-semibold tracking-wide text-cyan-300">
                  <span>Plow Cleared</span>
                  <span className="font-mono-num">{hud.snowClearedCount}</span>
                </div>
              )}
            </div>

            {/* Live Race Timer */}
            <div className="rounded-lg border border-white/14 bg-[#0b0f14]/90 px-4 py-2 text-center shadow-xl">
              <div className="font-mono-num text-xl font-bold leading-none text-white sm:text-2xl">
                {formatRaceTime(hud.raceElapsedMs)}
              </div>
              <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                <span>{hud.isMultiplayer ? `Room ${hud.roomCode ?? ''}` : 'Solo vs AI'}</span>
                {hud.nitroActive && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-0.5 font-semibold text-[#06b6d4]">
                      <Flame className="h-3 w-3" /> Nitro
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Quick In-Race Action Controls */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCameraMode()}
                title="Switch camera (C)"
                className="flex h-10 items-center gap-1.5 rounded-lg border border-white/14 bg-[#0b0f14]/90 px-3 text-xs font-semibold text-slate-200 hover:bg-[#1a222d] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Eye className="h-4 w-4 text-[#f59e0b]" />
                {CAMERA_OPTIONS.find((c) => c.id === hud.cameraMode)?.label}
              </button>

              <button
                type="button"
                onClick={() =>
                  engineRef.current?.setSteeringMode(hud.steeringMode === 'wheel' ? 'keys' : 'wheel')
                }
                title="Toggle Steering Wheel & Pedals"
                aria-label="Toggle Steering Wheel"
                className={`flex h-10 w-10 items-center justify-center rounded-lg border cursor-pointer ${
                  hud.steeringMode === 'wheel'
                    ? 'border-[#f59e0b]/60 bg-[#272013]/92 text-[#f59e0b]'
                    : 'border-white/14 bg-[#0b0f14]/90 text-slate-200 hover:bg-[#1a222d]'
                }`}
              >
                <Gauge className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/14 bg-[#0b0f14]/90 text-slate-200 hover:bg-[#1a222d] cursor-pointer"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.returnToGarage()}
                title="Exit to garage"
                aria-label="Exit to garage"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/14 bg-[#0b0f14]/90 text-slate-300 hover:bg-[#2b1418] hover:text-red-200 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Live Track Minimap (Right Side) */}
          <div className="pointer-events-none fixed right-3 bottom-[168px] z-20 hidden overflow-hidden rounded-lg border border-white/15 bg-[#0b0f14]/90 p-1 shadow-xl sm:right-4 sm:block">
            <canvas ref={minimapRef} width={116} height={116} className="block rounded-md" />
            <div className="mt-1 flex items-center justify-between px-1 text-[9px] text-slate-400">
              <span>Map</span>
              <span>{hud.isMultiplayer ? 'Cyan: Player' : 'Red: AI'}</span>
            </div>
          </div>

          {/* Speed / RPM / Gear / Nitro + Dr. Driving Steering Wheel & Pedals */}
          <DrivingControls
            hud={hud}
            onVirtualChange={(patch) => engineRef.current?.setVirtualInput(patch)}
            onHonk={() => engineRef.current?.honk()}
          />

          {/* Quiet desktop key hints (only in Keys mode) */}
          {hud.steeringMode === 'keys' && (
            <div className="pointer-events-none fixed right-4 bottom-4 z-20 hidden items-center gap-2 rounded-lg border border-white/10 bg-[#0b0f14]/82 px-3 py-1.5 text-[11px] text-slate-300 sm:flex whitespace-nowrap">
              <span><strong className="text-white">WASD</strong> Drive</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span><strong className="text-white">Space</strong> Drift</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span><strong className="text-[#06b6d4]">Shift</strong> Nitro</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span><strong className="text-white">C</strong> View</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => engineRef.current?.startSoloRace()}
                className="pointer-events-auto text-slate-400 hover:text-white cursor-pointer"
                title="Quick Restart"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      {/* FINISH PODIUM & RESULTS */}
      {hud.screen === 'results' && (
        <ResultsPanel
          hud={hud}
          onRematch={() => engineRef.current?.rematch()}
          onGarage={() => engineRef.current?.returnToGarage()}
        />
      )}
    </div>
  );
}
