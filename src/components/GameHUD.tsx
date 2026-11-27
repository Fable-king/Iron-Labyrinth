import {
  AlertTriangle,
  Eye,
  Flashlight,
  Footprints,
  Map as MapIcon,
  Pause,
  Radar,
  RotateCcw,
  ShieldAlert,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HudSnapshot } from '../game/types';
import { MinimapCanvas } from './MinimapCanvas';

interface GameHUDProps {
  hud: HudSnapshot;
  grid: number[][];
  explored: Uint8Array;
  muted: boolean;
  showMap: boolean;
  showTouchControls: boolean;
  onToggleMap: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onQuickTurn: () => void;
  onTriggerScan: () => void;
  onVirtualInput: (moveX: number, moveY: number, sprint: boolean) => void;
}

const COMPASS_TICKS: { deg: number; label: string }[] = Array.from(
  { length: 24 },
  (_, i) => {
    const deg = i * 15;
    const cardinals: Record<number, string> = {
      0: 'N',
      45: 'NE',
      90: 'E',
      135: 'SE',
      180: 'S',
      225: 'SW',
      270: 'W',
      315: 'NW',
    };
    return { deg, label: cardinals[deg] ?? '' };
  }
);

export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function cardinalFromDeg(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export function GameHUD({
  hud,
  grid,
  explored,
  muted,
  showMap,
  showTouchControls,
  onToggleMap,
  onToggleMute,
  onPause,
  onToggleFlashlight,
  onToggleCrouch,
  onQuickTurn,
  onTriggerScan,
  onVirtualInput,
}: GameHUDProps) {
  const [touchSprint, setTouchSprint] = useState(false);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [pressedKeys, setPressedKeys] = useState<Record<string, boolean>>({});
  const padRef = useRef<HTMLDivElement | null>(null);
  const activeTouchId = useRef<number | null>(null);
  const stickVecRef = useRef({ x: 0, y: 0 });

  // Track live key presses so the desktop keyboard matrix illuminates in real time
  useEffect(() => {
    if (showTouchControls) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      setPressedKeys((prev) =>
        prev[e.code] ? prev : { ...prev, [e.code]: true }
      );
    };
    const onUp = (e: KeyboardEvent) => {
      setPressedKeys((prev) =>
        !prev[e.code] ? prev : { ...prev, [e.code]: false }
      );
    };
    const onBlur = () => setPressedKeys({});

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [showTouchControls]);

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
        : 'text-zinc-300';

  const isPressed = (...codes: string[]) =>
    codes.some((c) => Boolean(pressedKeys[c]));

  const keycapClass = (active: boolean, tone: 'cyan' | 'amber' | 'red' = 'cyan') => {
    if (!active) {
      return 'bg-[#0b0e14]/92 border-white/12 text-zinc-400';
    }
    if (tone === 'amber') {
      return 'bg-amber-500/25 border-amber-400/70 text-amber-100';
    }
    if (tone === 'red') {
      return 'bg-red-500/25 border-red-400/70 text-red-100';
    }
    return 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100';
  };

  const headingStr = String(Math.round(hud.headingDeg) % 360).padStart(3, '0');
  const robotDeltaDeg =
    ((hud.robotBearingDeg - hud.headingDeg + 540) % 360) - 180;
  const scanReady = hud.scanCooldown <= 0.05;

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

      {/* Top Strip: Telemetry (Left) + Compass Tape (Center) + Utility & CAD Map (Right) */}
      <div className="relative flex items-start justify-between gap-2">
        {/* Top-Left Live Telemetry Block */}
        <div className="pointer-events-auto relative rounded-lg bg-[#090c11]/90 border border-cyan-500/20 px-3 py-2 min-w-[180px] sm:min-w-[228px]">
          <span className="pointer-events-none absolute top-0 left-0 h-2 w-2 border-t border-l border-cyan-400/70 rounded-tl-lg" />
          <span className="pointer-events-none absolute bottom-0 right-0 h-2 w-2 border-b border-r border-cyan-400/70 rounded-br-lg" />

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] sm:text-xs font-medium text-zinc-400">
              {hud.exitUnlocked ? 'Evacuation' : 'Power Cores'}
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

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
            <div className="flex items-center gap-1.5">
              {hud.robotState === 'hunt' ? (
                <ShieldAlert className="h-3.5 w-3.5 text-red-400 shrink-0" />
              ) : hud.robotState === 'investigate' ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-cyan-400/80 shrink-0" />
              )}
              <span className={`font-medium ${threatColor}`}>{threatLabel}</span>
            </div>
            <div className="font-mono-tabular text-zinc-300">
              {hud.robotDistance.toFixed(1)}m
              <span className="text-zinc-500"> · </span>
              {hud.robotSpeed.toFixed(1)}m/s
            </div>
          </div>

          <div className="mt-1.5 pt-1.5 border-t border-white/10 grid grid-cols-3 gap-2 font-mono-tabular text-[10px] sm:text-[11px]">
            <div>
              <span className="text-zinc-500">SPD </span>
              <span className="text-zinc-200">{hud.playerSpeed.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-zinc-500">AUD </span>
              <span
                className={
                  hud.noiseDb >= 70
                    ? 'text-red-400'
                    : hud.noiseDb >= 50
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                }
              >
                {hud.noiseDb}dB
              </span>
            </div>
            <div className="text-right">
              <span className="text-zinc-500">MAP </span>
              <span className="text-zinc-200">{hud.explorationPct}%</span>
            </div>
          </div>
        </div>

        {/* Top-Center Live Compass Bearing Strip */}
        <div className="pointer-events-none hidden md:flex flex-col items-center">
          <div className="relative h-7 w-56 lg:w-64 overflow-hidden rounded-md bg-[#090c11]/88 border border-cyan-500/20">
            <div className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 bg-cyan-400 z-10" />
            {COMPASS_TICKS.map((tick) => {
              const delta = ((tick.deg - hud.headingDeg + 540) % 360) - 180;
              if (Math.abs(delta) > 78) return null;
              const leftPct = 50 + (delta / 75) * 50;
              return (
                <div
                  key={tick.deg}
                  className="absolute top-0 flex flex-col items-center -translate-x-1/2"
                  style={{ left: `${leftPct}%` }}
                >
                  <div
                    className={`w-px ${
                      tick.label ? 'h-2 bg-zinc-400' : 'h-1.5 bg-zinc-600'
                    }`}
                  />
                  {tick.label && (
                    <span className="mt-0.5 font-mono-tabular text-[10px] font-semibold text-zinc-200">
                      {tick.label}
                    </span>
                  )}
                </div>
              );
            })}

            {hud.robotVisibleOnScanner && Math.abs(robotDeltaDeg) <= 75 && (
              <div
                className="absolute bottom-0.5 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-red-500"
                style={{ left: `${50 + (robotDeltaDeg / 75) * 50}%` }}
              />
            )}
          </div>
          <div className="mt-0.5 font-mono-tabular text-[10px] font-semibold text-cyan-300 tracking-wider">
            {headingStr}° {cardinalFromDeg(hud.headingDeg)}
          </div>
        </div>

        {/* Right Top: Timer, Minimap Toggle, Mute, Pause + CAD Maze Scanner */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex h-11 items-center rounded-lg bg-[#090c11]/90 border border-cyan-500/20 px-3 font-mono-tabular text-xs sm:text-sm font-semibold text-zinc-100">
              {formatTime(hud.elapsedSeconds)}
            </div>

            <button
              type="button"
              onClick={onToggleMap}
              aria-label={showMap ? 'Hide map (M)' : 'Show map (M)'}
              className={`flex h-11 w-11 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                showMap
                  ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200'
                  : 'bg-[#090c11]/90 border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              <MapIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio (V)' : 'Mute audio (V)'}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#090c11]/90 border border-white/10 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400"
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
              aria-label="Pause game (P)"
              className="flex h-11 items-center gap-1.5 rounded-lg bg-[#090c11]/90 border border-white/10 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <Pause className="h-4 w-4" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>

          {showMap && (
            <div className="relative rounded-lg bg-[#090c11]/92 border border-cyan-500/25 p-1.5">
              <MinimapCanvas
                grid={grid}
                explored={explored}
                hud={hud}
                compact={showTouchControls}
              />
              <div className="mt-1 flex items-center justify-between px-0.5 font-mono-tabular text-[10px]">
                <span className="text-zinc-400">
                  POS {Math.round(hud.playerGridX)},{Math.round(hud.playerGridZ)}
                </span>
                {hud.scanActive ? (
                  <span className="text-red-400 font-semibold">
                    LOCK {Math.round(hud.robotBearingDeg)}°
                  </span>
                ) : (
                  <span className="text-cyan-300/80">
                    {grid.length}×{grid.length}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Minimal Precision Center Reticle */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative flex h-6 w-6 items-center justify-center">
          <span className="absolute top-0 left-0 h-1.5 w-1.5 border-t border-l border-cyan-300/45" />
          <span className="absolute top-0 right-0 h-1.5 w-1.5 border-t border-r border-cyan-300/45" />
          <span className="absolute bottom-0 left-0 h-1.5 w-1.5 border-b border-l border-cyan-300/45" />
          <span className="absolute bottom-0 right-0 h-1.5 w-1.5 border-b border-r border-cyan-300/45" />
          <div className="h-1 w-1 rounded-full bg-white/75" />
        </div>
      </div>

      {/* Transient objective / alert hint */}
      {hud.statusHint && (
        <div className="pointer-events-none absolute left-1/2 top-20 -translate-x-1/2 rounded-md bg-[#090c11]/92 border border-cyan-500/25 px-3.5 py-1.5 text-xs font-medium text-zinc-100 text-center max-w-xs sm:max-w-md">
          {hud.statusHint}
        </div>
      )}

      {/* Bottom Controls: Dual-Thumb Touch Layout OR Technical Desktop Telemetry + Live Keyboard Matrix */}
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
              className="relative h-28 w-28 rounded-full bg-[#090c11]/82 border border-cyan-500/25 touch-none"
              aria-label="Movement thumbstick"
            >
              <div className="pointer-events-none absolute left-1/2 top-2 h-1.5 w-0.5 -translate-x-1/2 bg-cyan-300/35" />
              <div className="pointer-events-none absolute left-1/2 bottom-2 h-1.5 w-0.5 -translate-x-1/2 bg-cyan-300/35" />
              <div className="pointer-events-none absolute top-1/2 left-2 h-0.5 w-1.5 -translate-y-1/2 bg-cyan-300/35" />
              <div className="pointer-events-none absolute top-1/2 right-2 h-0.5 w-1.5 -translate-y-1/2 bg-cyan-300/35" />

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
                    : 'bg-[#090c11]/90 border-white/15 text-zinc-200'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>{touchSprint ? 'Sprint On' : 'Sprint'}</span>
              </button>

              <div className="rounded-md bg-[#090c11]/90 border border-white/10 px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
                  <span>Stamina</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {Math.round(hud.stamina)}%
                  </span>
                </div>
                <div className="h-1 w-full rounded-sm bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-300 transition-all duration-100"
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
              onClick={onTriggerScan}
              disabled={!scanReady}
              aria-label="LIDAR scan pulse"
              className={`flex h-12 min-w-[54px] flex-col items-center justify-center rounded-xl border px-2 active:scale-95 transition-all ${
                hud.scanActive
                  ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100'
                  : scanReady
                    ? 'bg-[#090c11]/90 border-cyan-500/35 text-cyan-200'
                    : 'bg-[#090c11]/75 border-white/10 text-zinc-500'
              }`}
            >
              <Radar className="h-4 w-4" />
              <span className="mt-0.5 font-mono-tabular text-[10px] font-medium">
                {scanReady ? 'Scan' : `${Math.ceil(hud.scanCooldown)}s`}
              </span>
            </button>

            <button
              type="button"
              onClick={onQuickTurn}
              aria-label="Turn 180 degrees"
              className="flex h-12 min-w-[52px] flex-col items-center justify-center rounded-xl bg-[#090c11]/90 border border-white/15 px-2 text-zinc-200 active:scale-95 transition-transform"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="mt-0.5 text-[10px] font-medium">180°</span>
            </button>

            <button
              type="button"
              onClick={onToggleCrouch}
              aria-label="Toggle crouch"
              className={`flex h-12 min-w-[54px] flex-col items-center justify-center rounded-xl border px-2 active:scale-95 transition-all ${
                hud.crouching
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                  : 'bg-[#090c11]/90 border-white/15 text-zinc-200'
              }`}
            >
              <Footprints className="h-4 w-4" />
              <span className="mt-0.5 text-[10px] font-medium">Crouch</span>
            </button>

            <button
              type="button"
              onClick={onToggleFlashlight}
              aria-label="Toggle flashlight"
              className={`flex h-14 min-w-[62px] flex-col items-center justify-center rounded-xl border px-2.5 active:scale-95 transition-all ${
                hud.flashlightOn
                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                  : 'bg-[#090c11]/90 border-white/15 text-zinc-300'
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
          {/* Desktop Bottom-Left Vitals & LIDAR System Bars */}
          <div className="pointer-events-auto relative rounded-lg bg-[#090c11]/90 border border-cyan-500/20 p-3 w-56 space-y-2">
            <span className="pointer-events-none absolute top-0 left-0 h-2 w-2 border-t border-l border-cyan-400/70 rounded-tl-lg" />
            <span className="pointer-events-none absolute bottom-0 right-0 h-2 w-2 border-b border-r border-cyan-400/70 rounded-br-lg" />

            <div>
              <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                <span>Stamina</span>
                <span className="font-mono-tabular text-zinc-200">
                  {Math.round(hud.stamina)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-sm bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.sprinting ? 'bg-red-400' : 'bg-cyan-300'
                  }`}
                  style={{ width: `${hud.stamina}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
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

            <div>
              <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                <span>LIDAR Pulse</span>
                <span className="font-mono-tabular text-cyan-300">
                  {hud.scanActive
                    ? 'Active'
                    : scanReady
                      ? 'Ready'
                      : `${hud.scanCooldown.toFixed(1)}s`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-sm bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.scanActive ? 'bg-emerald-400' : 'bg-cyan-400'
                  }`}
                  style={{
                    width: `${
                      scanReady ? 100 : ((8 - hud.scanCooldown) / 8) * 100
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Desktop Live Keyboard Controls Matrix */}
          <div className="pointer-events-auto hidden sm:flex items-end gap-2 rounded-lg bg-[#090c11]/90 border border-cyan-500/20 px-3 py-2">
            {/* QWE / ASD Movement + Look Pad */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1">
                <kbd
                  className={`flex h-6 w-6 items-center justify-center rounded border font-mono-tabular text-[10px] font-semibold transition-colors ${keycapClass(
                    isPressed('KeyQ', 'ArrowLeft')
                  )}`}
                  title="Turn Left (Q / Left Arrow)"
                >
                  Q
                </kbd>
                <kbd
                  className={`flex h-6 w-6 items-center justify-center rounded border font-mono-tabular text-[10px] font-semibold transition-colors ${keycapClass(
                    isPressed('KeyW', 'ArrowUp')
                  )}`}
                  title="Move Forward (W / Up Arrow)"
                >
                  W
                </kbd>
                <kbd
                  className={`flex h-6 w-6 items-center justify-center rounded border font-mono-tabular text-[10px] font-semibold transition-colors ${keycapClass(
                    isPressed('KeyE', 'ArrowRight')
                  )}`}
                  title="Turn Right (E / Right Arrow)"
                >
                  E
                </kbd>
              </div>
              <div className="flex items-center gap-1">
                <kbd
                  className={`flex h-6 w-6 items-center justify-center rounded border font-mono-tabular text-[10px] font-semibold transition-colors ${keycapClass(
                    isPressed('KeyA')
                  )}`}
                  title="Strafe Left (A)"
                >
                  A
                </kbd>
                <kbd
                  className={`flex h-6 w-6 items-center justify-center rounded border font-mono-tabular text-[10px] font-semibold transition-colors ${keycapClass(
                    isPressed('KeyS', 'ArrowDown')
                  )}`}
                  title="Move Back (S / Down Arrow)"
                >
                  S
                </kbd>
                <kbd
                  className={`flex h-6 w-6 items-center justify-center rounded border font-mono-tabular text-[10px] font-semibold transition-colors ${keycapClass(
                    isPressed('KeyD')
                  )}`}
                  title="Strafe Right (D)"
                >
                  D
                </kbd>
              </div>
            </div>

            <div className="h-12 w-px bg-white/10" />

            {/* Tactical Hotkey Matrix */}
            <div className="grid grid-cols-3 gap-1">
              <div
                className={`flex h-6 items-center gap-1 rounded border px-1.5 font-mono-tabular text-[10px] transition-colors ${keycapClass(
                  isPressed('ShiftLeft', 'ShiftRight') || hud.sprinting,
                  'red'
                )}`}
              >
                <span className="font-semibold">Shift</span>
                <span className="text-zinc-500">Run</span>
              </div>

              <button
                type="button"
                onClick={onToggleFlashlight}
                className={`flex h-6 items-center gap-1 rounded border px-1.5 font-mono-tabular text-[10px] transition-colors whitespace-nowrap ${keycapClass(
                  isPressed('KeyF') || hud.flashlightOn,
                  'amber'
                )}`}
              >
                <span className="font-semibold">F</span>
                <span className="opacity-75">Light</span>
              </button>

              <button
                type="button"
                onClick={onToggleCrouch}
                className={`flex h-6 items-center gap-1 rounded border px-1.5 font-mono-tabular text-[10px] transition-colors whitespace-nowrap ${keycapClass(
                  isPressed('KeyC', 'ControlLeft', 'ControlRight') ||
                    hud.crouching
                )}`}
              >
                <span className="font-semibold">C</span>
                <span className="opacity-75">Crouch</span>
              </button>

              <button
                type="button"
                onClick={onTriggerScan}
                disabled={!scanReady}
                className={`flex h-6 items-center gap-1 rounded border px-1.5 font-mono-tabular text-[10px] transition-colors whitespace-nowrap ${keycapClass(
                  isPressed('Space') || hud.scanActive
                )}`}
              >
                <span className="font-semibold">Space</span>
                <span className="opacity-80">
                  {scanReady ? 'Scan' : `${Math.ceil(hud.scanCooldown)}s`}
                </span>
              </button>

              <button
                type="button"
                onClick={onQuickTurn}
                className={`flex h-6 items-center gap-1 rounded border px-1.5 font-mono-tabular text-[10px] transition-colors whitespace-nowrap ${keycapClass(
                  isPressed('KeyX')
                )}`}
              >
                <span className="font-semibold">X</span>
                <span className="opacity-75">180°</span>
              </button>

              <button
                type="button"
                onClick={onToggleMap}
                className={`flex h-6 items-center gap-1 rounded border px-1.5 font-mono-tabular text-[10px] transition-colors whitespace-nowrap ${keycapClass(
                  isPressed('KeyM') || showMap
                )}`}
              >
                <span className="font-semibold">M</span>
                <span className="opacity-75">Map</span>
              </button>
            </div>
          </div>

          {/* Pointer Lock Hint on Wide Screens */}
          {!hud.pointerLocked && (
            <div className="hidden xl:block rounded-md bg-[#090c11]/88 border border-white/10 px-2.5 py-1.5 font-mono-tabular text-[10px] text-zinc-300">
              Click viewport for mouse lock · V Mute · P Pause
            </div>
          )}
        </div>
      )}
    </div>
  );
}
