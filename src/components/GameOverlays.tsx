import { Play, RotateCcw, ShieldAlert, Trophy, Volume2, VolumeX } from 'lucide-react';
import {
  DIFFICULTIES,
  type DifficultyId,
  type HudSnapshot,
} from '../game/types';
import { formatTime } from './GameHUD';

export type TouchControlsMode = 'auto' | 'on' | 'off';
export type LookSensitivityPreset = 'low' | 'medium' | 'high';

interface GameOverlaysProps {
  hud: HudSnapshot;
  selectedDifficulty: DifficultyId;
  muted: boolean;
  isTouchDevice: boolean;
  touchMode: TouchControlsMode;
  sensitivity: LookSensitivityPreset;
  onSelectDifficulty: (id: DifficultyId) => void;
  onToggleMute: () => void;
  onChangeTouchMode: (mode: TouchControlsMode) => void;
  onChangeSensitivity: (preset: LookSensitivityPreset) => void;
  onStartGame: () => void;
  onResumeGame: () => void;
  onReturnToTitle: () => void;
}

export function GameOverlays({
  hud,
  selectedDifficulty,
  muted,
  isTouchDevice,
  touchMode,
  sensitivity,
  onSelectDifficulty,
  onToggleMute,
  onChangeTouchMode,
  onChangeSensitivity,
  onStartGame,
  onResumeGame,
  onReturnToTitle,
}: GameOverlaysProps) {
  if (hud.phase === 'playing') return null;

  if (hud.phase === 'title') {
    const showTouchGuide =
      touchMode === 'on' || (touchMode === 'auto' && isTouchDevice);

    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-t from-[#07080a]/92 via-[#07080a]/75 to-[#07080a]/60 p-3 sm:p-6">
        <div className="relative w-full max-w-3xl max-h-full overflow-y-auto rounded-xl bg-[#090c11]/95 border border-cyan-500/20 p-4 sm:p-7 shadow-2xl grid grid-cols-1 sm:grid-cols-[1.15fr_1fr] gap-5 sm:gap-7 items-center">
          <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t border-l border-cyan-400/70 rounded-tl-xl" />
          <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b border-r border-cyan-400/70 rounded-br-xl" />

          {/* Left Column: Game Title, Simple Goal, Controls Keycaps, Play & Sound */}
          <div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-zinc-50 text-balance">
              The Robot Epocolipse
            </h1>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-zinc-300">
              Collect the glowing power cores to unlock the exit door and escape
              the evil robot hunting you through the maze.
            </p>

            {showTouchGuide ? (
              <p className="mt-3 text-[11px] sm:text-xs text-zinc-400">
                Left thumb moves · Swipe screen to look · Tap buttons for LIDAR
                Scan, Light, Crouch &amp; 180° turn.
              </p>
            ) : (
              <div className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg bg-[#0d121a] border border-white/10 p-2.5 text-[11px] text-zinc-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Move</span>
                  <kbd className="font-mono-tabular rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    WASD / ↑↓
                  </kbd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Look / Turn</span>
                  <kbd className="font-mono-tabular rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    Mouse · Q E ←→
                  </kbd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Sprint / Crouch</span>
                  <kbd className="font-mono-tabular rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    Shift · C
                  </kbd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">LIDAR / 180°</span>
                  <kbd className="font-mono-tabular rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    Space · X
                  </kbd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Light / Map</span>
                  <kbd className="font-mono-tabular rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    F · M
                  </kbd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Mute / Pause</span>
                  <kbd className="font-mono-tabular rounded border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    V · P
                  </kbd>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onStartGame}
                className="flex flex-1 min-h-[48px] items-center justify-center gap-2 rounded-lg bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-500 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
                className="flex h-12 items-center gap-2 rounded-lg bg-zinc-900 border border-white/10 px-4 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-zinc-400" />
                ) : (
                  <Volume2 className="h-4 w-4 text-zinc-200" />
                )}
                <span>{muted ? 'Sound Off' : 'Sound On'}</span>
              </button>
            </div>
          </div>

          {/* Right Column: Simple Difficulty Options */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-400">Difficulty</div>
            <div className="flex flex-col gap-2">
              {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((id) => {
                const cfg = DIFFICULTIES[id];
                const active = selectedDifficulty === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectDifficulty(id)}
                    className={`min-h-[48px] rounded-lg border px-4 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-red-500/15 border-red-400/60 text-zinc-50'
                        : 'bg-zinc-900/80 border-white/10 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <div className="font-display text-sm font-semibold">
                      {cfg.label}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {cfg.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#07080a]/82 p-3 sm:p-6">
        <div className="relative w-full max-w-xl max-h-full overflow-y-auto rounded-xl bg-[#090c11] border border-cyan-500/20 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-zinc-50">
                Paused
              </h2>
              <p className="mt-1 font-mono-tabular text-xs text-zinc-400">
                {hud.coresCollected}/{hud.totalCores} cores ·{' '}
                {hud.explorationPct}% mapped · {formatTime(hud.elapsedSeconds)}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onResumeGame}
                className="min-h-[44px] w-full rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-white transition-colors"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onStartGame}
                className="min-h-[44px] w-full rounded-lg bg-zinc-900 border border-white/10 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="min-h-[44px] w-full rounded-lg bg-transparent px-4 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Main Menu
              </button>
            </div>
          </div>

          <div className="space-y-3.5 border-t sm:border-t-0 sm:border-l border-white/10 pt-4 sm:pt-0 sm:pl-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-400">Sound</span>
              <button
                type="button"
                onClick={onToggleMute}
                className="min-h-[38px] rounded-lg bg-zinc-900 border border-white/10 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
              >
                {muted ? 'Off' : 'On'}
              </button>
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-400 mb-1.5">
                On-Screen Controls
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-900 p-1 border border-white/10">
                {(['auto', 'on', 'off'] as TouchControlsMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeTouchMode(mode)}
                    className={`min-h-[38px] rounded-md text-xs font-medium capitalize transition-colors ${
                      touchMode === mode
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-zinc-400 mb-1.5">
                Look Speed
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-900 p-1 border border-white/10">
                {(
                  [
                    { id: 'low', label: 'Slow' },
                    { id: 'medium', label: 'Normal' },
                    { id: 'high', label: 'Fast' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSensitivity(item.id)}
                    className={`min-h-[38px] rounded-md text-xs font-medium transition-colors ${
                      sensitivity === item.id
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isWin = hud.phase === 'escaped';

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#07080a]/84 p-4 sm:p-6">
      <div className="w-full max-w-md rounded-xl bg-[#090c11] border border-cyan-500/20 p-5 sm:p-7 space-y-5">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${
              isWin
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-400'
                : 'bg-red-500/15 border-red-400/30 text-red-400'
            }`}
          >
            {isWin ? (
              <Trophy className="h-5 w-5" />
            ) : (
              <ShieldAlert className="h-5 w-5" />
            )}
          </div>
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-50">
              {isWin ? 'You Escaped!' : 'Caught by the Robot'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-zinc-400">
              {isWin
                ? 'You unlocked the exit door and made it out alive.'
                : 'The robot caught up to you in the maze.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 border-y border-white/10 py-3.5">
          <div>
            <div className="text-[11px] text-zinc-400">Time</div>
            <div className="font-mono-tabular mt-1 text-sm sm:text-base font-semibold text-zinc-100">
              {formatTime(hud.elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-400">Cores</div>
            <div className="font-mono-tabular mt-1 text-sm sm:text-base font-semibold text-zinc-100">
              {hud.coresCollected}/{hud.totalCores}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-400">Mapped</div>
            <div className="font-mono-tabular mt-1 text-sm sm:text-base font-semibold text-cyan-300">
              {hud.explorationPct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-400">Spotted</div>
            <div className="font-mono-tabular mt-1 text-sm sm:text-base font-semibold text-zinc-100">
              {hud.timesSpotted}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onStartGame}
            className="flex flex-1 min-h-[48px] items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="min-h-[48px] rounded-lg bg-zinc-900 border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
