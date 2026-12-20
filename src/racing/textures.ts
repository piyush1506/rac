import * as THREE from 'three';

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export interface AsphaltTexSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createAsphaltTextures(maxAniso: number): AsphaltTexSet {
  const w = 512;
  const h = 512;

  const col = document.createElement('canvas');
  col.width = w;
  col.height = h;
  const ctx = col.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = w;
  rough.height = h;
  const rctx = rough.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  // Deep high-contrast motorsport tarmac
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, w, h);

  rctx.fillStyle = '#a8a8a8';
  rctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Subtle worn asphalt longitudinal bands (realistic tire racing grooves)
  const lanes = [0.22, 0.34, 0.66, 0.78];
  for (const lf of lanes) {
    const g = ctx.createLinearGradient(lf * w - 26, 0, lf * w + 26, 0);
    g.addColorStop(0, 'rgba(6,8,12,0)');
    g.addColorStop(0.5, 'rgba(6,8,12,0.52)');
    g.addColorStop(1, 'rgba(6,8,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lf * w - 26, 0, 52, h);

    const rg = rctx.createLinearGradient(lf * w - 24, 0, lf * w + 24, 0);
    rg.addColorStop(0, 'rgba(130,130,130,0)');
    rg.addColorStop(0.5, 'rgba(54,54,54,0.68)');
    rg.addColorStop(1, 'rgba(130,130,130,0)');
    rctx.fillStyle = rg;
    rctx.fillRect(lf * w - 24, 0, 48, h);
  }

  // Fine mineral aggregate tarmac noise
  for (let i = 0; i < 18000; i++) {
    const px = hash(i * 1.13) * w;
    const py = hash(i * 2.71) * h;
    const v = hash(i * 3.37);
    const bright = v > 0.5 ? 42 + Math.floor(v * 24) : 14 + Math.floor(v * 16);
    ctx.fillStyle = `rgb(${bright},${bright + 3},${bright + 8})`;
    ctx.fillRect(px, py, 2, 2);

    const bv = 95 + Math.floor(v * 70);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(px, py, 2, 2);
  }

  // Crisp bright white reflective edge lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(24, 0, 12, h);
  ctx.fillRect(w - 36, 0, 12, h);

  // Darker shoulder gravel strips outside edge lines
  ctx.fillStyle = '#2a3038';
  ctx.fillRect(0, 0, 22, h);
  ctx.fillRect(w - 22, 0, 22, h);

  // Vivid golden-amber alpine double centerline
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(w / 2 - 11, 0, 7, h);
  ctx.fillRect(w / 2 + 4, 0, 7, h);

  // Dashed lane guides on outer lanes
  ctx.fillStyle = 'rgba(241,245,249,0.72)';
  for (let y = 24; y < h; y += 128) {
    ctx.fillRect(w * 0.27 - 3, y, 6, 56);
    ctx.fillRect(w * 0.73 - 3, y, 6, 56);
  }

  const setup = (c: HTMLCanvasElement, isSrgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };

  return {
    map: setup(col, true),
    roughnessMap: setup(rough, false),
    bumpMap: setup(bump, false),
  };
}

export function createDirtRoadTextures(maxAniso: number): AsphaltTexSet {
  const w = 512;
  const h = 512;

  const col = document.createElement('canvas');
  col.width = w;
  col.height = h;
  const ctx = col.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = w;
  rough.height = h;
  const rctx = rough.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  // Rich saturated mountain terracotta-brown packed earth (no washed-out beige!)
  ctx.fillStyle = '#683f20';
  ctx.fillRect(0, 0, w, h);

  rctx.fillStyle = '#e2e2e2';
  rctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Lush mossy emerald grassy shoulders blending naturally into muddy verges
  for (const [x0, x1] of [
    [0, 76],
    [w, w - 76],
  ]) {
    const sg = ctx.createLinearGradient(x0, 0, x1, 0);
    sg.addColorStop(0, 'rgba(34,78,24,0.96)');
    sg.addColorStop(0.5, 'rgba(72,46,24,0.62)');
    sg.addColorStop(1, 'rgba(72,46,24,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(Math.min(x0, x1), 0, 76, h);
  }

  // Sunlit warm ochre-gold dusty center crown
  const crown = ctx.createLinearGradient(w * 0.36, 0, w * 0.64, 0);
  crown.addColorStop(0, 'rgba(156,104,52,0)');
  crown.addColorStop(0.5, 'rgba(162,110,56,0.52)');
  crown.addColorStop(1, 'rgba(156,104,52,0)');
  ctx.fillStyle = crown;
  ctx.fillRect(w * 0.36, 0, w * 0.28, h);

  // Deep compacted dark chocolate twin tire ruts
  for (const rf of [0.27, 0.38, 0.62, 0.73]) {
    const g = ctx.createLinearGradient(rf * w - 26, 0, rf * w + 26, 0);
    g.addColorStop(0, 'rgba(42,24,11,0)');
    g.addColorStop(0.5, 'rgba(42,24,11,0.68)');
    g.addColorStop(1, 'rgba(42,24,11,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rf * w - 26, 0, 52, h);

    const bg = bctx.createLinearGradient(rf * w - 22, 0, rf * w + 22, 0);
    bg.addColorStop(0, 'rgba(70,70,70,0)');
    bg.addColorStop(0.5, 'rgba(34,34,34,0.58)');
    bg.addColorStop(1, 'rgba(70,70,70,0)');
    bctx.fillStyle = bg;
    bctx.fillRect(rf * w - 22, 0, 44, h);
  }

  // Fine longitudinal dust/mud erosion streaks
  for (let i = 0; i < 160; i++) {
    const lx = hash(i * 6.13) * w;
    const lw = 2 + hash(i * 2.17) * 9;
    const light = hash(i * 3.91) > 0.5;
    ctx.fillStyle = light ? 'rgba(176,120,62,0.12)' : 'rgba(38,22,10,0.14)';
    ctx.fillRect(lx, 0, lw, h);
  }

  // High-frequency soil grit, clay grain & rich earthen contrast
  for (let i = 0; i < 32000; i++) {
    const px = hash(i * 1.37) * w;
    const py = hash(i * 2.93) * h;
    const v = hash(i * 4.19);
    const sz = v > 0.85 ? 2 : 1;
    const r = 74 + Math.floor(v * 78);
    const g = 46 + Math.floor(v * 54);
    const b = 22 + Math.floor(v * 34);
    ctx.fillStyle = `rgba(${r},${g},${b},0.68)`;
    ctx.fillRect(px, py, sz, sz);

    const bv = 72 + Math.floor(v * 112);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(px, py, sz, sz);
  }

  // Small natural gravel flecks along crown & verges
  for (let i = 0; i < 2400; i++) {
    const px = hash(i * 5.71) * w;
    const py = hash(i * 3.17) * h;
    const edgeBias = px < 84 || px > w - 84 || Math.abs(px - w * 0.5) < 48;
    if (!edgeBias && hash(i * 7.3) > 0.28) continue;
    const v = hash(i * 9.13);
    const rad = 0.6 + v * 1.1;
    const base = 78 + Math.floor(v * 52);
    ctx.fillStyle = `rgba(${base + 14},${base - 2},${base - 22},0.74)`;
    ctx.fillRect(px, py, rad * 1.5, rad * 1.2);

    bctx.fillStyle = 'rgb(202,202,202)';
    bctx.fillRect(px, py, rad * 1.5, rad * 1.2);
  }

  const setup = (c: HTMLCanvasElement, isSrgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };

  return {
    map: setup(col, true),
    roughnessMap: setup(rough, false),
    bumpMap: setup(bump, false),
  };
}

export function createCurbTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const stripeH = 64;
  for (let y = 0; y < 256; y += stripeH) {
    ctx.fillStyle = (y / stripeH) % 2 === 0 ? '#ef2323' : '#ffffff';
    ctx.fillRect(0, y, 64, stripeH);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y + stripeH - 4, 64, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** High-visibility yellow/black safety chevron strip for the snow plow moldboard */
export function createPlowStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#14171c';
  for (let x = -128; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 30, 0);
    ctx.lineTo(x - 18, 128);
    ctx.lineTo(x - 48, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Brushed yellow wear border at bottom & top
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 114, 512, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Bold yellow/black hairpin warning chevron sign facing oncoming drivers */
export function createChevronSignTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);
  // Bold right-pointing chevron (flips cleanly via sign rotation/scale for left bends)
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(28, 18);
  ctx.lineTo(74, 18);
  ctx.lineTo(106, 64);
  ctx.lineTo(74, 110);
  ctx.lineTo(28, 110);
  ctx.lineTo(62, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRockTexture(maxAniso: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#5c6066';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Horizontal sedimentary cliff strata
  for (let y = 0; y < h; y += 6) {
    const shade = 74 + Math.floor(hash(y * 0.91) * 44);
    const warm = Math.floor(hash(y * 1.43) * 14);
    ctx.fillStyle = `rgb(${shade + warm},${shade + 4},${shade - 2})`;
    ctx.fillRect(0, y, w, 6);

    const bv = 80 + Math.floor(hash(y * 2.13) * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, w, 6);
  }

  // Diagonal rock fractures & crevices
  for (let i = 0; i < 90; i++) {
    const x1 = hash(i * 4.1) * w;
    const y1 = hash(i * 2.3) * h;
    const len = 30 + hash(i * 5.7) * 120;
    const ang = -0.35 + hash(i * 3.1) * 0.7;
    ctx.strokeStyle = `rgba(28,32,38,${0.25 + hash(i) * 0.35})`;
    ctx.lineWidth = 1.5 + hash(i * 6.2) * 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    ctx.stroke();

    bctx.strokeStyle = 'rgba(20,20,20,0.45)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(x1, y1);
    bctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    bctx.stroke();
  }

  const make = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.anisotropy = maxAniso;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };
  return { map: make(c, true), bumpMap: make(b, false) };
}

/**
 * Isotropic non-striped granite/soil/moss micro-detail texture.
 * Prevents vertical UV streaking on steep mountain cliffs.
 */
export function createTerrainGrainTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Soft isotropic mottled stone/turf blobs (no directional horizontal lines)
  for (let i = 0; i < 650; i++) {
    const x = hash(i * 3.17) * w;
    const y = hash(i * 7.41) * h;
    const r = 4 + hash(i * 1.93) * 18;
    const v = 165 + Math.floor(hash(i * 5.29) * 78);
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 70 + Math.floor(hash(i * 9.11) * 125);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.32)`;
    bctx.beginPath();
    bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bctx.fill();
  }

  // Fine mineral speckle
  for (let i = 0; i < 3200; i++) {
    const x = hash(i * 12.7) * w;
    const y = hash(i * 19.3) * h;
    const dark = hash(i * 2.7) > 0.5;
    ctx.fillStyle = dark ? 'rgba(60,64,62,0.16)' : 'rgba(245,245,242,0.16)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = dark ? 'rgba(40,40,40,0.28)' : 'rgba(215,215,215,0.28)';
    bctx.fillRect(x, y, 2, 2);
  }

  const make = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    tex.anisotropy = maxAniso;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };
  return { map: make(c, true), bumpMap: make(b, false) };
}

export function createBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a3525';
  ctx.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 80; i++) {
    const x = hash(i * 2.13) * 64;
    const y = hash(i * 5.71) * 128;
    const h = 14 + hash(i * 3.33) * 32;
    ctx.fillStyle = hash(i * 8.1) > 0.45 ? 'rgba(32,20,12,0.55)' : 'rgba(96,70,48,0.45)';
    ctx.fillRect(x, y, 2 + hash(i * 1.4) * 3, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(label: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0e141d';
  ctx.fillRect(0, 0, 512, 128);

  // Checkered edge bands
  const sq = 16;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 64; x += sq) {
      ctx.fillStyle = ((x / sq) + (y / sq)) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillRect(512 - 64 + x, y, sq, sq);
    }
  }

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(64, 0, 384, 8);
  ctx.fillRect(64, 120, 384, 8);

  ctx.font = 'bold 54px "Oxanium", "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCarbonTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = ((x / 8) + (y / 8)) % 2 === 0 ? '#242a35' : '#12161d';
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 16, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,244,210,0.72)');
  g.addColorStop(0.7, 'rgba(255,200,120,0.14)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSmokeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(240,244,248,0.85)');
  g.addColorStop(0.55, 'rgba(210,218,228,0.42)');
  g.addColorStop(1, 'rgba(180,190,205,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Twin soft tapered xenon pools projecting forward
  // (after rotation.x = -PI/2 on PlaneGeometry: top y=0 maps to -Z near bumper, bottom y=h maps to +Z far ahead)
  for (const cx of [w * 0.34, w * 0.66]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 10, h * 0.04);
    ctx.lineTo(cx + 10, h * 0.04);
    ctx.lineTo(cx + 98, h * 0.96);
    ctx.lineTo(cx - 98, h * 0.96);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, h * 0.04, 0, h * 0.98);
    grad.addColorStop(0, 'rgba(224,242,254,0.0)');
    grad.addColorStop(0.08, 'rgba(224,242,254,0.52)');
    grad.addColorStop(0.35, 'rgba(219,234,254,0.28)');
    grad.addColorStop(0.72, 'rgba(186,230,253,0.08)');
    grad.addColorStop(1, 'rgba(186,230,253,0.0)');
    ctx.fillStyle = grad;
    ctx.filter = 'blur(14px)';
    ctx.fill();
    ctx.restore();
  }

  // Soft outer edge fade so the plane boundary is never visible
  ctx.globalCompositeOperation = 'destination-in';
  const hFade = ctx.createLinearGradient(0, 0, w, 0);
  hFade.addColorStop(0, 'rgba(0,0,0,0)');
  hFade.addColorStop(0.18, 'rgba(0,0,0,1)');
  hFade.addColorStop(0.82, 'rgba(0,0,0,1)');
  hFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hFade;
  ctx.fillRect(0, 0, w, h);

  const vFade = ctx.createLinearGradient(0, 0, 0, h);
  vFade.addColorStop(0, 'rgba(0,0,0,0)');
  vFade.addColorStop(0.08, 'rgba(0,0,0,1)');
  vFade.addColorStop(0.75, 'rgba(0,0,0,1)');
  vFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vFade;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNameTagTexture(name: string, isAI: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = isAI ? 'rgba(15, 23, 35, 0.78)' : 'rgba(6, 78, 98, 0.88)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 224, 40, 8);
  ctx.fill();

  ctx.strokeStyle = isAI ? 'rgba(255,255,255,0.28)' : 'rgba(34,211,238,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(name.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGrilleMeshTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Deep radiator core recess
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic radiator fin bars behind mesh
  ctx.fillStyle = '#11161f';
  for (let y = 6; y < h; y += 10) {
    ctx.fillRect(0, y, w, 3);
  }

  // Crisp angled racing honeycomb lattice
  ctx.strokeStyle = '#1e2530';
  ctx.lineWidth = 3;
  const step = 18;
  for (let x = -h; x < w + h; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h * 0.65, h);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + h * 0.65, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Dark vertical grille struts for GT4 aggression
  ctx.fillStyle = '#0c1017';
  for (const sx of [w * 0.22, w * 0.78]) {
    ctx.fillRect(sx - 4, 0, 8, h);
  }

  // Stylized chrome galloping silhouette emblem hint at center
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, 22, 7, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 14, h / 2 + 2);
  ctx.lineTo(w / 2 + 12, h / 2 - 5);
  ctx.lineTo(w / 2 + 24, h / 2 + 1);
  ctx.lineTo(w / 2 + 4, h / 2 + 5);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createWindshieldBannerTexture(carNum = '13'): THREE.CanvasTexture {
  const w = 512;
  const h = 96;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Vibrant electric cobalt motorsport banner
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#0a3ad1');
  g.addColorStop(0.5, '#1554f5');
  g.addColorStop(1, '#0a3ad1');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark top border & crisp white bottom stripe
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(0, h - 7, w, 4);

  // Left & right angled white graphic blocks
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 32px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`GT4`, 24, h * 0.54);

  ctx.textAlign = 'center';
  ctx.font = 'italic 800 30px "Oxanium", system-ui, sans-serif';
  ctx.fillText('APEX PASS', w / 2, h * 0.44);
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#dbeafe';
  ctx.fillText('MOUNTAIN SERIES · CHALLENGE', w / 2, h * 0.72);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#facc15';
  ctx.font = 'italic 800 34px "Oxanium", system-ui, sans-serif';
  ctx.fillText(`#${carNum}`, w - 24, h * 0.54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDoorLiveryTexture(carNum = '13'): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Angled dark matte side aero slash
  ctx.fillStyle = 'rgba(10, 14, 22, 0.88)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.76);
  ctx.lineTo(w, h * 0.68);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Thin crisp white/cyan racing accent pin above lower slash
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.74);
  ctx.lineTo(w, h * 0.66);
  ctx.lineTo(w, h * 0.685);
  ctx.lineTo(0, h * 0.765);
  ctx.closePath();
  ctx.fill();

  // Crisp white race number plate (square GT4 panel + roundel)
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(148, 38, 128, 118, 10);
  ctx.fill();

  // Cobalt top header bar inside number plate
  ctx.fillStyle = '#1554f5';
  ctx.fillRect(148, 38, 128, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX GT4', 212, 49);

  // Big bold race number
  ctx.fillStyle = '#0f172a';
  ctx.font = 'italic 800 68px "Oxanium", system-ui, sans-serif';
  ctx.fillText(carNum, 212, 112);

  // Small crisp sponsor-style rectangular badges ahead of door panel
  ctx.fillStyle = '#facc15';
  ctx.fillRect(46, 134, 72, 22);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 12px "Oxanium", system-ui, sans-serif';
  ctx.fillText('APEX', 82, 145);

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(46, 162, 54, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('RACE', 73, 171);

  // Crisp white rocker text stripe
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 700 22px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('APEX PERFORMANCE', 28, h * 0.87);

  // Subtle white roundel circle behind door toward rear haunch (matches reference photo!)
  ctx.fillStyle = 'rgba(248,250,252,0.92)';
  ctx.beginPath();
  ctx.ellipse(358, 108, 42, 48, -0.06, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTireSidewallTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#14161a';
  ctx.fillRect(0, 0, s, s);

  // Subtle brushed rubber sidewall concentric ring
  ctx.strokeStyle = '#20242c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.43, 0, Math.PI * 2);
  ctx.stroke();

  // Yellow/white motorsport tire sidewall arcs (top & bottom!)
  for (const baseAng of [-Math.PI / 2, Math.PI / 2]) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 7;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.415, baseAng - 0.55, baseAng + 0.55);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNoseEmblemTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 48;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, 58, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1246cc';
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, 51, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 18px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX', w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

