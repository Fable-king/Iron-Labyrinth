export type GamePhase = 'title' | 'playing' | 'paused' | 'caught' | 'escaped';

export type DifficultyId = 'easy' | 'normal' | 'hard';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  mazeSize: number;
  coreCount: number;
  robotPatrolSpeed: number;
  robotChaseSpeed: number;
  sightRange: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    subtitle: '25×25 giant maze · 5 cores · Slow robot',
    mazeSize: 25,
    coreCount: 5,
    robotPatrolSpeed: 2.5,
    robotChaseSpeed: 4.0,
    sightRange: 15,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    subtitle: '33×33 massive maze · 7 cores · Standard speed',
    mazeSize: 33,
    coreCount: 7,
    robotPatrolSpeed: 3.0,
    robotChaseSpeed: 4.65,
    sightRange: 17,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    subtitle: '41×41 colossal maze · 9 cores · Fast robot',
    mazeSize: 41,
    coreCount: 9,
    robotPatrolSpeed: 3.45,
    robotChaseSpeed: 5.2,
    sightRange: 20,
  },
};

export type RobotAlertState = 'patrol' | 'investigate' | 'hunt';

export interface CoreMarker {
  id: number;
  gridX: number;
  gridZ: number;
  collected: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  coresCollected: number;
  totalCores: number;
  exitUnlocked: boolean;
  stamina: number; // 0..100
  battery: number; // 0..100
  flashlightOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  robotState: RobotAlertState;
  robotDistance: number;
  dangerLevel: number; // 0..1
  elapsedSeconds: number;
  timesSpotted: number;
  pointerLocked: boolean;
  playerGridX: number;
  playerGridZ: number;
  playerYaw: number;
  playerSpeed: number; // m/s
  headingDeg: number; // 0..359
  noiseDb: number; // acoustic signature in dB
  explorationPct: number; // 0..100
  robotGridX: number;
  robotGridZ: number;
  robotSpeed: number; // m/s
  robotBearingDeg: number; // 0..359
  robotVisibleOnScanner: boolean;
  scanActive: boolean;
  scanCooldown: number; // seconds remaining
  exitGridX: number;
  exitGridZ: number;
  cores: CoreMarker[];
  statusHint: string;
}
