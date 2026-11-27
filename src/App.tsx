import { RotateCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import {
  GameOverlays,
  type LookSensitivityPreset,
  type TouchControlsMode,
} from './components/GameOverlays';
import { MazeEngine } from './game/MazeEngine';
import type { DifficultyId, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  coresCollected: 0,
  totalCores: 5,
  exitUnlocked: false,
  stamina: 100,
  battery: 100,
  flashlightOn: true,
  crouching: false,
  sprinting: false,
  robotState: 'patrol',
  robotDistance: 25,
  dangerLevel: 0,
  elapsedSeconds: 0,
  timesSpotted: 0,
  pointerLocked: false,
  playerGridX: 1,
  playerGridZ: 1,
  playerYaw: 0,
  playerSpeed: 0,
  headingDeg: 0,
  noiseDb: 24,
  explorationPct: 0,
  robotGridX: 1,
  robotGridZ: 1,
  robotSpeed: 0,
  robotBearingDeg: 0,
  robotVisibleOnScanner: false,
  scanActive: false,
  scanCooldown: 0,
  exitGridX: 1,
  exitGridZ: 1,
  cores: [],
  statusHint: '',
};

const SENSITIVITY_SCALE: Record<LookSensitivityPreset, number> = {
  low: 0.65,
  medium: 1.0,
  high: 1.45,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MazeEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<DifficultyId>('normal');
  const [muted, setMuted] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [isPortrait, setIsPortrait] = useState(
    () => window.innerHeight > window.innerWidth
  );
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [touchMode, setTouchMode] = useState<TouchControlsMode>('auto');
  const [sensitivity, setSensitivity] =
    useState<LookSensitivityPreset>('medium');

  const mazeGridRef = useRef<number[][]>([]);
  const exploredRef = useRef<Uint8Array>(new Uint8Array(0));

  const handleToggleMap = useCallback(() => {
    setShowMap((prev) => !prev);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    setIsTouchDevice(coarse || 'ontouchstart' in window);

    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new MazeEngine(container, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onMazeReady: (grid, explored) => {
        mazeGridRef.current = grid;
        exploredRef.current = explored;
      },
      onContextLost: () => {
        setContextLost(true);
      },
      onToggleMap: handleToggleMap,
      onToggleMute: handleToggleMute,
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleToggleMap, handleToggleMute]);

  useEffect(() => {
    engineRef.current?.setTouchSensitivity(SENSITIVITY_SCALE[sensitivity]);
  }, [sensitivity]);

  const showTouchControls =
    touchMode === 'on' || (touchMode === 'auto' && isTouchDevice);

  const handleStartGame = useCallback(() => {
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      void orientation?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Orientation lock is optional and only supported in fullscreen mobile contexts
    }
    engineRef.current?.startNewGame(selectedDifficulty);
  }, [selectedDifficulty]);

  useEffect(() => {
    const onEnterStart = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' || e.repeat) return;
      if (document.activeElement?.tagName === 'BUTTON') return;
      if (
        hud.phase === 'title' ||
        hud.phase === 'caught' ||
        hud.phase === 'escaped'
      ) {
        e.preventDefault();
        handleStartGame();
      }
    };
    window.addEventListener('keydown', onEnterStart);
    return () => window.removeEventListener('keydown', onEnterStart);
  }, [hud.phase, handleStartGame]);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleFlashlight = useCallback(() => {
    engineRef.current?.toggleFlashlight();
  }, []);

  const handleToggleCrouch = useCallback(() => {
    engineRef.current?.toggleCrouch();
  }, []);

  const handleQuickTurn = useCallback(() => {
    engineRef.current?.triggerQuickTurn();
  }, []);

  const handleTriggerScan = useCallback(() => {
    engineRef.current?.triggerLidarScan();
  }, []);

  const handleVirtualInput = useCallback(
    (moveX: number, moveY: number, sprint: boolean) => {
      engineRef.current?.setVirtualInput(moveX, moveY, sprint);
    },
    []
  );

  return (
    <main className="relative flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-[#07080a]">
      {isPortrait && (
        <div className="mb-2.5 flex items-center gap-2 rounded-md bg-[#0c0e13] border border-white/10 px-3.5 py-1.5 text-xs text-zinc-300">
          <RotateCw className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>Rotate phone sideways for full-screen controls</span>
        </div>
      )}

      {/* Landscape-locked viewport stage: full-screen in landscape, 16:9 widescreen frame in portrait */}
      <div
        className={`relative overflow-hidden bg-[#050608] ${
          isPortrait
            ? 'w-full max-w-full aspect-video border-y border-white/10'
            : 'h-full w-full'
        }`}
      >
        {/* Dedicated isolated WebGL canvas container */}
        <div ref={mountRef} className="absolute inset-0 h-full w-full" />

        {contextLost ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07080a] p-6">
            <div className="max-w-sm rounded-xl bg-[#0c0e13] border border-white/10 p-6 text-center space-y-3">
              <h2 className="font-display text-xl font-bold text-zinc-100">
                Graphics Context Interrupted
              </h2>
              <p className="text-sm text-zinc-400">
                The 3D renderer lost its WebGL context. Reload the page to
                restore the maze.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-500 transition-colors"
              >
                Reload
              </button>
            </div>
          </div>
        ) : (
          <>
            {hud.phase === 'playing' && (
              <GameHUD
                hud={hud}
                grid={mazeGridRef.current}
                explored={exploredRef.current}
                muted={muted}
                showMap={showMap}
                showTouchControls={showTouchControls}
                onToggleMap={handleToggleMap}
                onToggleMute={handleToggleMute}
                onPause={handlePause}
                onToggleFlashlight={handleToggleFlashlight}
                onToggleCrouch={handleToggleCrouch}
                onQuickTurn={handleQuickTurn}
                onTriggerScan={handleTriggerScan}
                onVirtualInput={handleVirtualInput}
              />
            )}

            <GameOverlays
              hud={hud}
              selectedDifficulty={selectedDifficulty}
              muted={muted}
              isTouchDevice={isTouchDevice}
              touchMode={touchMode}
              sensitivity={sensitivity}
              onSelectDifficulty={setSelectedDifficulty}
              onToggleMute={handleToggleMute}
              onChangeTouchMode={setTouchMode}
              onChangeSensitivity={setSensitivity}
              onStartGame={handleStartGame}
              onResumeGame={handleResume}
              onReturnToTitle={handleReturnToTitle}
            />
          </>
        )}
      </div>
    </main>
  );
}
