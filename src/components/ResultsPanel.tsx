import { RotateCcw, Trophy } from 'lucide-react';
import { HudSnapshot, formatOrdinal, formatRaceTime, getCarSpec } from '../racing/types';

interface ResultsPanelProps {
  hud: HudSnapshot;
  onRematch: () => void;
  onGarage: () => void;
}

export function ResultsPanel({ hud, onRematch, onGarage }: ResultsPanelProps) {
  const results = hud.finishedResults;
  const winnerMs = results[0]?.finishTimeMs ?? 0;
  const myResult = results.find((r) => r.id === hud.myId);
  const myPos = myResult?.position ?? hud.position;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/70 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#0b0f14] p-6 text-white shadow-2xl animate-slide-up">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#f59e0b]">
              <Trophy className="h-4 w-4" />
              <span>{myPos === 1 ? 'Victory — First Place' : 'Race Complete'}</span>
              {hud.newRecord && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#06b6d4]">New Personal Best</span>
                </>
              )}
            </div>
            <h2 className="font-display mt-1 text-3xl font-bold tracking-tight text-white">
              Finished {formatOrdinal(myPos)}
            </h2>
          </div>
          <div className="text-right">
            <div className="font-mono-num text-2xl font-bold text-white">
              {formatRaceTime(myResult?.finishTimeMs ?? hud.raceElapsedMs)}
            </div>
            <div className="text-xs text-slate-400">
              Top {hud.topSpeedKmh} km/h <span aria-hidden="true">·</span> Drift {hud.driftTimeSec.toFixed(1)}s
            </div>
          </div>
        </div>

        {/* Standings Table */}
        <div className="mt-4 divide-y divide-white/8 overflow-hidden rounded-lg border border-white/10 bg-[#101620]">
          {results.map((r) => {
            const isMe = r.id === hud.myId;
            const gapMs = Math.max(0, (r.finishTimeMs ?? winnerMs) - winnerMs);
            const spec = getCarSpec(r.carId);
            return (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm ${
                  isMe ? 'bg-[#1a2433]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono-num w-8 font-bold ${
                      r.position === 1 ? 'text-[#f59e0b]' : r.position <= 3 ? 'text-slate-100' : 'text-slate-400'
                    }`}
                  >
                    {formatOrdinal(r.position)}
                  </span>
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/25"
                    style={{ backgroundColor: r.paintHex }}
                  />
                  <div className="min-w-0">
                    <span className="truncate font-semibold text-white">
                      {r.name} {isMe ? '(You)' : ''}
                    </span>
                    <span className="ml-2 hidden text-xs text-slate-400 sm:inline">
                      {spec.name} {r.isAI ? '· AI' : ''}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono-num text-xs text-slate-400">
                    {r.position === 1 ? 'Lead' : `+${(gapMs / 1000).toFixed(2)}s`}
                  </span>
                  <span className="font-mono-num font-semibold text-white w-20 text-right">
                    {formatRaceTime(r.finishTimeMs)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onGarage}
            className="flex-1 rounded-lg border border-white/15 bg-[#151c27] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1f2938] cursor-pointer whitespace-nowrap"
          >
            Back to Garage
          </button>
          <button
            type="button"
            onClick={onRematch}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#f59e0b] px-5 py-2.5 text-sm font-bold text-[#0b0f14] transition-colors hover:bg-[#fbbf24] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            {hud.isMultiplayer ? 'Back to Lobby / Rematch' : 'Race Again'}
          </button>
        </div>
      </div>
    </div>
  );
}
