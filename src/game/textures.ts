import * as THREE from 'three';

export interface ProceduralTextureSet {
  wallMap: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallEmissive: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  doorMap: THREE.CanvasTexture;
  robotArmorMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededNoise(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. High-Precision Dark Architectural Lab Wall + Technical Registration Marks + LED Conduit
  const [wallCanvas, wCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wbCtx] = makeCanvas(512, 512);
  const [wallEmissiveCanvas, weCtx] = makeCanvas(512, 512);

  wCtx.fillStyle = '#141820';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#707070';
  wbCtx.fillRect(0, 0, 512, 512);
  weCtx.fillStyle = '#000000';
  weCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2; i++) {
    const x = i * 256;
    const grad = wCtx.createLinearGradient(x, 0, x + 256, 0);
    grad.addColorStop(0, '#0c0f14');
    grad.addColorStop(0.03, '#232a36');
    grad.addColorStop(0.5, '#161b24');
    grad.addColorStop(0.97, '#202632');
    grad.addColorStop(1, '#0b0d12');
    wCtx.fillStyle = grad;
    wCtx.fillRect(x, 0, 256, 512);

    // Milled structural seam
    wbCtx.fillStyle = '#252525';
    wbCtx.fillRect(x, 0, 6, 512);
    wbCtx.fillRect(x + 250, 0, 6, 512);
    wbCtx.fillStyle = '#a0a0a0';
    wbCtx.fillRect(x + 10, 12, 236, 488);

    // Precision acoustic cooling louvers
    for (let rx = x + 28; rx < x + 228; rx += 16) {
      wCtx.fillStyle = '#0f131a';
      wCtx.fillRect(rx, 48, 5, 240);
      wbCtx.fillStyle = '#444444';
      wbCtx.fillRect(rx, 48, 5, 240);
    }

    // Subtle CAD registration corner crosshairs & recessed fastener bolts
    wCtx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    wCtx.lineWidth = 1.5;
    wCtx.beginPath();
    wCtx.moveTo(x + 24, 24);
    wCtx.lineTo(x + 36, 24);
    wCtx.moveTo(x + 24, 24);
    wCtx.lineTo(x + 24, 36);
    wCtx.stroke();

    wCtx.fillStyle = '#323a48';
    for (const fy of [312, 438]) {
      for (const fx of [x + 24, x + 232]) {
        wCtx.beginPath();
        wCtx.arc(fx, fy, 3.5, 0, Math.PI * 2);
        wCtx.fill();
        wbCtx.fillStyle = '#dcdcdc';
        wbCtx.beginPath();
        wbCtx.arc(fx, fy, 3, 0, Math.PI * 2);
        wbCtx.fill();
      }
    }
  }

  // Horizontal brushed titanium cable raceway
  wCtx.fillStyle = '#242b38';
  wCtx.fillRect(0, 348, 512, 26);
  wbCtx.fillStyle = '#d8d8d8';
  wbCtx.fillRect(0, 348, 512, 26);

  // Subtle technical scale ticks along the cable raceway
  wCtx.fillStyle = 'rgba(148, 163, 184, 0.28)';
  for (let tx = 16; tx < 512; tx += 16) {
    wCtx.fillRect(tx, 353, 1, tx % 64 === 0 ? 12 : 6);
  }

  // Recessed dual-tone LED telemetry conduit at baseboard & eye-level hairline
  wCtx.fillStyle = '#0c161e';
  wCtx.fillRect(0, 468, 512, 8);
  weCtx.fillStyle = '#22d3ee';
  weCtx.fillRect(20, 470, 96, 3);
  weCtx.fillRect(140, 470, 96, 3);
  weCtx.fillRect(276, 470, 96, 3);
  weCtx.fillRect(396, 470, 96, 3);
  weCtx.fillStyle = '#0e7490';
  weCtx.fillRect(16, 360, 480, 2);

  // Micro-grain & eerie dried grime smudges
  for (let s = 0; s < 280; s++) {
    const nx = seededNoise(s, 1.3) * 512;
    const ny = seededNoise(s, 7.9) * 512;
    const rad = 3 + seededNoise(s, 3.1) * 16;
    wCtx.fillStyle =
      seededNoise(s, 5.5) > 0.6
        ? 'rgba(5, 7, 10, 0.22)'
        : 'rgba(180, 200, 225, 0.02)';
    wCtx.beginPath();
    wCtx.arc(nx, ny, rad, 0, Math.PI * 2);
    wCtx.fill();
  }

  // 2. Dark Specular Epoxy Floor with Precision Calibration Grid & Crosshair Nodes
  const [floorCanvas, fCtx] = makeCanvas(512, 512);
  const [floorRoughCanvas, frCtx] = makeCanvas(512, 512);

  fCtx.fillStyle = '#0f131a';
  fCtx.fillRect(0, 0, 512, 512);
  frCtx.fillStyle = '#6c6c6c';
  frCtx.fillRect(0, 0, 512, 512);

  for (let ty = 0; ty < 512; ty += 256) {
    for (let tx = 0; tx < 512; tx += 256) {
      fCtx.strokeStyle = '#07090d';
      fCtx.lineWidth = 4;
      fCtx.strokeRect(tx + 2, ty + 2, 252, 252);

      const tGrad = fCtx.createLinearGradient(tx, ty, tx + 256, ty + 256);
      tGrad.addColorStop(0, '#141922');
      tGrad.addColorStop(1, '#0f141c');
      fCtx.fillStyle = tGrad;
      fCtx.fillRect(tx + 5, ty + 5, 246, 246);

      // Subtle precision sub-grid & crosshair node
      fCtx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      fCtx.lineWidth = 1;
      fCtx.strokeRect(tx + 24, ty + 24, 208, 208);

      fCtx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      fCtx.fillRect(tx + 124, ty + 127, 8, 2);
      fCtx.fillRect(tx + 127, ty + 124, 2, 8);

      frCtx.fillStyle = '#8e8e8e';
      frCtx.fillRect(tx + 8, ty + 8, 240, 240);
      frCtx.fillStyle = '#424242';
      frCtx.fillRect(tx + 24, ty + 24, 208, 208);
    }
  }

  for (let p = 0; p < 14; p++) {
    const px = seededNoise(p, 11.2) * 512;
    const py = seededNoise(p, 19.4) * 512;
    const pr = 22 + seededNoise(p, 2.7) * 44;
    frCtx.fillStyle = 'rgba(20, 20, 20, 0.55)';
    frCtx.beginPath();
    frCtx.arc(px, py, pr, 0, Math.PI * 2);
    frCtx.fill();

    fCtx.fillStyle = 'rgba(6, 8, 12, 0.24)';
    fCtx.beginPath();
    fCtx.arc(px, py, pr, 0, Math.PI * 2);
    fCtx.fill();
  }

  // 3. Modern Coffered Technical Ceiling Grid
  const [ceilCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#080a0e';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = '#1b222e';
  cCtx.lineWidth = 5;
  cCtx.strokeRect(8, 8, 240, 240);
  cCtx.fillStyle = '#11161f';
  cCtx.fillRect(28, 28, 200, 200);
  cCtx.fillStyle = '#1e2634';
  cCtx.fillRect(118, 0, 20, 256);

  // 4. Containment Blast Exit Door
  const [doorCanvas, dCtx] = makeCanvas(512, 512);
  dCtx.fillStyle = '#12161e';
  dCtx.fillRect(0, 0, 512, 512);
  dCtx.strokeStyle = '#07090d';
  dCtx.lineWidth = 12;
  dCtx.strokeRect(12, 12, 488, 488);
  dCtx.fillStyle = '#1c222e';
  dCtx.fillRect(34, 34, 444, 444);
  dCtx.fillStyle = '#06080b';
  dCtx.fillRect(250, 0, 12, 512);

  dCtx.save();
  dCtx.beginPath();
  dCtx.rect(34, 386, 444, 44);
  dCtx.clip();
  dCtx.fillStyle = '#d97706';
  for (let x = -64; x < 576; x += 44) {
    dCtx.beginPath();
    dCtx.moveTo(x, 430);
    dCtx.lineTo(x + 22, 430);
    dCtx.lineTo(x + 44, 386);
    dCtx.lineTo(x + 22, 386);
    dCtx.closePath();
    dCtx.fill();
  }
  dCtx.restore();

  dCtx.fillStyle = '#cbd5e1';
  dCtx.font = 'bold 40px sans-serif';
  dCtx.textAlign = 'center';
  dCtx.fillText('EXIT BAY 04', 256, 170);

  // 5. Carbon & Titanium Robot Armor Texture
  const [armorCanvas, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#1b1f26';
  aCtx.fillRect(0, 0, 256, 256);
  aCtx.strokeStyle = 'rgba(255,255,255,0.055)';
  aCtx.lineWidth = 1;
  for (let i = 0; i < 256; i += 12) {
    aCtx.beginPath();
    aCtx.moveTo(0, i);
    aCtx.lineTo(256, i);
    aCtx.stroke();
  }
  aCtx.strokeStyle = 'rgba(0,0,0,0.4)';
  aCtx.lineWidth = 2;
  aCtx.strokeRect(16, 16, 224, 224);

  // 6. Contact Shadow Radial Texture
  const [shadowCanvas, sCtx] = makeCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  sGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);

  const wallMap = new THREE.CanvasTexture(wallCanvas);
  wallMap.colorSpace = THREE.SRGBColorSpace;
  wallMap.wrapS = THREE.RepeatWrapping;
  wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.anisotropy = maxAnisotropy;

  const wallBump = new THREE.CanvasTexture(wallBumpCanvas);
  wallBump.wrapS = THREE.RepeatWrapping;
  wallBump.wrapT = THREE.RepeatWrapping;
  wallBump.anisotropy = maxAnisotropy;

  const wallEmissive = new THREE.CanvasTexture(wallEmissiveCanvas);
  wallEmissive.colorSpace = THREE.SRGBColorSpace;
  wallEmissive.wrapS = THREE.RepeatWrapping;
  wallEmissive.wrapT = THREE.RepeatWrapping;
  wallEmissive.anisotropy = maxAnisotropy;

  const floorMap = new THREE.CanvasTexture(floorCanvas);
  floorMap.colorSpace = THREE.SRGBColorSpace;
  floorMap.wrapS = THREE.RepeatWrapping;
  floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.anisotropy = maxAnisotropy;

  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.anisotropy = maxAnisotropy;

  const ceilingMap = new THREE.CanvasTexture(ceilCanvas);
  ceilingMap.colorSpace = THREE.SRGBColorSpace;
  ceilingMap.wrapS = THREE.RepeatWrapping;
  ceilingMap.wrapT = THREE.RepeatWrapping;
  ceilingMap.anisotropy = maxAnisotropy;

  const doorMap = new THREE.CanvasTexture(doorCanvas);
  doorMap.colorSpace = THREE.SRGBColorSpace;
  doorMap.anisotropy = maxAnisotropy;

  const robotArmorMap = new THREE.CanvasTexture(armorCanvas);
  robotArmorMap.colorSpace = THREE.SRGBColorSpace;
  robotArmorMap.anisotropy = maxAnisotropy;

  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  return {
    wallMap,
    wallBump,
    wallEmissive,
    floorMap,
    floorRoughness,
    ceilingMap,
    doorMap,
    robotArmorMap,
    contactShadowMap,
    dispose: () => {
      wallMap.dispose();
      wallBump.dispose();
      wallEmissive.dispose();
      floorMap.dispose();
      floorRoughness.dispose();
      ceilingMap.dispose();
      doorMap.dispose();
      robotArmorMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
