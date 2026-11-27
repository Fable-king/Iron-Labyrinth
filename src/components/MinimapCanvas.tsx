import { useEffect, useRef } from 'react';
import type { HudSnapshot } from '../game/types';

interface MinimapCanvasProps {
  grid: number[][];
  explored: Uint8Array;
  hud: HudSnapshot;
  compact?: boolean;
}

export function MinimapCanvas({
  grid,
  explored,
  hud,
  compact = false,
}: MinimapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || grid.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const n = grid.length;
    const size = canvas.width;
    const cellPx = size / n;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#090b0f';
    ctx.fillRect(0, 0, size, size);

    // Draw the entire maze layout with crisp integer pixel edges for large grids
    for (let z = 0; z < n; z++) {
      const y0 = Math.floor(z * cellPx);
      const y1 = Math.floor((z + 1) * cellPx);
      const ch = Math.max(1, y1 - y0);
      for (let x = 0; x < n; x++) {
        const x0 = Math.floor(x * cellPx);
        const x1 = Math.floor((x + 1) * cellPx);
        const cw = Math.max(1, x1 - x0);
        const visited = explored[z * n + x] === 1;

        if (grid[z][x] === 1) {
          ctx.fillStyle = visited ? '#475569' : '#313a47';
        } else {
          ctx.fillStyle = visited ? '#1b2330' : '#0f131a';
        }
        ctx.fillRect(x0, y0, cw, ch);
      }
    }

    // Subtle CAD gridlines every 4 cells
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 4; i < n; i += 4) {
      const pos = Math.floor(i * cellPx) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // Perimeter coordinate tick marks
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    for (let i = 4; i < n; i += 4) {
      const pos = Math.floor(i * cellPx) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, 3);
      ctx.moveTo(0, pos);
      ctx.lineTo(3, pos);
      ctx.stroke();
    }

    // Power cores across the maze
    for (const core of hud.cores) {
      if (core.collected) continue;
      const cx = (core.gridX + 0.5) * cellPx;
      const cz = (core.gridZ + 0.5) * cellPx;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(cx, cz, Math.max(2.3, cellPx * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    // Exit Bay marker
    const ex = (hud.exitGridX + 0.5) * cellPx;
    const ez = (hud.exitGridZ + 0.5) * cellPx;
    ctx.fillStyle = hud.exitUnlocked ? '#10b981' : '#f59e0b';
    const exitR = Math.max(2.5, cellPx * 0.45);
    ctx.fillRect(ex - exitR, ez - exitR * 0.75, exitR * 2, exitR * 1.5);

    const rx = (hud.robotGridX + 0.5) * cellPx;
    const rz = (hud.robotGridZ + 0.5) * cellPx;
    const px = (hud.playerGridX + 0.5) * cellPx;
    const pz = (hud.playerGridZ + 0.5) * cellPx;

    // Active LIDAR bearing vector & lock reticle when scanActive
    if (hud.scanActive) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(px, pz);
      ctx.lineTo(rx, rz);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(rx, rz, Math.max(6, cellPx * 1.25), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Evil robot position on the maze map
    ctx.fillStyle = hud.robotVisibleOnScanner ? '#ef4444' : '#dc2626';
    ctx.beginPath();
    ctx.arc(rx, rz, Math.max(2.8, cellPx * 0.5), 0, Math.PI * 2);
    ctx.fill();

    // Player position & look cone
    const lookAngle = -hud.playerYaw - Math.PI / 2;

    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.arc(px, pz, Math.max(8, cellPx * 2.8), lookAngle - 0.45, lookAngle + 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, pz, Math.max(2.6, cellPx * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }, [grid, explored, hud]);

  return (
    <canvas
      ref={canvasRef}
      width={200}
      height={200}
      className={`block rounded border border-cyan-500/20 ${
        compact ? 'w-28 h-28 sm:w-36 sm:h-36' : 'w-36 h-36 sm:w-44 sm:h-44'
      }`}
      aria-label="Full maze map"
    />
  );
}
