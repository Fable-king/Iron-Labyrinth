export interface GridPoint {
  x: number;
  z: number;
}

export interface GeneratedMaze {
  size: number;
  grid: number[][]; // 1 = wall, 0 = floor
  playerStart: GridPoint;
  robotStart: GridPoint;
  exitGate: GridPoint;
  exitApproach: GridPoint;
  coreSpots: GridPoint[];
  lightSpots: GridPoint[];
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateMaze(size: number, coreCount: number): GeneratedMaze {
  // Ensure odd dimensions
  const n = size % 2 === 0 ? size + 1 : size;
  const grid: number[][] = Array.from({ length: n }, () => Array(n).fill(1));

  // Twist-biased Growing Tree / Backtracker:
  // Mixes 78% newest cell (deep winding corridors) + 22% random active cell (confusing multi-way splits),
  // AND biases heavily toward turning 90° rather than going straight so sightlines stay short & disorienting.
  interface StackNode {
    x: number;
    z: number;
    lastDx: number;
    lastDz: number;
  }

  const active: StackNode[] = [{ x: 1, z: 1, lastDx: 0, lastDz: 0 }];
  grid[1][1] = 0;

  const dirs = [
    { dx: 2, dz: 0 },
    { dx: -2, dz: 0 },
    { dx: 0, dz: 2 },
    { dx: 0, dz: -2 },
  ];

  while (active.length > 0) {
    // Mostly DFS from newest, occasionally branch from an earlier corridor to create confusing forks
    const pickIdx =
      Math.random() < 0.82
        ? active.length - 1
        : Math.floor(Math.random() * active.length);
    const current = active[pickIdx];

    const valid = dirs.filter((d) => {
      const nx = current.x + d.dx;
      const nz = current.z + d.dz;
      return nx > 0 && nx < n - 1 && nz > 0 && nz < n - 1 && grid[nz][nx] === 1;
    });

    if (valid.length === 0) {
      active.splice(pickIdx, 1);
    } else {
      // Bias toward turning perpendicular (75% chance) to eliminate long predictable straightaways
      shuffle(valid);
      let chosen = valid[0];
      if (current.lastDx !== 0 || current.lastDz !== 0) {
        const turns = valid.filter(
          (d) => d.dx !== current.lastDx || d.dz !== current.lastDz
        );
        if (turns.length > 0 && Math.random() < 0.78) {
          chosen = turns[0];
        }
      }

      const mx = current.x + chosen.dx / 2;
      const mz = current.z + chosen.dz / 2;
      const nx = current.x + chosen.dx;
      const nz = current.z + chosen.dz;
      grid[mz][mx] = 0;
      grid[nz][nx] = 0;
      active.push({ x: nx, z: nz, lastDx: chosen.dx, lastDz: chosen.dz });
    }
  }

  // Carve deceptive 3x3 ring-loops around single central pillars in scattered quadrants
  // Creates disorienting 4-way symmetrical intersections where every turn looks identical
  const hubCount = Math.max(2, Math.floor(n / 9));
  for (let h = 0; h < hubCount; h++) {
    const hx = 3 + 2 * Math.floor(Math.random() * Math.max(1, (n - 6) / 2));
    const hz = 3 + 2 * Math.floor(Math.random() * Math.max(1, (n - 6) / 2));
    if (hx >= 3 && hx <= n - 4 && hz >= 3 && hz <= n - 4) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) {
            grid[hz][hx] = 1; // Central Disorientation Pillar
          } else {
            grid[hz + dz][hx + dx] = 0;
          }
        }
      }
    }
  }

  // Braid ~24% of dead ends into deceptive loops so players loop back unknowingly,
  // while preserving ~76% of winding dead ends for suspense.
  const cardinals = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];

  for (let z = 1; z < n - 1; z += 2) {
    for (let x = 1; x < n - 1; x += 2) {
      if (grid[z][x] !== 0) continue;
      let openCount = 0;
      const closedDirs: { dx: number; dz: number }[] = [];
      for (const c of cardinals) {
        if (grid[z + c.dz][x + c.dx] === 0) {
          openCount++;
        } else {
          const tx = x + c.dx * 2;
          const tz = z + c.dz * 2;
          if (tx > 0 && tx < n - 1 && tz > 0 && tz < n - 1) {
            closedDirs.push(c);
          }
        }
      }
      if (openCount === 1 && closedDirs.length > 0 && Math.random() < 0.26) {
        const pick = closedDirs[Math.floor(Math.random() * closedDirs.length)];
        grid[z + pick.dz][x + pick.dx] = 0;
      }
    }
  }

  const playerStart: GridPoint = { x: 1, z: 1 };
  const exitApproach: GridPoint = { x: n - 2, z: n - 2 };
  const exitGate: GridPoint = { x: n - 2, z: n - 1 };
  grid[exitGate.z][exitGate.x] = 0;

  // Place robot in an opposite/mid-far quadrant so it closes in steadily
  const rx = Math.min(n - 2, 17);
  const robotStart: GridPoint = { x: rx % 2 === 0 ? rx - 1 : rx, z: 1 };
  grid[robotStart.z][robotStart.x] = 0;

  // Prefer deep dead-end pockets and distant alcoves for Power Cores so players must brave the maze
  const deadEnds: GridPoint[] = [];
  const otherSpots: GridPoint[] = [];
  for (let z = 1; z < n - 1; z++) {
    for (let x = 1; x < n - 1; x++) {
      if (grid[z][x] !== 0) continue;
      const distPlayer = Math.hypot(x - playerStart.x, z - playerStart.z);
      const distExit = Math.hypot(x - exitApproach.x, z - exitApproach.z);
      if (distPlayer < 5 || distExit < 3) continue;

      let exits = 0;
      for (const c of cardinals) {
        if (grid[z + c.dz][x + c.dx] === 0) exits++;
      }
      if (exits === 1) deadEnds.push({ x, z });
      else otherSpots.push({ x, z });
    }
  }

  const candidates =
    deadEnds.length >= coreCount ? deadEnds : [...deadEnds, ...otherSpots];

  const coreSpots: GridPoint[] = [];
  if (candidates.length > 0) {
    shuffle(candidates);
    coreSpots.push(candidates[0]);
    while (coreSpots.length < coreCount && coreSpots.length < candidates.length) {
      let bestSpot = candidates[0];
      let bestMinDist = -1;
      for (const c of candidates) {
        if (coreSpots.some((s) => s.x === c.x && s.z === c.z)) continue;
        let minDist = Infinity;
        for (const s of coreSpots) {
          const d = Math.hypot(c.x - s.x, c.z - s.z);
          if (d < minDist) minDist = d;
        }
        if (minDist > bestMinDist) {
          bestMinDist = minDist;
          bestSpot = c;
        }
      }
      coreSpots.push(bestSpot);
    }
  }

  // Spaced ceiling fixtures at intersections
  const lightSpots: GridPoint[] = [];
  for (let z = 1; z < n - 1; z += 2) {
    for (let x = 1; x < n - 1; x += 2) {
      if (grid[z][x] === 0 && (x + z) % 4 === 2) {
        lightSpots.push({ x, z });
      }
    }
  }

  return {
    size: n,
    grid,
    playerStart,
    robotStart,
    exitGate,
    exitApproach,
    coreSpots,
    lightSpots,
  };
}

export function findPathAStar(
  grid: number[][],
  start: GridPoint,
  goal: GridPoint
): GridPoint[] {
  const n = grid.length;
  if (
    start.x < 0 ||
    start.x >= n ||
    start.z < 0 ||
    start.z >= n ||
    goal.x < 0 ||
    goal.x >= n ||
    goal.z < 0 ||
    goal.z >= n
  ) {
    return [];
  }
  if (grid[goal.z][goal.x] === 1) return [];
  if (start.x === goal.x && start.z === goal.z) return [goal];

  const key = (x: number, z: number) => z * n + x;
  const open: number[] = [key(start.x, start.z)];
  const cameFrom = new Int32Array(n * n).fill(-1);
  const gScore = new Float32Array(n * n).fill(Infinity);
  const fScore = new Float32Array(n * n).fill(Infinity);
  const inOpen = new Uint8Array(n * n);

  const startKey = key(start.x, start.z);
  const goalKey = key(goal.x, goal.z);
  gScore[startKey] = 0;
  fScore[startKey] = Math.abs(goal.x - start.x) + Math.abs(goal.z - start.z);
  inOpen[startKey] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.length > 0) {
    let bestIdx = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      const f = fScore[open[i]];
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }

    const current = open[bestIdx];
    if (current === goalKey) {
      const path: GridPoint[] = [];
      let curr = current;
      while (curr !== -1) {
        const cx = curr % n;
        const cz = Math.floor(curr / n);
        path.push({ x: cx, z: cz });
        curr = cameFrom[curr];
      }
      path.reverse();
      return path;
    }

    open.splice(bestIdx, 1);
    inOpen[current] = 0;

    const cx = current % n;
    const cz = Math.floor(current / n);

    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
      if (grid[nz][nx] === 1) continue;

      const nKey = key(nx, nz);
      const tentativeG = gScore[current] + 1;
      if (tentativeG < gScore[nKey]) {
        cameFrom[nKey] = current;
        gScore[nKey] = tentativeG;
        fScore[nKey] = tentativeG + Math.abs(goal.x - nx) + Math.abs(goal.z - nz);
        if (!inOpen[nKey]) {
          open.push(nKey);
          inOpen[nKey] = 1;
        }
      }
    }
  }

  return [];
}

export function hasLineOfSightWorld(
  grid: number[][],
  cellSize: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;

  const steps = Math.ceil(dist / (cellSize * 0.18));
  const n = grid.length;

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const wx = x1 + dx * t;
    const wz = z1 + dz * t;
    const gx = Math.floor(wx / cellSize + 0.5);
    const gz = Math.floor(wz / cellSize + 0.5);
    if (gx < 0 || gx >= n || gz < 0 || gz >= n) return false;
    if (grid[gz][gx] === 1) return false;
  }
  return true;
}
