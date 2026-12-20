import { useState } from 'react';
import { Check, Copy, Play, Users, X } from 'lucide-react';
import { TRACK_DEFS } from '../racing/tracks';
import { HudSnapshot, TIME_PRESETS, TimeOfDay, TrackId, getCarSpec } from '../racing/types';

interface LobbyPanelProps {
  hud: HudSnapshot;
  onStartRace: () => void;
  onLeave: () => void;
  onSelectTrack: (trackId: TrackId) => void;
  onSelectTimeOfDay: (tod: TimeOfDay) => void;
}

export function LobbyPanel({
  hud,
  onStartRace,
  onLeave,
  onSelectTrack,
  onSelectTimeOfDay,
}: LobbyPanelProps) {
  const [copied, setCopied] = useState(false);
  const room = hud.room;
  if (!room) return null;

  const isHost = room.hostId === hud.myId;
  const humans = room.racers.filter((r) => !r.isAI);
  const track = TRACK_DEFS.find((t) => t.id === room.trackId) ?? TRACK_DEFS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in sandboxed iframes
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
      <div className="pointer-events-auto w-full max-w-2xl rounded-xl border border-white/15 bg-[#0b0f14]/94 p-6 text-white shadow-2xl animate-slide-up">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#06b6d4]">
              <Users className="h-3.5 w-3.5" />
              <span>{room.isPrivate ? 'Private Room' : 'Quick Match Lobby'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{humans.length}/6 Players</span>
            </div>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white">
              {track.name}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#161e29] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1f2a38] cursor-pointer whitespace-nowrap"
            >
              <span className="text-slate-400">Code</span>
              <span className="font-mono-num text-sm tracking-widest text-[#f59e0b]">{room.code}</span>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-slate-300" />}
            </button>
            <button
              type="button"
              onClick={onLeave}
              aria-label="Leave room"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#161e29] text-slate-300 hover:bg-[#243142] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Host Track & Time of Day controls */}
        {isHost && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-1 rounded-lg bg-[#141a23] p-1">
              {TRACK_DEFS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrack(t.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    room.trackId === t.id ? 'bg-[#f59e0b] text-[#0b0f14]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.formatLabel}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#141a23] p-1">
              {TIME_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectTimeOfDay(p.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    room.timeOfDay === p.id ? 'bg-[#06b6d4] text-[#0b0f14]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Connected Racers Grid */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {humans.map((r) => {
            const spec = getCarSpec(r.carId);
            const isMe = r.id === hud.myId;
            return (
              <div
                key={r.id}
                className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 ${
                  isMe ? 'border-[#f59e0b]/50 bg-[#18202c]' : 'border-white/10 bg-[#121822]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="h-7 w-7 shrink-0 rounded-md border border-white/25"
                    style={{ backgroundColor: r.paintHex }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">
                      {r.name} {isMe ? '(You)' : ''}
                    </div>
                    <div className="text-[11px] text-slate-400">{spec.name}</div>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[#06b6d4] whitespace-nowrap">
                  {r.id === room.hostId ? 'Host' : 'Ready'}
                </span>
              </div>
            );
          })}
          {Array.from({ length: Math.max(0, 6 - humans.length) }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="flex items-center justify-between rounded-lg border border-dashed border-white/12 px-3.5 py-2.5 text-xs text-slate-500"
            >
              <span>Open Grid Slot</span>
              <span>AI fill on start</span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Share code <strong className="font-mono-num text-white">{room.code}</strong> with friends to race live. Empty slots fill with AI cars.
          </p>
          {isHost ? (
            <button
              type="button"
              onClick={onStartRace}
              className="flex items-center gap-2 rounded-lg bg-[#f59e0b] px-6 py-2.5 text-sm font-bold text-[#0b0f14] transition-colors hover:bg-[#fbbf24] cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Race Now
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-300">Waiting for host to start...</span>
          )}
        </div>
      </div>
    </div>
  );
}
