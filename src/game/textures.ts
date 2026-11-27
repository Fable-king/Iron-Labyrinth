import * as THREE from 'three';

export interface ProceduralTextureSet {
  wallMap: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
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
  // 1. Industrial Bulkhead Wall Color & Bump
  const [wallCanvas, wCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wbCtx] = makeCanvas(512, 512);

  wCtx.fillStyle = '#252930';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 512);

  // Vertical ribbed steel panels
  for (let i = 0; i < 4; i++) {
    const x = i * 128;
    const grad = wCtx.createLinearGradient(x, 0, x + 128, 0);
    grad.addColorStop(0, '#181b20');
    grad.addColorStop(0.06, '#303640');
    grad.addColorStop(0.5, '#262b33');
    grad.addColorStop(0.94, '#2b303a');
    grad.addColorStop(1, '#14171c');
    wCtx.fillStyle = grad;
    wCtx.fillRect(x, 0, 128, 512);

    wbCtx.fillStyle = '#404040';
    wbCtx.fillRect(x, 0, 4, 512);
    wbCtx.fillRect(x + 124, 0, 4, 512);
    wbCtx.fillStyle = '#9a9a9a';
    wbCtx.fillRect(x + 8, 12, 112, 488);
  }

  // Horizontal structural cross-beam & hazard stripe band near lower wall
  wCtx.fillStyle = '#1b1e24';
  wCtx.fillRect(0, 360, 512, 44);
  wbCtx.fillStyle = '#c8c8c8';
  wbCtx.fillRect(0, 360, 512, 44);

  // Subtle muted amber/rust hazard chevrons
  wCtx.save();
  wCtx.beginPath();
  wCtx.rect(0, 368, 512, 26);
  wCtx.clip();
  wCtx.fillStyle = '#5c4116';
  for (let x = -64; x < 576; x += 36) {
    wCtx.beginPath();
    wCtx.moveTo(x, 394);
    wCtx.lineTo(x + 18, 394);
    wCtx.lineTo(x + 34, 368);
    wCtx.lineTo(x + 16, 368);
    wCtx.closePath();
    wCtx.fill();
  }
  wCtx.restore();

  // Rivets & grime streaks
  for (let i = 0; i < 4; i++) {
    const px = i * 128;
    for (let y = 24; y < 500; y += 64) {
      for (const rx of [px + 14, px + 114]) {
        wCtx.fillStyle = '#14171c';
        wCtx.beginPath();
        wCtx.arc(rx, y, 4, 0, Math.PI * 2);
        wCtx.fill();
        wCtx.fillStyle = '#3f4654';
        wCtx.beginPath();
        wCtx.arc(rx - 1, y - 1, 2.5, 0, Math.PI * 2);
        wCtx.fill();

        wbCtx.fillStyle = '#ffffff';
        wbCtx.beginPath();
        wbCtx.arc(rx, y, 3.5, 0, Math.PI * 2);
        wbCtx.fill();
      }
    }
  }

  // Rust & oil drip weathering
  for (let s = 0; s < 420; s++) {
    const nx = seededNoise(s, 1.3) * 512;
    const ny = seededNoise(s, 7.9) * 512;
    const rad = 4 + seededNoise(s, 3.1) * 26;
    const isRust = seededNoise(s, 5.5) > 0.55;
    wCtx.fillStyle = isRust ? 'rgba(82, 38, 22, 0.14)' : 'rgba(10, 12, 15, 0.18)';
    wCtx.beginPath();
    wCtx.ellipse(nx, ny, rad * 0.6, rad * 1.4, 0, 0, Math.PI * 2);
    wCtx.fill();
  }

  // 2. Industrial Diamond-Plate / Grated Metal Floor
  const [floorCanvas, fCtx] = makeCanvas(512, 512);
  const [floorRoughCanvas, frCtx] = makeCanvas(512, 512);

  fCtx.fillStyle = '#171a20';
  fCtx.fillRect(0, 0, 512, 512);
  frCtx.fillStyle = '#b0b0b0';
  frCtx.fillRect(0, 0, 512, 512);

  // Tile seams
  for (let ty = 0; ty < 512; ty += 128) {
    for (let tx = 0; tx < 512; tx += 128) {
      fCtx.strokeStyle = '#0d0f13';
      fCtx.lineWidth = 4;
      fCtx.strokeRect(tx + 2, ty + 2, 124, 124);

      fCtx.fillStyle = '#1f242c';
      fCtx.fillRect(tx + 6, ty + 6, 116, 116);

      // Diamond plate treads
      fCtx.fillStyle = '#2d333f';
      frCtx.fillStyle = '#707070';
      for (let dy = 16; dy < 116; dy += 20) {
        for (let dx = 16; dx < 116; dx += 20) {
          fCtx.save();
          fCtx.translate(tx + dx, ty + dy);
          fCtx.rotate(((dx + dy) / 20) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
          fCtx.fillRect(-5, -1.8, 10, 3.6);
          fCtx.restore();

          frCtx.save();
          frCtx.translate(tx + dx, ty + dy);
          frCtx.rotate(((dx + dy) / 20) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
          frCtx.fillRect(-5, -1.8, 10, 3.6);
          frCtx.restore();
        }
      }
    }
  }

  // Subtle puddle / oil sheen patches on floor roughness
  for (let p = 0; p < 18; p++) {
    const px = seededNoise(p, 11.2) * 512;
    const py = seededNoise(p, 19.4) * 512;
    const pr = 18 + seededNoise(p, 2.7) * 42;
    frCtx.fillStyle = 'rgba(35, 35, 35, 0.45)';
    frCtx.beginPath();
    frCtx.arc(px, py, pr, 0, Math.PI * 2);
    frCtx.fill();

    fCtx.fillStyle = 'rgba(10, 12, 15, 0.25)';
    fCtx.beginPath();
    fCtx.arc(px, py, pr, 0, Math.PI * 2);
    fCtx.fill();
  }

  // 3. Ceiling Truss & Conduit Texture
  const [ceilCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#0e1014';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.fillStyle = '#191d24';
  for (let y = 0; y < 256; y += 64) {
    cCtx.fillRect(0, y, 256, 14);
  }
  cCtx.fillStyle = '#242933';
  cCtx.fillRect(42, 0, 12, 256);
  cCtx.fillRect(198, 0, 12, 256);

  // 4. Blast Exit Door Texture
  const [doorCanvas, dCtx] = makeCanvas(512, 512);
  dCtx.fillStyle = '#1d222b';
  dCtx.fillRect(0, 0, 512, 512);
  dCtx.strokeStyle = '#0b0d11';
  dCtx.lineWidth = 10;
  dCtx.strokeRect(12, 12, 488, 488);

  // Vertical door seam
  dCtx.fillStyle = '#090b0f';
  dCtx.fillRect(250, 0, 12, 512);

  // Hazard border bars
  dCtx.save();
  dCtx.beginPath();
  dCtx.rect(28, 380, 456, 56);
  dCtx.clip();
  dCtx.fillStyle = '#b45309';
  for (let x = -64; x < 576; x += 48) {
    dCtx.beginPath();
    dCtx.moveTo(x, 436);
    dCtx.lineTo(x + 24, 436);
    dCtx.lineTo(x + 48, 380);
    dCtx.lineTo(x + 24, 380);
    dCtx.closePath();
    dCtx.fill();
  }
  dCtx.restore();

  dCtx.fillStyle = '#94a3b8';
  dCtx.font = 'bold 42px sans-serif';
  dCtx.textAlign = 'center';
  dCtx.fillText('EXIT BAY 04', 256, 160);

  // 5. Robot Brushed & Scarred Armor Texture
  const [armorCanvas, aCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#2b303a';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const y = seededNoise(i, 4.1) * 256;
    aCtx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    aCtx.fillRect(0, y, 256, 1.5);
  }
  // Scratches
  aCtx.strokeStyle = 'rgba(200, 210, 225, 0.16)';
  aCtx.lineWidth = 1;
  for (let s = 0; s < 24; s++) {
    const x1 = seededNoise(s, 8.2) * 256;
    const y1 = seededNoise(s, 3.7) * 256;
    aCtx.beginPath();
    aCtx.moveTo(x1, y1);
    aCtx.lineTo(x1 + (seededNoise(s, 1.1) - 0.5) * 48, y1 + (seededNoise(s, 9.4) - 0.5) * 32);
    aCtx.stroke();
  }

  // 6. Contact Shadow Radial Texture
  const [shadowCanvas, sCtx] = makeCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  sGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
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
    floorMap,
    floorRoughness,
    ceilingMap,
    doorMap,
    robotArmorMap,
    contactShadowMap,
    dispose: () => {
      wallMap.dispose();
      wallBump.dispose();
      floorMap.dispose();
      floorRoughness.dispose();
      ceilingMap.dispose();
      doorMap.dispose();
      robotArmorMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
