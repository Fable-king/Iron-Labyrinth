import {
  AlertTriangle,
  Eye,
  Flashlight,
  Footprints,
  Map as MapIcon,
  Pause,
  RotateCcw,
  ShieldAlert,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { HudSnapshot } from '../game/types';
import { MinimapCanvas } from './MinimapCanvas';

interface GameHUDProps {
  hud: HudSnapshot;
  grid: number[][];
  explored: Uint8Array;
  muted: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onQuickTurn: () => void;
  onVirtualInput: (moveX: number, moveY: number, sprint: boolean) => void;
}

export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function GameHUD({
  hud,
  grid,
  explored,
  muted,
  showTouchControls,
  onToggleMute,
  onPause,
  onToggleFlashlight,
  onToggleCrouch,
  onQuickTurn,
  onVirtualInput,
}: GameHUDProps) {
  const [showScanner, setShowScanner] = useState(true);
  const [touchSprint, setTouchSprint] = useState(false);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const padRef = useRef<HTMLDivElement | null>(null);
  const activeTouchId = useRef<number | null>(null);
  const stickVecRef = useRef({ x: 0, y: 0 });

  const updateStickFromPoint = (
    clientX: number,
    clientY: number,
    sprintState = touchSprint
  ) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    const nx = dx / maxR;
    const ny = -dy / maxR;
    stickVecRef.current = { x: nx, y: ny };
    setKnobOffset({ x: dx, y: dy });
    onVirtualInput(nx, ny, sprintState);
  };

  const resetStick = () => {
    activeTouchId.current = null;
    stickVecRef.current = { x: 0, y: 0 };
    setKnobOffset({ x: 0, y: 0 });
    onVirtualInput(0, 0, touchSprint);
  };

  const threatLabel =
    hud.robotState === 'hunt'
      ? 'Hunting'
      : hud.robotState === 'investigate'
        ? 'Searching'
        : 'Patrol';

  const threatColor =
    hud.robotState === 'hunt'
      ? 'text-red-400'
      : hud.robotState === 'investigate'
        ? 'text-amber-400'
        : 'text-zinc-400';

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between safe-area-hud">
      {/* Subtle crimson edge danger vignette when the evil robot closes in */}
      {hud.dangerLevel > 0.1 && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-150"
          style={{
            opacity: Math.min(0.85, hud.dangerLevel * 0.9),
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(153, 27, 27, 0.55) 100%)',
          }}
        />
      )}

      {/* Top Strip: Objective/Threat (Left) + Timer/Utility/Scanner (Right) */}
      <div className="relative flex items-start justify-between gap-2">
        <div className="pointer-events-auto rounded-lg bg-[#0b0d12]/88 border border-white/10 px-3 py-2 min-w-[168px] sm:min-w-[205px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] sm:text-xs font-medium text-zinc-400">
              {hud.exitUnlocked ? 'Evacuation' : 'Cores'}
            </span>
            <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-zinc-100">
              {hud.exitUnlocked
                ? 'Exit Open'
                : `${hud.coresCollected} / ${hud.totalCores}`}
            </span>
          </div>

          <div className="mt-1 h-1.5 w-full rounded-sm bg-zinc-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                hud.exitUnlocked ? 'bg-emerald-400' : 'bg-cyan-400'
              }`}
              style={{
                width: `${
                  hud.totalCores > 0
                    ? (hud.coresCollected / hud.totalCores) * 100
                    : 0
                }%`,
              }}
            />
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] sm:text-xs">
            {hud.robotState === 'hunt' ? (
              <ShieldAlert className="h-3.5 w-3.5 text-red-400 shrink-0" />
            ) : hud.robotState === 'investigate' ? (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            ) : (
              <Eye className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            )}
            <span className={`font-medium ${threatColor}`}>{threatLabel}</span>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span className="font-mono-tabular text-zinc-400">
              {Math.round(hud.robotDistance)} m
            </span>
          </div>
        </div>

        {/* Right Top: Timer, Minimap Toggle, Mute, Pause + Compact Scanner underneath */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex h-11 items-center rounded-lg bg-[#0b0d12]/88 border border-white/10 px-3 font-mono-tabular text-xs sm:text-sm font-semibold text-zinc-100">
              {formatTime(hud.elapsedSeconds)}
            </div>

            <button
              type="button"
              onClick={() => setShowScanner((v) => !v)}
              aria-label={showScanner ? 'Hide map' : 'Show map'}
              className={`flex h-11 w-11 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                showScanner
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                  : 'bg-[#0b0d12]/88 border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <MapIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#0b0d12]/88 border border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="flex h-11 items-center gap-1.5 rounded-lg bg-[#0b0d12]/88 border border-white/10 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <Pause className="h-4 w-4" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>

          {showScanner && (
            <div className="rounded-lg bg-[#0b0d12]/90 border border-white/10 p-1.5">
              <MinimapCanvas
                grid={grid}
                explored={explored}
                hud={hud}
                compact={showTouchControls}
              />
            </div>
          )}
        </div>
      </div>

      {/* Subtle center crosshair dot */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="h-1.5 w-1.5 rounded-full bg-white/55" />
      </div>

      {/* Transient objective / alert hint */}
      {hud.statusHint && (
        <div className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded-md bg-[#0b0d12]/90 border border-white/10 px-3.5 py-1.5 text-xs font-medium text-zinc-100 text-center max-w-xs sm:max-w-md">
          {hud.statusHint}
        </div>
      )}

      {/* Bottom Controls: Dual-Thumb Touch Layout OR Clean Desktop Vitals */}
      {showTouchControls ? (
        <div className="relative flex items-end justify-between gap-3">
          {/* Left Thumb Zone: Movement Stick + Sprint & Stamina */}
          <div className="pointer-events-auto flex items-end gap-2.5">
            <div
              ref={padRef}
              onTouchStart={(e) => {
                e.stopPropagation();
                if (activeTouchId.current !== null) return;
                const t = e.changedTouches[0];
                if (!t) return;
                activeTouchId.current = t.identifier;
                updateStickFromPoint(t.clientX, t.clientY);
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                for (let i = 0; i < e.changedTouches.length; i++) {
                  const t = e.changedTouches[i];
                  if (t.identifier === activeTouchId.current) {
                    updateStickFromPoint(t.clientX, t.clientY);
                    break;
                  }
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                for (let i = 0; i < e.changedTouches.length; i++) {
                  if (e.changedTouches[i].identifier === activeTouchId.current) {
                    resetStick();
                    break;
                  }
                }
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                resetStick();
              }}
              className="relative h-28 w-28 rounded-full bg-[#0b0d12]/78 border border-white/20 touch-none"
              aria-label="Movement thumbstick"
            >
              {/* Subtle directional guide ticks */}
              <div className="pointer-events-none absolute left-1/2 top-2 h-1.5 w-0.5 -translate-x-1/2 bg-white/25" />
              <div className="pointer-events-none absolute left-1/2 bottom-2 h-1.5 w-0.5 -translate-x-1/2 bg-white/25" />
              <div className="pointer-events-none absolute top-1/2 left-2 h-0.5 w-1.5 -translate-y-1/2 bg-white/25" />
              <div className="pointer-events-none absolute top-1/2 right-2 h-0.5 w-1.5 -translate-y-1/2 bg-white/25" />

              <div
                className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100/85 border border-white/50 shadow-md"
                style={{
                  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => {
                  const next = !touchSprint;
                  setTouchSprint(next);
                  onVirtualInput(
                    stickVecRef.current.x,
                    stickVecRef.current.y,
                    next
                  );
                }}
                className={`flex h-11 min-w-[78px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold border transition-colors ${
                  touchSprint
                    ? 'bg-red-500/25 border-red-400/60 text-red-100'
                    : 'bg-[#0b0d12]/88 border-white/15 text-zinc-200'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>{touchSprint ? 'Sprint On' : 'Sprint'}</span>
              </button>

              <div className="rounded-md bg-[#0b0d12]/88 border border-white/10 px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
                  <span>Stamina</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {Math.round(hud.stamina)}%
                  </span>
                </div>
                <div className="h-1 w-full rounded-sm bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-zinc-200 transition-all duration-100"
                    style={{ width: `${hud.stamina}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Thumb Zone: 48x48+ Ergonomic Action Cluster */}
          <div
            className="pointer-events-auto flex items-end gap-2 pb-1"
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onQuickTurn}
              aria-label="Turn 180 degrees"
              className="flex h-12 min-w-[52px] flex-col items-center justify-center rounded-xl bg-[#0b0d12]/88 border border-white/15 px-2.5 text-zinc-200 active:scale-95 transition-transform"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="mt-0.5 text-[10px] font-medium">180°</span>
            </button>

            <button
              type="button"
              onClick={onToggleCrouch}
              aria-label="Toggle crouch"
              className={`flex h-12 min-w-[56px] flex-col items-center justify-center rounded-xl border px-2.5 active:scale-95 transition-all ${
                hud.crouching
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                  : 'bg-[#0b0d12]/88 border-white/15 text-zinc-200'
              }`}
            >
              <Footprints className="h-4 w-4" />
              <span className="mt-0.5 text-[10px] font-medium">Crouch</span>
            </button>

            <button
              type="button"
              onClick={onToggleFlashlight}
              aria-label="Toggle flashlight"
              className={`flex h-14 min-w-[64px] flex-col items-center justify-center rounded-xl border px-3 active:scale-95 transition-all ${
                hud.flashlightOn
                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                  : 'bg-[#0b0d12]/88 border-white/15 text-zinc-300'
              }`}
            >
              <Flashlight className="h-4 w-4" />
              <span className="mt-0.5 text-[10px] font-medium">
                {Math.round(hud.battery)}%
              </span>
              <div className="mt-1 h-1 w-9 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full ${
                    hud.battery < 20 ? 'bg-red-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${hud.battery}%` }}
                />
              </div>
            </button>
          </div>
        </div>
      ) : (
        <div className="relative flex items-end justify-between gap-3">
          <div className="pointer-events-auto rounded-lg bg-[#0b0d12]/88 border border-white/10 p-3 w-56 space-y-2">
            <div>
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
                <span>Stamina</span>
                <span className="font-mono-tabular text-zinc-200">
                  {Math.round(hud.stamina)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-sm bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-zinc-200 transition-all duration-100"
                  style={{ width: `${hud.stamina}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
                <span>Flashlight</span>
                <span className="font-mono-tabular text-zinc-200">
                  {Math.round(hud.battery)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-sm bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.battery < 20 ? 'bg-red-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${hud.battery}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onToggleFlashlight}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 px-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  hud.flashlightOn
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-zinc-900 border-white/10 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Flashlight className="h-3.5 w-3.5" />
                <span>Light (F)</span>
              </button>

              <button
                type="button"
                onClick={onToggleCrouch}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 px-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  hud.crouching
                    ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                    : 'bg-zinc-900 border-white/10 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Footprints className="h-3.5 w-3.5" />
                <span>Crouch (C)</span>
              </button>
            </div>
          </div>

          {!hud.pointerLocked && (
            <div className="hidden lg:block rounded-md bg-[#0b0d12]/85 border border-white/10 px-3 py-1.5 text-xs text-zinc-300">
              Click maze to lock mouse · Drag or Q / E to turn · WASD to move · Shift to sprint
            </div>
          )}
        </div>
      )}
    </div>
  );
}
