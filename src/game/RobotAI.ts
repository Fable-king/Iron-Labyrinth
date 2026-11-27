import * as THREE from 'three';
import { findPathAStar, hasLineOfSightWorld, type GridPoint } from './maze';
import type { RobotAlertState } from './types';

export interface RobotAIConfig {
  cellSize: number;
  detectionRadius: number;
  hearingRadius: number;
  patrolSpeed: number;
  chaseSpeed: number;
  investigateSpeed: number;
  catchRadius: number;
}

export interface RobotStepContext {
  dt: number;
  playerWorldPos: THREE.Vector3;
  playerFlashlightOn: boolean;
  playerSprinting: boolean;
  playerCrouching: boolean;
}

export interface RobotStepResult {
  alertState: RobotAlertState;
  stateChanged: boolean;
  distanceToPlayer: number;
  hasLineOfSight: boolean;
  caughtPlayer: boolean;
  moveSpeedRatio: number;
}

export class RobotAIController {
  public readonly position = new THREE.Vector3();
  public yaw = 0;
  public alertState: RobotAlertState = 'patrol';
  public detectionRadius: number;

  private readonly grid: number[][];
  private readonly config: RobotAIConfig;
  private readonly openCells: GridPoint[] = [];

  private path: GridPoint[] = [];
  private pathIndex = 0;
  private repathTimer = 0;
  private lostSightTimer = 0;
  private lastKnownPlayerCell: GridPoint | null = null;
  private patrolTarget: GridPoint | null = null;

  constructor(
    grid: number[][],
    spawnGrid: GridPoint,
    config: RobotAIConfig
  ) {
    this.grid = grid;
    this.config = config;
    this.detectionRadius = config.detectionRadius;

    for (let z = 1; z < grid.length - 1; z++) {
      for (let x = 1; x < grid.length - 1; x++) {
        if (grid[z][x] === 0) {
          this.openCells.push({ x, z });
        }
      }
    }

    this.reset(spawnGrid);
  }

  public reset(spawnGrid: GridPoint): void {
    this.position.set(
      spawnGrid.x * this.config.cellSize,
      0,
      spawnGrid.z * this.config.cellSize
    );
    this.yaw = 0;
    this.alertState = 'patrol';
    this.path = [];
    this.pathIndex = 0;
    this.repathTimer = 0;
    this.lostSightTimer = 0;
    this.lastKnownPlayerCell = null;
    this.patrolTarget = this.pickRandomPatrolCell();
    this.computePathTo(this.patrolTarget);
  }

  public worldToGrid(wx: number, wz: number): GridPoint {
    const n = this.grid.length;
    return {
      x: THREE.MathUtils.clamp(Math.round(wx / this.config.cellSize), 1, n - 2),
      z: THREE.MathUtils.clamp(Math.round(wz / this.config.cellSize), 1, n - 2),
    };
  }

  public alertToNoise(worldPos: THREE.Vector3): void {
    if (this.alertState === 'hunt') return;
    const cell = this.worldToGrid(worldPos.x, worldPos.z);
    this.lastKnownPlayerCell = cell;
    this.alertState = 'investigate';
    this.lostSightTimer = 5.5;
    this.computePathTo(cell);
  }

  private pickRandomPatrolCell(playerCell?: GridPoint): GridPoint {
    if (this.openCells.length === 0) return { x: 1, z: 1 };
    const current = this.worldToGrid(this.position.x, this.position.z);

    // On huge mazes, bias 65% of patrol waypoints toward the player's general region
    if (playerCell && Math.random() < 0.65) {
      let best: GridPoint | null = null;
      for (let attempt = 0; attempt < 16; attempt++) {
        const candidate =
          this.openCells[Math.floor(Math.random() * this.openCells.length)];
        const dPlayer = Math.hypot(
          candidate.x - playerCell.x,
          candidate.z - playerCell.z
        );
        const dSelf = Math.hypot(
          candidate.x - current.x,
          candidate.z - current.z
        );
        if (dPlayer >= 5 && dPlayer <= 16 && dSelf >= 4) {
          best = candidate;
          break;
        }
      }
      if (best) return best;
    }

    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate =
        this.openCells[Math.floor(Math.random() * this.openCells.length)];
      if (Math.hypot(candidate.x - current.x, candidate.z - current.z) >= 4) {
        return candidate;
      }
    }
    return this.openCells[Math.floor(Math.random() * this.openCells.length)];
  }

  private computePathTo(goal: GridPoint): void {
    const start = this.worldToGrid(this.position.x, this.position.z);
    const nextPath = findPathAStar(this.grid, start, goal);
    if (nextPath.length > 0) {
      this.path = nextPath;
      // Skip starting cell if already centered near it and there's a next step
      this.pathIndex = nextPath.length > 1 ? 1 : 0;
    }
  }

  public update(ctx: RobotStepContext): RobotStepResult {
    const {
      dt,
      playerWorldPos,
      playerFlashlightOn,
      playerSprinting,
      playerCrouching,
    } = ctx;

    const dx = playerWorldPos.x - this.position.x;
    const dz = playerWorldPos.z - this.position.z;
    const distanceToPlayer = Math.hypot(dx, dz);

    // Effective detection radius scales with player visibility & stealth
    let effectiveRadius = this.detectionRadius;
    if (playerFlashlightOn) effectiveRadius *= 1.25;
    if (playerCrouching && !playerFlashlightOn) effectiveRadius *= 0.65;

    const lineOfSight =
      distanceToPlayer <= effectiveRadius &&
      hasLineOfSightWorld(
        this.grid,
        this.config.cellSize,
        this.position.x,
        this.position.z,
        playerWorldPos.x,
        playerWorldPos.z
      );

    // Hearing detection radius for sprinting footsteps even around corners
    const heardSprint =
      playerSprinting && distanceToPlayer <= this.config.hearingRadius;

    // Proximity sixth-sense inside very close quarters (2.6m)
    const closeProximity = distanceToPlayer <= 2.6;

    const prevState = this.alertState;
    const playerCell = this.worldToGrid(playerWorldPos.x, playerWorldPos.z);

    if (lineOfSight || closeProximity) {
      // Switch from patrolling/investigating to chasing
      this.alertState = 'hunt';
      this.lastKnownPlayerCell = playerCell;
      this.lostSightTimer = 5.5;
    } else if (heardSprint) {
      if (this.alertState === 'patrol') {
        this.alertState = 'investigate';
      }
      this.lastKnownPlayerCell = playerCell;
      this.lostSightTimer = Math.max(this.lostSightTimer, 4.5);
    } else if (this.alertState === 'hunt') {
      this.lostSightTimer -= dt;
      if (this.lostSightTimer <= 0) {
        this.alertState = 'investigate';
        this.lostSightTimer = 4.0;
      }
    } else if (this.alertState === 'investigate') {
      this.lostSightTimer -= dt;
      if (this.lostSightTimer <= 0) {
        this.alertState = 'patrol';
        this.patrolTarget = this.pickRandomPatrolCell(playerCell);
        this.computePathTo(this.patrolTarget);
      }
    }

    // Recompute A* path periodically when chasing or investigating
    this.repathTimer -= dt;
    if (this.repathTimer <= 0) {
      if (this.alertState === 'hunt') {
        this.computePathTo(playerCell);
        this.repathTimer = 0.28;
      } else if (this.alertState === 'investigate' && this.lastKnownPlayerCell) {
        this.computePathTo(this.lastKnownPlayerCell);
        this.repathTimer = 0.5;
      } else {
        this.repathTimer = 0.7;
      }
    }

    // Choose speed based on current AI state
    const moveSpeed =
      this.alertState === 'hunt'
        ? this.config.chaseSpeed
        : this.alertState === 'investigate'
          ? this.config.investigateSpeed
          : this.config.patrolSpeed;

    // Follow A* waypoints (or steer straight to player when close with direct LoS)
    let targetX = this.position.x;
    let targetZ = this.position.z;
    let hasTarget = false;

    if (lineOfSight && distanceToPlayer < this.config.cellSize * 1.45) {
      targetX = playerWorldPos.x;
      targetZ = playerWorldPos.z;
      hasTarget = true;
    } else if (this.path.length > 0 && this.pathIndex < this.path.length) {
      const wp = this.path[this.pathIndex];
      targetX = wp.x * this.config.cellSize;
      targetZ = wp.z * this.config.cellSize;
      const distToWp = Math.hypot(
        targetX - this.position.x,
        targetZ - this.position.z
      );
      if (distToWp < 0.35) {
        this.pathIndex++;
        if (this.pathIndex < this.path.length) {
          const nextWp = this.path[this.pathIndex];
          targetX = nextWp.x * this.config.cellSize;
          targetZ = nextWp.z * this.config.cellSize;
        } else if (this.alertState === 'patrol') {
          this.patrolTarget = this.pickRandomPatrolCell(playerCell);
          this.computePathTo(this.patrolTarget);
        }
      }
      hasTarget = true;
    } else if (this.alertState === 'patrol') {
      this.patrolTarget = this.pickRandomPatrolCell(playerCell);
      this.computePathTo(this.patrolTarget);
    }

    let moveSpeedRatio = 0;
    if (hasTarget) {
      const dirX = targetX - this.position.x;
      const dirZ = targetZ - this.position.z;
      const dist = Math.hypot(dirX, dirZ);

      if (dist > 0.02) {
        const step = Math.min(dist, moveSpeed * dt);
        this.position.x += (dirX / dist) * step;
        this.position.z += (dirZ / dist) * step;

        const desiredYaw = Math.atan2(dirX, dirZ);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-9.5 * dt));

        moveSpeedRatio = moveSpeed / this.config.chaseSpeed;
      }
    }

    const caughtPlayer = distanceToPlayer <= this.config.catchRadius;

    return {
      alertState: this.alertState,
      stateChanged: prevState !== this.alertState,
      distanceToPlayer,
      hasLineOfSight: lineOfSight,
      caughtPlayer,
      moveSpeedRatio,
    };
  }
}
