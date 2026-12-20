import { useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { HudSnapshot } from '../racing/types';

interface DrivingControlsProps {
  hud: HudSnapshot;
  onVirtualChange: (patch: Partial<{ throttle: number; steer: number; drift: boolean; nitro: boolean }>) => void;
  onHonk: () => void;
}

const MAX_WHEEL_DEG = 165;

export function DrivingControls({ hud, onVirtualChange, onHonk }: DrivingControlsProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startAngleRef = useRef(0);
  const baseDegRef = useRef(0);
  const [dragDeg, setDragDeg] = useState<number | null>(null);
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const [driftHeld, setDriftHeld] = useState(false);
  const [nitroHeld, setNitroHeld] = useState(false);

  const isCockpit = hud.cameraMode === 'cockpit';
  const showWheel = hud.steeringMode === 'wheel';
  const displayWheelDeg = dragDeg !== null ? dragDeg : -hud.steerVisual * 145;

  const getPointerAngleDeg = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return (Math.atan2(clientY - (rect.top + rect.height / 2), clientX - (rect.left + rect.width / 2)) * 180) / Math.PI;
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = wheelRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const dist = Math.hypot(e.clientX - (rect.left + rect.width / 2), e.clientY - (rect.top + rect.height / 2));
      if (dist < rect.width * 0.2) {
        onHonk();
        return;
      }
    }
    draggingRef.current = true;
    startAngleRef.current = getPointerAngleDeg(e.clientX, e.clientY);
    baseDegRef.current = -hud.steerVisual * 145;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const cur = getPointerAngleDeg(e.clientX, e.clientY);
    let delta = cur - startAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const nextDeg = Math.max(-MAX_WHEEL_DEG, Math.min(MAX_WHEEL_DEG, baseDegRef.current + delta));
    setDragDeg(nextDeg);
    onVirtualChange({ steer: Math.max(-1, Math.min(1, -nextDeg / MAX_WHEEL_DEG)) });
  };

  const releaseWheel = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragDeg(null);
    onVirtualChange({ steer: 0 });
  };

  const gasActive = gasHeld || hud.throttleInput > 0.1;
  const brakeActive = brakeHeld || hud.throttleInput < -0.1;
  const driftActive = driftHeld || hud.drifting;
  const nitroActive = nitroHeld || hud.nitroActive;

  const rpmClamped = Math.max(0.06, Math.min(1, hud.rpmPct));
  const arcLen = 138;
  const rpmDashOffset = arcLen * (1 - rpmClamped);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none">
      {/* Subtle speed-line frame glow during Nitro boost */}
      {hud.nitroActive && (
        <div
          className="animate-speed-lines pointer-events-none fixed inset-0"
          style={{
            boxShadow: 'inset 0 0 110px rgba(6, 182, 212, 0.35)',
          }}
        />
      )}

      {/* Cockpit A-pillars & dashboard lip */}
      {isCockpit && (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 120 1000"
            preserveAspectRatio="none"
            className="absolute top-0 bottom-0 left-0 h-full w-8 opacity-90 sm:w-14"
          >
            <polygon points="0,0 72,0 20,1000 0,1000" fill="#090d12" />
            <polygon points="72,0 80,0 28,1000 20,1000" fill="#1e293b" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 120 1000"
            preserveAspectRatio="none"
            className="absolute top-0 right-0 bottom-0 h-full w-8 opacity-90 sm:w-14"
          >
            <polygon points="120,0 48,0 100,1000 120,1000" fill="#090d12" />
            <polygon points="48,0 40,0 92,1000 100,1000" fill="#1e293b" />
          </svg>
          <div className="absolute right-0 bottom-0 left-0 h-14 border-t border-white/10 bg-gradient-to-t from-[#070a0f] via-[#0e141d]/92 to-[#141c27]/80 sm:h-16" />
        </>
      )}

      {/* Dr. Driving Interactive Steering Wheel */}
      {showWheel && (
        <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-col items-center sm:bottom-4 sm:left-6">
          <div
            ref={wheelRef}
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={releaseWheel}
            onPointerCancel={releaseWheel}
            style={{
              touchAction: 'none',
              transform: `rotate(${displayWheelDeg}deg)`,
            }}
            className="relative h-36 w-36 cursor-grab active:cursor-grabbing sm:h-44 sm:w-44"
            title="Drag to steer · Tap center for horn"
          >
            <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_12px_22px_rgba(0,0,0,0.7)]">
              <defs>
                <radialGradient id="gtHub" cx="50%" cy="38%" r="65%">
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="100%" stopColor="#0f172a" />
                </radialGradient>
              </defs>
              <circle cx="100" cy="100" r="80" fill="none" stroke="#0c1118" strokeWidth="22" />
              <circle cx="100" cy="100" r="80" fill="none" stroke="#243040" strokeWidth="16" />
              <rect x="95" y="10" width="10" height="22" rx="2" fill="#f59e0b" />
              <path d="M 28 92 L 172 92 L 166 112 L 34 112 Z" fill="#334155" />
              <path d="M 86 110 L 114 110 L 110 172 L 90 172 Z" fill="#334155" />
              <circle cx="100" cy="102" r="30" fill="url(#gtHub)" stroke="#64748b" strokeWidth="2.5" />
              <text x="100" y="106" textAnchor="middle" fill="#f59e0b" fontSize="10" fontWeight="700" letterSpacing="1.2">
                APEX
              </text>
            </svg>
          </div>
          <span className="mt-0.5 text-[10px] font-medium text-slate-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            Drag to steer · A/D
          </span>
        </div>
      )}

      {/* Center Digital Motorsport Gauge Cluster (sits above wheel/pedals on narrow phones!) */}
      <div className="pointer-events-none absolute bottom-44 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/12 bg-[#0b0f14]/92 px-3.5 py-2 text-white shadow-2xl md:bottom-4 md:gap-5 md:px-5">
        <div className="relative flex h-11 w-20 items-end justify-center sm:h-13 sm:w-24">
          <svg viewBox="0 0 110 62" className="h-full w-full overflow-visible">
            <path d="M 10 56 A 44 44 0 0 1 100 56" fill="none" stroke="#1e293b" strokeWidth="8" strokeLinecap="round" />
            <path
              d="M 10 56 A 44 44 0 0 1 100 56"
              fill="none"
              stroke={hud.nitroActive ? '#06b6d4' : rpmClamped > 0.86 ? '#ef4444' : rpmClamped > 0.65 ? '#f59e0b' : '#22c55e'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={arcLen}
              strokeDashoffset={rpmDashOffset}
            />
          </svg>
          <span className="font-race absolute bottom-0 text-[9px] font-semibold tracking-wider text-slate-400">
            RPM
          </span>
        </div>

        <div className="flex flex-col items-center border-x border-white/10 px-3 sm:px-4">
          <span className="font-mono-num text-2xl font-bold leading-none text-white sm:text-3xl">
            {hud.speedKmh}
          </span>
          <span className="mt-0.5 text-[10px] font-medium text-slate-400">km/h</span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono-num text-lg font-bold leading-none text-[#f59e0b]">{hud.gear}</span>
            <span className={`font-race text-[10px] font-bold ${hud.drifting ? 'text-[#f59e0b]' : 'text-slate-500'}`}>
              {hud.drifting ? 'DRIFT' : 'AWD'}
            </span>
          </div>
          {/* Compact Nitro Charge Bar */}
          <div className="flex items-center gap-1.5">
            <Flame className={`h-3 w-3 ${hud.nitroActive ? 'text-[#06b6d4]' : 'text-slate-400'}`} />
            <div className="h-1.5 w-16 overflow-hidden rounded-sm bg-slate-800 sm:w-20">
              <div
                className={`h-full transition-[width] duration-75 ${hud.nitroActive ? 'bg-[#06b6d4]' : 'bg-[#f59e0b]'}`}
                style={{ width: `${Math.round(hud.nitroPct * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Pedals (Wheel mode) */}
      {showWheel && (
        <div className="pointer-events-auto absolute right-3 bottom-3 flex items-end gap-2 sm:right-6 sm:bottom-4 sm:gap-2.5">
          {/* Nitro Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setNitroHeld(true);
              onVirtualChange({ nitro: true });
            }}
            onPointerUp={() => {
              setNitroHeld(false);
              onVirtualChange({ nitro: false });
            }}
            onPointerCancel={() => {
              setNitroHeld(false);
              onVirtualChange({ nitro: false });
            }}
            onLostPointerCapture={() => {
              setNitroHeld(false);
              onVirtualChange({ nitro: false });
            }}
            style={{ touchAction: 'none' }}
            className={`relative z-20 flex h-16 w-13 select-none flex-col items-center justify-center overflow-hidden rounded-lg border text-[9px] font-bold uppercase shadow-xl cursor-pointer transition-transform ${
              nitroActive
                ? 'translate-y-1 border-[#22d3ee] bg-[#083344] text-[#ecfeff]'
                : hud.nitroPct >= 0.05
                  ? 'border-[#0891b2]/80 bg-[#0b1c26]/95 text-[#22d3ee]'
                  : 'border-white/15 bg-[#0e141b]/90 text-slate-500'
            }`}
            title="Hold for Nitro (Shift)"
          >
            <div
              className={`pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-75 ${
                nitroActive ? 'bg-[#06b6d4]/45' : 'bg-[#06b6d4]/22'
              }`}
              style={{ height: `${Math.round(hud.nitroPct * 100)}%` }}
            />
            <Flame className="relative h-4 w-4" />
            <span className="relative mt-0.5 leading-none">Nitro</span>
            <span className="relative mt-0.5 font-mono-num text-[8px] leading-none opacity-85">
              {Math.round(hud.nitroPct * 100)}%
            </span>
          </button>

          {/* Drift Button */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDriftHeld(true);
              onVirtualChange({ drift: true });
            }}
            onPointerUp={() => {
              setDriftHeld(false);
              onVirtualChange({ drift: false });
            }}
            onPointerCancel={() => {
              setDriftHeld(false);
              onVirtualChange({ drift: false });
            }}
            style={{ touchAction: 'none' }}
            className={`flex h-16 w-11 flex-col items-center justify-center rounded-lg border text-[9px] font-bold uppercase shadow-xl cursor-pointer transition-transform ${
              driftActive
                ? 'translate-y-1 border-[#f59e0b] bg-[#3b2809] text-[#fcd34d]'
                : 'border-white/20 bg-[#141a24]/95 text-slate-300'
            }`}
            title="Hold to Drift (Space)"
          >
            <span className="h-4 w-1.5 rounded-sm bg-current opacity-85" />
            <span className="mt-1">Drift</span>
          </button>

          {/* Brake Pedal */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setBrakeHeld(true);
              onVirtualChange({ throttle: -1 });
            }}
            onPointerUp={() => {
              setBrakeHeld(false);
              onVirtualChange({ throttle: gasHeld ? 1 : 0 });
            }}
            onPointerCancel={() => {
              setBrakeHeld(false);
              onVirtualChange({ throttle: gasHeld ? 1 : 0 });
            }}
            style={{ touchAction: 'none' }}
            className={`flex h-20 w-13 flex-col items-center justify-between rounded-lg border-2 p-2 shadow-xl cursor-pointer transition-transform sm:h-24 sm:w-14 ${
              brakeActive
                ? 'translate-y-1.5 border-[#ef4444] bg-[#3a1216] text-[#fca5a5]'
                : 'border-slate-500/60 bg-[#151b24]/95 text-slate-200'
            }`}
          >
            <div className="flex w-full flex-col gap-1">
              <div className="h-1 w-full rounded-sm bg-current opacity-65" />
              <div className="h-1 w-full rounded-sm bg-current opacity-65" />
              <div className="h-1 w-full rounded-sm bg-current opacity-65" />
            </div>
            <span className="text-[9px] font-bold uppercase">Brake</span>
          </button>

          {/* Gas Pedal */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setGasHeld(true);
              onVirtualChange({ throttle: 1 });
            }}
            onPointerUp={() => {
              setGasHeld(false);
              onVirtualChange({ throttle: brakeHeld ? -1 : 0 });
            }}
            onPointerCancel={() => {
              setGasHeld(false);
              onVirtualChange({ throttle: brakeHeld ? -1 : 0 });
            }}
            style={{ touchAction: 'none' }}
            className={`flex h-28 w-14 flex-col items-center justify-between rounded-lg border-2 p-2 shadow-xl cursor-pointer transition-transform sm:h-32 sm:w-15 ${
              gasActive
                ? 'translate-y-1.5 border-[#f59e0b] bg-[#3a250b] text-[#fde68a]'
                : 'border-slate-400/70 bg-[#1a222d]/95 text-white'
            }`}
          >
            <div className="flex w-full flex-col gap-1.5">
              <div className="h-1 w-full rounded-sm bg-current opacity-70" />
              <div className="h-1 w-full rounded-sm bg-current opacity-70" />
              <div className="h-1 w-full rounded-sm bg-current opacity-70" />
              <div className="h-1 w-full rounded-sm bg-current opacity-70" />
            </div>
            <span className="text-[10px] font-bold uppercase">Gas</span>
          </button>
        </div>
      )}
    </div>
  );
}
