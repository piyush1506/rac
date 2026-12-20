import { useState } from 'react';
import {
  ChevronRight,
  Maximize2,
  Minimize2,
  Play,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TRACK_DEFS } from '../racing/tracks';
import {
  CAR_SPECS,
  CameraMode,
  CarId,
  HudSnapshot,
  PAINT_SWATCHES,
  PlowTier,
  SteeringMode,
  TIME_PRESETS,
  TimeOfDay,
  TrackId,
  formatRaceTime,
  getCarSpec,
} from '../racing/types';

const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'hood', label: 'Hood' },
];

interface GarageOverlayProps {
  hud: HudSnapshot;
  driverName: string;
  isFullscreen: boolean;
  onDriverNameChange: (name: string) => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onSelectCar: (id: CarId) => void;
  onSelectPaint: (hex: string) => void;
  onSelectTrack: (id: TrackId) => void;
  onSelectTimeOfDay: (tod: TimeOfDay) => void;
  onSetCameraMode: (mode: CameraMode) => void;
  onSetSteeringMode: (mode: SteeringMode) => void;
  onSetPlowTier: (tier: PlowTier) => void;
  onSetPlowAngle: (angleDeg: number) => void;
  onStartSolo: () => void;
  onQuickMatch: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
}

export function GarageOverlay({
  hud,
  driverName,
  isFullscreen,
  onDriverNameChange,
  onToggleFullscreen,
  onToggleMute,
  onSelectCar,
  onSelectPaint,
  onSelectTrack,
  onSelectTimeOfDay,
  onSetCameraMode,
  onSetSteeringMode,
  onSetPlowTier,
  onSetPlowAngle,
  onStartSolo,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
}: GarageOverlayProps) {
  const [joinCode, setJoinCode] = useState('');
  const [showJoinInput, setShowJoinInput] = useState(false);

  const selectedCar = getCarSpec(hud.carId);
  const selectedTrack = TRACK_DEFS.find((t) => t.id === hud.trackId) ?? TRACK_DEFS[0];

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length >= 4) {
      onJoinRoom(joinCode.trim());
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between overflow-hidden">
      {/* Soft edge readability gradients — leaves center 3D supercar bright & completely clear */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-24"
        style={{
          background:
            'linear-gradient(180deg, rgba(7,10,15,0.78) 0%, rgba(7,10,15,0.34) 55%, rgba(7,10,15,0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-28"
        style={{
          background:
            'linear-gradient(0deg, rgba(7,10,15,0.92) 0%, rgba(7,10,15,0.52) 55%, rgba(7,10,15,0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-0 hidden w-60 sm:block lg:w-72"
        style={{
          background:
            'linear-gradient(90deg, rgba(6,9,14,0.82) 0%, rgba(6,9,14,0.48) 58%, rgba(6,9,14,0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 right-0 hidden w-72 sm:block lg:w-80"
        style={{
          background:
            'linear-gradient(270deg, rgba(6,9,14,0.82) 0%, rgba(6,9,14,0.42) 60%, rgba(6,9,14,0) 100%)',
        }}
      />

      {/* TOP BAR — Single-line motorsport header */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-3.5 pt-2 sm:px-6 lg:pt-4">
        <div className="min-w-0 flex items-center gap-2.5 sm:gap-3.5">
          {/* Custom inline motorsport emblem */}
          <svg
            viewBox="0 0 36 28"
            className="h-5 w-7 shrink-0 lg:h-7 lg:w-9"
            aria-hidden="true"
          >
            <polygon points="4,24 16,4 23,4 11,24" fill="#f59e0b" />
            <polygon points="15,24 27,4 32,4 20,24" fill="#eef4fa" />
            <polygon points="24,24 31,13 34,13 27,24" fill="#06b6d4" />
          </svg>
          <div className="min-w-0">
            <h1
              className="font-display truncate text-lg font-extrabold italic leading-none tracking-tight text-white lg:text-3xl"
              style={{ textShadow: '0 3px 18px rgba(0,0,0,0.8)' }}
            >
              APEX PASS
            </h1>
            <p
              className="mt-0.5 truncate text-[10px] font-medium text-slate-200 lg:text-xs"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.85)' }}
            >
              <span>{selectedTrack.name}</span>
              {hud.bestTimeMs !== null && (
                <>
                  <span className="mx-1.5 text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-300">Best </span>
                  <span className="font-mono-num font-bold text-[#f59e0b]">
                    {formatRaceTime(hud.bestTimeMs)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Top-Right Driver Tag + Square Icon Actions */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <label className="clip-cut-sm inline-flex h-9 items-center gap-2 border border-white/15 bg-[#0b1018]/86 px-2.5 text-xs focus-within:border-[#f59e0b]">
            <span className="hidden text-[10px] font-semibold tracking-wider text-slate-400 uppercase sm:inline">
              Driver
            </span>
            <input
              type="text"
              maxLength={18}
              value={driverName}
              aria-label="Driver name"
              onChange={(e) => onDriverNameChange(e.target.value)}
              placeholder="Driver"
              className="h-full w-20 bg-transparent py-0 text-xs font-bold leading-none text-white outline-none placeholder:text-slate-500 sm:w-28"
            />
          </label>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label="Toggle fullscreen landscape"
            className="clip-cut-sm flex h-9 w-9 cursor-pointer items-center justify-center border border-white/15 bg-[#0b1018]/86 text-slate-200 transition-colors hover:border-white/35 hover:bg-[#17202e] hover:text-white"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="clip-cut-sm flex h-9 w-9 cursor-pointer items-center justify-center border border-white/15 bg-[#0b1018]/86 text-slate-200 transition-colors hover:border-white/35 hover:bg-[#17202e] hover:text-white"
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* MIDDLE SHOWCASE REGION — Open center for 3D supercar; perimeter left specs & right launch rail */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-between px-3.5 py-1 sm:px-6 lg:py-2">
        {/* LEFT FLOATING VEHICLE TELEMETRY (No heavy card box — pure AAA motorsport HUD typography) */}
        <aside className="hidden w-40 flex-col justify-center gap-1 sm:flex md:w-48 lg:w-52 lg:gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[9px] font-semibold tracking-widest text-[#f59e0b] uppercase lg:text-[10px]">
              <span>{selectedCar.classLabel}</span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-slate-200">{selectedCar.topSpeedKmh} km/h</span>
            </div>
            <h2
              className="font-display text-lg font-extrabold italic leading-none tracking-tight text-white lg:mt-0.5 lg:text-2xl lg:leading-tight"
              style={{ textShadow: '0 3px 14px rgba(0,0,0,0.85)' }}
            >
              {selectedCar.name}
            </h2>
            <p
              className="mt-0.5 hidden text-[11px] leading-snug text-slate-300 lg:block"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.9)' }}
            >
              {selectedCar.tagline}
            </p>
          </div>

          {/* Razor-sharp horizontal telemetry bars */}
          <div className="flex flex-col gap-0.5 lg:gap-1.5">
            {[
              { label: 'Speed', val: selectedCar.stats.speed },
              { label: 'Accel', val: selectedCar.stats.accel },
              { label: 'Grip', val: selectedCar.stats.handling },
              { label: 'Nitro', val: selectedCar.stats.nitro },
            ].map((stat) => (
              <div key={stat.label}>
                <div
                  className="flex items-center justify-between text-[9px] font-semibold tracking-wider text-slate-200 uppercase lg:text-[10px]"
                  style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}
                >
                  <span>{stat.label}</span>
                  <span className="font-mono-num text-white">{stat.val}</span>
                </div>
                <div className="mt-[1px] h-1 w-full -skew-x-12 overflow-hidden bg-black/60 ring-1 ring-white/10 lg:mt-0.5 lg:h-1.5">
                  <div
                    className="h-full transition-[width] duration-200"
                    style={{
                      width: `${stat.val}%`,
                      backgroundColor: hud.paintHex === '#1c222b' ? '#06b6d4' : '#f59e0b',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Live Paint Finish Swatches */}
          <div className="pointer-events-auto lg:pt-0.5">
            <div
              className="mb-0.5 text-[8px] font-semibold tracking-widest text-slate-300 uppercase lg:mb-1 lg:text-[9px]"
              style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}
            >
              Paint
            </div>
            <div className="flex flex-wrap items-center gap-1 lg:gap-1.5">
              {PAINT_SWATCHES.map((sw) => {
                const active = hud.paintHex.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => onSelectPaint(sw.hex)}
                    title={sw.name}
                    aria-label={`Paint ${sw.name}`}
                    aria-pressed={active}
                    className={`h-4 w-4 -skew-x-12 cursor-pointer border transition-transform lg:h-5 lg:w-5 ${
                      active
                        ? 'scale-115 border-white shadow-[0_0_0_2px_rgba(245,158,11,0.9)]'
                        : 'border-white/30 hover:scale-110 hover:border-white/80'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Snow Plow Blade Upgrade + Live Angle Control */}
          <div className="pointer-events-auto pt-0.5 lg:pt-1">
            <div
              className="mb-0.5 flex items-center justify-between text-[8px] font-semibold tracking-widest text-slate-300 uppercase lg:mb-1 lg:text-[9px]"
              style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}
            >
              <span>Snow Plow</span>
              {hud.plowTier !== 'none' && (
                <span className="font-mono-num text-[#f59e0b]">
                  {hud.plowAngleDeg === 0
                    ? 'Center'
                    : hud.plowAngleDeg < 0
                      ? `L ${Math.abs(hud.plowAngleDeg)}°`
                      : `R ${hud.plowAngleDeg}°`}
                </span>
              )}
            </div>
            <div
              className="grid grid-cols-3 gap-0.5 bg-[#0a0f16]/85 p-0.5 ring-1 ring-white/15"
              role="group"
              aria-label="Snow plow blade upgrade"
            >
              {(
                [
                  { id: 'none', label: 'Off' },
                  { id: 'steel', label: 'Steel' },
                  { id: 'heavy', label: 'Heavy' },
                ] as Array<{ id: PlowTier; label: string }>
              ).map((opt) => {
                const active = hud.plowTier === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetPlowTier(opt.id)}
                    className={`cursor-pointer px-1 py-0.5 text-[9px] font-bold transition-colors whitespace-nowrap lg:py-1 lg:text-[10px] ${
                      active
                        ? 'bg-[#f59e0b] text-[#0b0f14]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {hud.plowTier !== 'none' && (
              <label className="mt-0.5 flex items-center gap-1.5 text-[8px] font-semibold text-slate-300 lg:mt-1 lg:gap-2 lg:text-[9px]">
                <span className="shrink-0">L</span>
                <input
                  type="range"
                  min={-35}
                  max={35}
                  step={5}
                  value={hud.plowAngleDeg}
                  aria-label="Snow plow blade angle"
                  onChange={(e) => onSetPlowAngle(Number(e.target.value))}
                  className="h-1 w-full cursor-pointer appearance-none rounded bg-black/70 accent-[#f59e0b] lg:h-1.5"
                />
                <span className="shrink-0">R</span>
              </label>
            )}
          </div>
        </aside>

        {/* RIGHT FLOATING EVENT SETUP & PLAY LAUNCH RAIL (Desktop & Landscape Mobile) */}
        <aside className="pointer-events-auto hidden w-[232px] flex-col justify-center gap-1.5 sm:flex md:w-[248px] lg:gap-2">
          {/* Compact Track Format & Environment Strip */}
          <div className="flex flex-col gap-1.5">
            {/* Track Format */}
            <div
              className="grid grid-cols-3 gap-1 bg-[#0a0f16]/80 p-1 ring-1 ring-white/12"
              role="group"
              aria-label="Track format"
            >
              {TRACK_DEFS.map((t) => {
                const active = hud.trackId === t.id;
                const label =
                  t.id === 'summit-pass'
                    ? 'Pass'
                    : t.id === 'col-de-apex'
                      ? '2-Lap'
                      : 'Dirt';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTrack(t.id as TrackId)}
                    aria-pressed={active}
                    title={t.name}
                    className={`cursor-pointer truncate px-1.5 py-1 text-[10px] font-bold tracking-wide transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#f59e0b] text-[#0b0f14]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Time of Day */}
            <div
              className="grid grid-cols-3 gap-1 bg-[#0a0f16]/80 p-1 ring-1 ring-white/12"
              role="group"
              aria-label="Time of day"
            >
              {TIME_PRESETS.map((p) => {
                const active = hud.timeOfDay === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectTimeOfDay(p.id as TimeOfDay)}
                    aria-pressed={active}
                    className={`cursor-pointer px-1 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#06b6d4] text-[#062028]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>

            {/* Camera & Steering Controls Row */}
            <div className="flex gap-1.5">
              <div
                className="grid flex-1 grid-cols-3 gap-0.5 bg-[#0a0f16]/88 p-0.5 ring-1 ring-white/15"
                role="group"
                aria-label="Camera view"
              >
                {CAMERA_OPTIONS.map((c) => {
                  const active = hud.cameraMode === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSetCameraMode(c.id)}
                      aria-pressed={active}
                      className={`cursor-pointer px-1.5 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white/22 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
              <div
                className="flex gap-0.5 bg-[#0a0f16]/88 p-0.5 ring-1 ring-white/15"
                role="group"
                aria-label="Steering mode"
              >
                {(['keys', 'wheel'] as SteeringMode[]).map((sm) => {
                  const active = hud.steeringMode === sm;
                  return (
                    <button
                      key={sm}
                      type="button"
                      onClick={() => onSetSteeringMode(sm)}
                      aria-pressed={active}
                      className={`cursor-pointer px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white/22 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sm === 'wheel' ? 'Wheel' : 'Keys'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* PRIMARY CTA — Bold chamfered motorsport start button */}
          <button
            type="button"
            data-start="true"
            onClick={onStartSolo}
            className="clip-cut-md group flex h-11 w-full cursor-pointer items-center justify-between bg-[#f59e0b] px-4 text-[#0b0f14] shadow-[0_10px_28px_rgba(245,158,11,0.28)] transition-colors hover:bg-[#fbbf24]"
          >
            <span className="flex items-center gap-2 font-display text-sm font-extrabold italic tracking-wide uppercase">
              <Play className="h-4 w-4 fill-current" />
              Race vs AI
            </span>
            <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>

          {/* SECONDARY CTA — Online Multiplayer */}
          <button
            type="button"
            onClick={onQuickMatch}
            className="clip-cut-sm flex h-9 w-full cursor-pointer items-center justify-center gap-2 bg-[#06b6d4] px-3 font-display text-xs font-extrabold italic tracking-wide text-[#062028] uppercase transition-colors hover:bg-[#22d3ee]"
          >
            <Users className="h-3.5 w-3.5" />
            Online Quick Match
          </button>

          {/* Private Room Links */}
          {!showJoinInput ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onCreateRoom}
                className="clip-cut-sm cursor-pointer border border-white/15 bg-[#0c121b]/88 px-2 py-1.5 text-[10px] font-bold tracking-wide text-slate-200 transition-colors hover:border-white/35 hover:bg-[#17202e] hover:text-white whitespace-nowrap"
              >
                Create Room
              </button>
              <button
                type="button"
                onClick={() => setShowJoinInput(true)}
                className="clip-cut-sm cursor-pointer border border-white/15 bg-[#0c121b]/88 px-2 py-1.5 text-[10px] font-bold tracking-wide text-slate-200 transition-colors hover:border-white/35 hover:bg-[#17202e] hover:text-white whitespace-nowrap"
              >
                Join Code
              </button>
            </div>
          ) : (
            <form className="flex gap-1" onSubmit={handleJoinSubmit}>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                aria-label="Room code"
                autoFocus
                className="min-w-0 flex-1 border border-white/25 bg-[#0c121b]/95 px-2 py-1 font-mono-num text-xs font-bold tracking-widest text-white uppercase outline-none focus:border-[#06b6d4]"
              />
              <button
                type="submit"
                className="cursor-pointer bg-[#06b6d4] px-2.5 py-1 text-[10px] font-extrabold text-[#062028] uppercase"
              >
                Join
              </button>
              <button
                type="button"
                onClick={() => setShowJoinInput(false)}
                aria-label="Cancel join code"
                className="flex cursor-pointer items-center justify-center border border-white/15 bg-[#0c121b]/90 px-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </aside>
      </div>

      {/* BOTTOM PERIMETER SHOWROOM DOCK — Slim single row on landscape/desktop; clean compact stack on portrait mobile */}
      <footer className="pointer-events-auto relative z-10 px-3.5 pb-2 sm:px-6 lg:pb-3.5">
        {/* Landscape & Desktop: Sleek 4-car showroom strip */}
        <div className="hidden items-end justify-between gap-4 sm:flex">
          <div
            className="grid flex-1 max-w-2xl grid-cols-4 gap-2"
            role="group"
            aria-label="Select vehicle"
          >
            {CAR_SPECS.map((car) => {
              const active = hud.carId === car.id;
              const stripeColor = active ? hud.paintHex : car.defaultPaint;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => onSelectCar(car.id)}
                  aria-pressed={active}
                  className={`clip-cut-sm group relative flex cursor-pointer flex-col items-start overflow-hidden border px-2.5 py-1.5 text-left transition-colors lg:px-3 lg:py-2 ${
                    active
                      ? 'border-[#f59e0b]/90 bg-[#121a26]/95 text-white'
                      : 'border-white/12 bg-[#0a0f16]/82 text-slate-300 hover:border-white/30 hover:bg-[#131b26]/92 hover:text-white'
                  }`}
                >
                  {/* Color livery accent bar */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] transition-opacity"
                    style={{
                      backgroundColor: active ? '#f59e0b' : stripeColor,
                      opacity: active ? 1 : 0.7,
                    }}
                  />
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="truncate font-display text-xs font-bold tracking-tight">
                      {car.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 -skew-x-12"
                      style={{ backgroundColor: stripeColor }}
                    />
                  </div>
                  <div className="mt-0.5 flex w-full items-center justify-between text-[10px]">
                    <span className="truncate text-slate-400">{car.classLabel}</span>
                    <span className="font-mono-num font-semibold text-slate-200">
                      {car.topSpeedKmh}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <p className="hidden pb-1 text-[11px] font-medium text-slate-300/90 lg:block whitespace-nowrap">
            WASD Drive <span className="text-slate-500">·</span> Space Drift{' '}
            <span className="text-slate-500">·</span> Shift Nitro{' '}
            <span className="text-slate-500">·</span> Enter Start
          </p>
        </div>

        {/* Portrait Mobile (< 640px): Compact bottom showroom dock keeping top 45% clear for the car */}
        <div className="flex flex-col gap-2 sm:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display truncate text-base font-extrabold italic leading-none text-white">
                {selectedCar.name}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold text-[#f59e0b]">
                {selectedCar.classLabel}{' '}
                <span className="text-slate-400">·</span>{' '}
                <span className="font-mono-num text-slate-200">
                  {selectedCar.topSpeedKmh} km/h
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {PAINT_SWATCHES.map((sw) => {
                const active = hud.paintHex.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => onSelectPaint(sw.hex)}
                    aria-label={`Paint ${sw.name}`}
                    className={`h-4.5 w-4.5 -skew-x-12 cursor-pointer border ${
                      active ? 'scale-115 border-white' : 'border-white/30'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Horizontal scrollable car chips */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {CAR_SPECS.map((car) => {
              const active = hud.carId === car.id;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => onSelectCar(car.id)}
                  className={`clip-cut-sm shrink-0 cursor-pointer border px-2.5 py-1.5 text-left ${
                    active
                      ? 'border-[#f59e0b] bg-[#161f2d]/95 text-white'
                      : 'border-white/12 bg-[#0a0f16]/85 text-slate-300'
                  }`}
                >
                  <div className="font-display text-[11px] font-bold whitespace-nowrap">
                    {car.name}
                  </div>
                  <div className="font-mono-num text-[9px] text-slate-400">
                    {car.topSpeedKmh} km/h
                  </div>
                </button>
              );
            })}
          </div>

          {/* Compact Track & Time & Controls */}
          <div className="grid grid-cols-2 gap-1.5">
            <div className="grid grid-cols-3 gap-0.5 bg-[#0a0f16]/86 p-0.5 ring-1 ring-white/12">
              {TRACK_DEFS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrack(t.id as TrackId)}
                  title={t.name}
                  className={`cursor-pointer truncate px-1 py-1 text-[10px] font-bold ${
                    hud.trackId === t.id
                      ? 'bg-[#f59e0b] text-[#0b0f14]'
                      : 'text-slate-300'
                  }`}
                >
                  {t.id === 'summit-pass' ? 'Pass' : t.id === 'col-de-apex' ? '2-Lap' : 'Dirt'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-0.5 bg-[#0a0f16]/86 p-0.5 ring-1 ring-white/12">
              {TIME_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectTimeOfDay(p.id as TimeOfDay)}
                  className={`cursor-pointer px-1 py-1 text-[10px] font-bold ${
                    hud.timeOfDay === p.id
                      ? 'bg-[#06b6d4] text-[#062028]'
                      : 'text-slate-300'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Compact Mobile Snow Plow Upgrade */}
          <div className="flex items-center gap-1.5">
            <div className="grid w-36 shrink-0 grid-cols-3 gap-0.5 bg-[#0a0f16]/86 p-0.5 ring-1 ring-white/12">
              {(
                [
                  { id: 'none', label: 'No Plow' },
                  { id: 'steel', label: 'Steel' },
                  { id: 'heavy', label: 'Heavy' },
                ] as Array<{ id: PlowTier; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetPlowTier(opt.id)}
                  className={`cursor-pointer px-0.5 py-1 text-[9px] font-bold whitespace-nowrap ${
                    hud.plowTier === opt.id
                      ? 'bg-[#f59e0b] text-[#0b0f14]'
                      : 'text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {hud.plowTier !== 'none' && (
              <label className="flex flex-1 items-center gap-1.5 bg-[#0a0f16]/82 px-2 py-1 text-[9px] font-semibold text-slate-200 ring-1 ring-white/12">
                <input
                  type="range"
                  min={-35}
                  max={35}
                  step={5}
                  value={hud.plowAngleDeg}
                  aria-label="Snow plow blade angle"
                  onChange={(e) => onSetPlowAngle(Number(e.target.value))}
                  className="h-1 w-full cursor-pointer accent-[#f59e0b]"
                />
                <span className="font-mono-num shrink-0 text-[#f59e0b]">{hud.plowAngleDeg}°</span>
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-start="true"
              onClick={onStartSolo}
              className="clip-cut-sm flex h-11 cursor-pointer items-center justify-center gap-1.5 bg-[#f59e0b] font-display text-sm font-extrabold italic text-[#0b0f14] uppercase"
            >
              <Play className="h-4 w-4 fill-current" />
              Race vs AI
            </button>
            <button
              type="button"
              onClick={onQuickMatch}
              className="clip-cut-sm flex h-11 cursor-pointer items-center justify-center gap-1.5 bg-[#06b6d4] font-display text-xs font-extrabold italic text-[#062028] uppercase"
            >
              <Users className="h-3.5 w-3.5" />
              Online
            </button>
          </div>
          {!showJoinInput ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onCreateRoom}
                className="clip-cut-sm cursor-pointer border border-white/15 bg-[#0c121b]/88 py-1.5 text-[10px] font-bold text-slate-200"
              >
                Create Room
              </button>
              <button
                type="button"
                onClick={() => setShowJoinInput(true)}
                className="clip-cut-sm cursor-pointer border border-white/15 bg-[#0c121b]/88 py-1.5 text-[10px] font-bold text-slate-200"
              >
                Join Code
              </button>
            </div>
          ) : (
            <form className="flex gap-1" onSubmit={handleJoinSubmit}>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                aria-label="Room code"
                className="min-w-0 flex-1 border border-white/25 bg-[#0c121b]/95 px-2.5 py-1.5 font-mono-num text-xs font-bold tracking-widest text-white uppercase outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer bg-[#06b6d4] px-3 py-1.5 text-xs font-extrabold text-[#062028] uppercase"
              >
                Join
              </button>
              <button
                type="button"
                onClick={() => setShowJoinInput(false)}
                aria-label="Cancel join code"
                className="flex cursor-pointer items-center justify-center border border-white/15 bg-[#0c121b]/90 px-2 text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </div>
      </footer>
    </div>
  );
}
