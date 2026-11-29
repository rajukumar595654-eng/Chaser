import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  roadCity: THREE.CanvasTexture;
  roadBridge: THREE.CanvasTexture;
  roadJungle: THREE.CanvasTexture;
  roadRuins: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  footballTex: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createTextureBundle(maxAnisotropy: number): TextureBundle {
  // 1. City Road
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 512;
  cCanvas.height = 512;
  const cctx = cCanvas.getContext('2d')!;
  cctx.fillStyle = '#334155';
  cctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1200; i++) {
    cctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    cctx.fillRect((i * 97) % 512, (i * 193) % 512, 3, 3);
  }
  cctx.fillStyle = '#facc15';
  cctx.fillRect(14, 0, 10, 512);
  cctx.fillRect(488, 0, 10, 512);
  cctx.fillStyle = '#f8fafc';
  for (let y = 16; y < 512; y += 78) {
    cctx.fillRect(168, y, 10, 44);
    cctx.fillRect(334, y, 10, 44);
  }
  const roadCity = finalizeColorTexture(cCanvas, maxAnisotropy, 1, 2);

  // 2. Wooden Bridge Planks
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bctx = bCanvas.getContext('2d')!;
  bctx.fillStyle = '#92400e';
  bctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    bctx.fillStyle = (y / 32) % 2 === 0 ? '#a16207' : '#854d0e';
    bctx.fillRect(16, y + 2, 480, 28);
    bctx.fillStyle = '#451a03';
    bctx.fillRect(16, y, 480, 3);
    // Nail heads
    [32, 170, 342, 480].forEach((nx) => {
      bctx.fillStyle = '#1e293b';
      bctx.fillRect(nx, y + 12, 5, 5);
    });
  }
  // Wooden beams along sides & subtle lane rails
  bctx.fillStyle = '#713f12';
  bctx.fillRect(0, 0, 20, 512);
  bctx.fillRect(492, 0, 20, 512);
  bctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
  for (let y = 12; y < 512; y += 64) {
    bctx.fillRect(168, y, 8, 32);
    bctx.fillRect(336, y, 8, 32);
  }
  const roadBridge = finalizeColorTexture(bCanvas, maxAnisotropy, 1, 2);

  // 3. Jungle Path
  const jCanvas = document.createElement('canvas');
  jCanvas.width = 512;
  jCanvas.height = 512;
  const jctx = jCanvas.getContext('2d')!;
  jctx.fillStyle = '#b98349';
  jctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1000; i++) {
    jctx.fillStyle = i % 2 === 0 ? '#ca9459' : '#9c6a36';
    jctx.fillRect((i * 83) % 512, (i * 157) % 512, 5, 4);
  }
  [85, 256, 427].forEach((cx) => {
    jctx.fillStyle = 'rgba(101, 56, 20, 0.2)';
    jctx.fillRect(cx - 46, 0, 92, 512);
  });
  jctx.fillStyle = '#4d7c0f';
  jctx.fillRect(0, 0, 24, 512);
  jctx.fillRect(488, 0, 24, 512);
  const roadJungle = finalizeColorTexture(jCanvas, maxAnisotropy, 1, 2);

  // 4. Old Ruins / Khandar Stone
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#78716c';
  rctx.fillRect(0, 0, 512, 512);
  rctx.strokeStyle = '#44403c';
  rctx.lineWidth = 4;
  for (let y = 0; y < 512; y += 64) {
    const off = (y / 64) % 2 === 0 ? 0 : 48;
    for (let x = -48; x < 512; x += 96) {
      rctx.fillStyle = (x + y) % 192 === 0 ? '#8c847d' : '#6b655f';
      rctx.fillRect(x + off + 2, y + 2, 92, 60);
      rctx.strokeRect(x + off, y, 96, 64);
    }
  }
  // Mossy patches on ruins
  rctx.fillStyle = 'rgba(77, 124, 15, 0.45)';
  for (let i = 0; i < 45; i++) {
    rctx.beginPath();
    rctx.arc((i * 113) % 512, (i * 179) % 512, 12 + (i % 10), 0, Math.PI * 2);
    rctx.fill();
  }
  const roadRuins = finalizeColorTexture(rCanvas, maxAnisotropy, 1, 2);

  // 5. Road Block Hazard Stripe
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 512;
  hCanvas.height = 128;
  const hctx = hCanvas.getContext('2d')!;
  hctx.fillStyle = '#facc15';
  hctx.fillRect(0, 0, 512, 128);
  hctx.fillStyle = '#dc2626';
  for (let x = -128; x < 640; x += 64) {
    hctx.beginPath();
    hctx.moveTo(x, 0);
    hctx.lineTo(x + 32, 0);
    hctx.lineTo(x - 32, 128);
    hctx.lineTo(x - 64, 128);
    hctx.closePath();
    hctx.fill();
  }
  const hazardStripe = finalizeColorTexture(hCanvas, maxAnisotropy);

  // 6. Classic Football Pattern
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 256;
  fCanvas.height = 128;
  const fctx = fCanvas.getContext('2d')!;
  fctx.fillStyle = '#f8fafc';
  fctx.fillRect(0, 0, 256, 128);
  fctx.fillStyle = '#111827';
  for (let y = 16; y < 128; y += 36) {
    for (let x = 16; x < 256; x += 48) {
      fctx.beginPath();
      fctx.arc(x + ((y / 36) % 2) * 24, y, 11, 0, Math.PI * 2);
      fctx.fill();
    }
  }
  const footballTex = finalizeColorTexture(fCanvas, maxAnisotropy);

  // 7. Contact Shadow
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sctx = sCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.56)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeColorTexture(sCanvas, maxAnisotropy);

  const all = [
    roadCity,
    roadBridge,
    roadJungle,
    roadRuins,
    hazardStripe,
    footballTex,
    contactShadow,
  ];
  return {
    roadCity,
    roadBridge,
    roadJungle,
    roadRuins,
    hazardStripe,
    footballTex,
    contactShadow,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
