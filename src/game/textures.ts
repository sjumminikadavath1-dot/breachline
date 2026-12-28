import * as THREE from 'three';
import type { MaterialKind } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function seededRand(seedInit = 1337) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function addGrain(ctx: CanvasRenderingContext2D, w: number, h: number, strength = 14, seed = 1337) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rand = seededRand(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * strength;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function toTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Fast Sobel gradient filter converting a grayscale height canvas into a tangent-space normal map. */
function heightToNormalTexture(
  heightTex: THREE.CanvasTexture,
  strength = 2.6,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const src = heightTex.image as HTMLCanvasElement;
  const w = Math.min(256, src.width);
  const h = Math.min(256, src.height);
  const [tmpC, tctx] = makeCanvas(w, h);
  tctx.drawImage(src, 0, 0, w, h);
  const srcData = tctx.getImageData(0, 0, w, h).data;

  const [outC, octx] = makeCanvas(w, h);
  const out = octx.createImageData(w, h);
  const od = out.data;

  const sample = (x: number, y: number) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      od[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      od[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      od[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      od[idx + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return toTex(outC, repeatX, repeatY, false);
}

interface LayeredMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

/**
 * Multi-layer weathered travertine limestone with mortar joints, bottom AO grime,
 * diagonal tactical paint accent band, recessed bump relief, and stone roughness variation.
 */
function buildSandstoneLayers(dark = false): LayeredMaps {
  const S = 512;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);
  const rand = seededRand(dark ? 91 : 47);

  // Base stone & mid bump/roughness
  a.fillStyle = dark ? '#A9815A' : '#DBC09A';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#909090';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#D8D8D8';
  r.fillRect(0, 0, S, S);

  const rows = 8;
  const rowH = S / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const offset = row % 2 === 0 ? 0 : 64;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + offset;
      const v = Math.floor((rand() - 0.5) * 18);
      const base = dark ? [176 + v, 136 + v, 98 + v] : [221 + v, 192 + v, 152 + v];
      a.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      a.fillRect(x + 3, y + 3, 122, rowH - 6);

      // Sun-bleached top bevel lip on each limestone block
      a.fillStyle = dark ? 'rgba(255,234,200,0.16)' : 'rgba(255,246,228,0.28)';
      a.fillRect(x + 3, y + 3, 122, 4);
      // Lower shadow bevel
      a.fillStyle = dark ? 'rgba(42,26,14,0.25)' : 'rgba(92,68,44,0.18)';
      a.fillRect(x + 3, y + rowH - 7, 122, 4);

      // Height relief: raised stone face, recessed mortar
      const bv = 165 + Math.floor((rand() - 0.5) * 32);
      b.fillStyle = `rgb(${bv},${bv},${bv})`;
      b.fillRect(x + 4, y + 4, 120, rowH - 8);
      b.fillStyle = '#282828';
      b.fillRect(x, y, 128, 3);
      b.fillRect(x, y, 3, rowH);

      // Roughness: slightly smoother polished stone faces vs sandy mortar
      const rv = 175 + Math.floor((rand() - 0.5) * 40);
      r.fillStyle = `rgb(${rv},${rv},${rv})`;
      r.fillRect(x + 4, y + 4, 120, rowH - 8);
      r.fillStyle = '#F2F2F2';
      r.fillRect(x, y, 128, 4);
      r.fillRect(x, y, 4, rowH);
    }
  }

  // Painted mid-band tactical stripe on sandstone (matches Solaris Mediterranean arena art)
  if (!dark) {
    a.save();
    a.fillStyle = 'rgba(214, 134, 52, 0.24)';
    a.fillRect(0, 310, S, 30);
    a.fillStyle = 'rgba(214, 134, 52, 0.42)';
    for (let x = -64; x < S + 64; x += 48) {
      a.beginPath();
      a.moveTo(x, 340);
      a.lineTo(x + 18, 340);
      a.lineTo(x + 34, 310);
      a.lineTo(x + 16, 310);
      a.closePath();
      a.fill();
    }
    a.restore();
    // Paint is slightly smoother than raw limestone
    r.fillStyle = '#9E9E9E';
    r.fillRect(0, 310, S, 30);
  }

  // Subtle vertical grime & bottom AO weathering gradient
  const aoGrad = a.createLinearGradient(0, S * 0.62, 0, S);
  aoGrad.addColorStop(0, 'rgba(38,24,14,0)');
  aoGrad.addColorStop(1, dark ? 'rgba(24,15,9,0.52)' : 'rgba(68,46,28,0.34)');
  a.fillStyle = aoGrad;
  a.fillRect(0, S * 0.62, S, S * 0.38);

  const topGrad = a.createLinearGradient(0, 0, 0, S * 0.14);
  topGrad.addColorStop(0, 'rgba(38,28,20,0.28)');
  topGrad.addColorStop(1, 'rgba(38,28,20,0)');
  a.fillStyle = topGrad;
  a.fillRect(0, 0, S, S * 0.14);

  addGrain(a, S, S, 13, dark ? 22 : 11);
  addGrain(b, S, S, 24, dark ? 33 : 44);
  addGrain(r, S, S, 18, dark ? 55 : 66);

  return {
    map: toTex(ac, 2, 1, true),
    bumpMap: toTex(bc, 2, 1, false),
    roughnessMap: toTex(rc, 2, 1, false)
  };
}

/** Multi-layer coursed courtyard stone floor with worn satin centers & dusty grout lines. */
function buildFloorLayers(): LayeredMaps {
  const S = 512;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);
  const rand = seededRand(204);

  a.fillStyle = '#B8A081';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#303030';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#F0F0F0';
  r.fillRect(0, 0, S, S);

  const step = 128;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const shade = Math.floor((rand() - 0.5) * 16);
      a.fillStyle = `rgb(${204 + shade},${182 + shade},${150 + shade})`;
      a.fillRect(x + 3, y + 3, step - 6, step - 6);

      // Subtle inner tile frame
      a.strokeStyle = 'rgba(130,104,74,0.22)';
      a.lineWidth = 2;
      a.strokeRect(x + 12, y + 12, step - 24, step - 24);

      // Dust accumulation pockets
      if (rand() < 0.55) {
        const dg = a.createRadialGradient(x + step * 0.5, y + step * 0.5, 4, x + step * 0.5, y + step * 0.5, 62);
        dg.addColorStop(0, 'rgba(232,208,172,0.22)');
        dg.addColorStop(1, 'rgba(232,208,172,0)');
        a.fillStyle = dg;
        a.fillRect(x, y, step, step);
      }

      b.fillStyle = `rgb(${178 + shade},${178 + shade},${178 + shade})`;
      b.fillRect(x + 4, y + 4, step - 8, step - 8);

      // Slight sheen variation in worn flagstones
      const rv = 152 + Math.floor((rand() - 0.5) * 38);
      r.fillStyle = `rgb(${rv},${rv},${rv})`;
      r.fillRect(x + 5, y + 5, step - 10, step - 10);
    }
  }

  addGrain(a, S, S, 18, 701);
  addGrain(b, S, S, 26, 702);
  addGrain(r, S, S, 20, 703);

  return {
    map: toTex(ac, 12, 12, true),
    bumpMap: toTex(bc, 12, 12, false),
    roughnessMap: toTex(rc, 12, 12, false)
  };
}

/** Multi-layer slate architectural concrete with expansion seams, rivet dimples, and sheen variance. */
function buildSlateLayers(): LayeredMaps {
  const S = 512;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);

  a.fillStyle = '#47535F';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#9A9A9A';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#B8B8B8';
  r.fillRect(0, 0, S, S);

  // Panel layering
  for (let y = 0; y < S; y += 256) {
    for (let x = 0; x < S; x += 256) {
      a.fillStyle = (x + y) % 512 === 0 ? '#4D5A67' : '#404C58';
      a.fillRect(x + 4, y + 4, 248, 248);
      // Crisp chamfer light lip
      a.fillStyle = 'rgba(255,255,255,0.09)';
      a.fillRect(x + 4, y + 4, 248, 4);
      a.fillRect(x + 4, y + 4, 4, 248);
      // Seam shadow
      a.fillStyle = 'rgba(12,18,24,0.55)';
      a.fillRect(x, y, 256, 4);
      a.fillRect(x, y, 4, 256);

      // Tie-rod concrete form holes
      [36, 220].forEach((ox) => {
        [36, 220].forEach((oy) => {
          a.fillStyle = '#242D35';
          a.beginPath();
          a.arc(x + ox, y + oy, 5, 0, Math.PI * 2);
          a.fill();
          b.fillStyle = '#181818';
          b.beginPath();
          b.arc(x + ox, y + oy, 5, 0, Math.PI * 2);
          b.fill();
        });
      });

      b.strokeStyle = '#1C1C1C';
      b.lineWidth = 6;
      b.strokeRect(x + 1, y + 1, 254, 254);

      r.fillStyle = (x + y) % 512 === 0 ? '#A8A8A8' : '#C8C8C8';
      r.fillRect(x + 6, y + 6, 244, 244);
    }
  }

  // Subtle horizontal weathering streaks
  a.fillStyle = 'rgba(20,28,34,0.18)';
  a.fillRect(0, 440, S, 72);

  addGrain(a, S, S, 16, 301);
  addGrain(b, S, S, 20, 302);
  addGrain(r, S, S, 18, 303);

  return {
    map: toTex(ac, 2, 1, true),
    bumpMap: toTex(bc, 2, 1, false),
    roughnessMap: toTex(rc, 2, 1, false)
  };
}

/** Multi-layer Radianite-style energy crate: dark brushed steel X-frame + recessed glossy glowing core! */
function buildCyanCrateLayers(): LayeredMaps {
  const S = 512;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);
  const [ec, e] = makeCanvas(S, S);

  // Dark brushed iron background & matte frame roughness
  a.fillStyle = '#1A242E';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#D8D8D8';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#A8A8A8';
  r.fillRect(0, 0, S, S);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, S, S);

  // Recessed glowing glass crystal chamber
  const drawPane = (ctx: CanvasRenderingContext2D, style: string | CanvasGradient) => {
    ctx.fillStyle = style;
    ctx.fillRect(46, 46, S - 92, S - 92);
  };
  const grad = a.createRadialGradient(256, 256, 18, 256, 256, 240);
  grad.addColorStop(0, '#E0FFF9');
  grad.addColorStop(0.45, '#2CE2CE');
  grad.addColorStop(0.85, '#12737A');
  grad.addColorStop(1, '#0C3036');
  drawPane(a, grad);
  // Glass core is deeply recessed in bump and super smooth/glossy in roughness!
  drawPane(b, '#222222');
  drawPane(r, '#1A1A1A');

  const eGrad = e.createRadialGradient(256, 256, 24, 256, 256, 225);
  eGrad.addColorStop(0, '#8CFDF0');
  eGrad.addColorStop(0.55, '#1BB8A8');
  eGrad.addColorStop(1, '#042A2C');
  drawPane(e, eGrad);

  // Diagonal brushed steel X-braces (mask out emissive!)
  const drawBraces = (ctx: CanvasRenderingContext2D, stroke: string, width: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(28, 28);
    ctx.lineTo(S - 28, S - 28);
    ctx.moveTo(S - 28, 28);
    ctx.lineTo(28, S - 28);
    ctx.stroke();
  };
  drawBraces(a, '#24323F', 44);
  drawBraces(a, '#3A4D5E', 10);
  drawBraces(b, '#E6E6E6', 44);
  drawBraces(b, '#FFFFFF', 14);
  drawBraces(r, '#707070', 44);
  drawBraces(e, '#000000', 48);

  // Heavy riveted outer frame
  const drawFrame = (ctx: CanvasRenderingContext2D, stroke: string, w: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = w;
    ctx.strokeRect(w * 0.5, w * 0.5, S - w, S - w);
  };
  drawFrame(a, '#2C3B48', 52);
  drawFrame(a, '#485B6D', 8);
  drawFrame(b, '#F4F4F4', 52);
  drawFrame(r, '#787878', 52);
  drawFrame(e, '#000000', 54);

  // Raised metallic corner rivets
  [26, 256, 486].forEach((rx) => {
    [26, 486].forEach((ry) => {
      a.fillStyle = '#8FA4B6';
      a.beginPath();
      a.arc(rx, ry, 7, 0, Math.PI * 2);
      a.fill();
      b.fillStyle = '#FFFFFF';
      b.beginPath();
      b.arc(rx, ry, 8, 0, Math.PI * 2);
      b.fill();
    });
  });

  // Center diamond lock badge
  a.fillStyle = '#24323F';
  a.beginPath();
  a.moveTo(256, 204);
  a.lineTo(308, 256);
  a.lineTo(256, 308);
  a.lineTo(204, 256);
  a.closePath();
  a.fill();
  e.fillStyle = '#000000';
  e.beginPath();
  e.moveTo(256, 208);
  e.lineTo(304, 256);
  e.lineTo(256, 304);
  e.lineTo(208, 256);
  e.closePath();
  e.fill();

  return {
    map: toTex(ac, 1, 1, true),
    bumpMap: toTex(bc, 1, 1, false),
    roughnessMap: toTex(rc, 1, 1, false),
    emissiveMap: toTex(ec, 1, 1, true)
  };
}

/** Multi-layer wood crate with planks, grain relief, and steel brackets. */
function buildWoodCrateLayers(): LayeredMaps {
  const S = 512;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);
  const rand = seededRand(812);

  a.fillStyle = '#8C6640';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#909090';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#D8D8D8';
  r.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 64) {
    const sh = Math.floor((rand() - 0.5) * 20);
    a.fillStyle = `rgb(${144 + sh},${105 + sh},${66 + sh})`;
    a.fillRect(0, y + 3, S, 58);
    // Horizontal fiber streaks
    for (let k = 0; k < 7; k++) {
      a.fillStyle = k % 2 === 0 ? 'rgba(62,38,18,0.16)' : 'rgba(220,180,126,0.1)';
      a.fillRect(0, y + 6 + k * 8, S, 2);
      b.fillStyle = k % 2 === 0 ? '#747474' : '#B4B4B4';
      b.fillRect(0, y + 6 + k * 8, S, 2);
    }
    a.fillStyle = 'rgba(30,18,10,0.52)';
    a.fillRect(0, y + 61, S, 3);
    b.fillStyle = '#202020';
    b.fillRect(0, y + 60, S, 4);
  }

  // Heavy perimeter battens & diagonal brace
  a.strokeStyle = '#6A4B2C';
  a.lineWidth = 42;
  a.strokeRect(21, 21, S - 42, S - 42);
  a.beginPath();
  a.moveTo(28, S - 28);
  a.lineTo(S - 28, 28);
  a.stroke();

  b.strokeStyle = '#EDEDED';
  b.lineWidth = 42;
  b.strokeRect(21, 21, S - 42, S - 42);
  b.beginPath();
  b.moveTo(28, S - 28);
  b.lineTo(S - 28, 28);
  b.stroke();

  // Steel corner brackets
  [
    [0, 0],
    [S - 52, 0],
    [0, S - 52],
    [S - 52, S - 52]
  ].forEach(([cx, cy]) => {
    a.fillStyle = '#33404C';
    a.fillRect(cx, cy, 52, 52);
    r.fillStyle = '#666666';
    r.fillRect(cx, cy, 52, 52);
  });

  addGrain(a, S, S, 14, 813);
  return {
    map: toTex(ac, 1, 1, true),
    bumpMap: toTex(bc, 1, 1, false),
    roughnessMap: toTex(rc, 1, 1, false)
  };
}

/** Corrugated steel tactical shipping container material with bump ribs & edge wear. */
function buildMetalCrateLayers(): LayeredMaps {
  const S = 512;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);

  a.fillStyle = '#34414E';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#606060';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#868686';
  r.fillRect(0, 0, S, S);

  // Corrugated ribs
  for (let x = 24; x < S - 24; x += 36) {
    a.fillStyle = '#435364';
    a.fillRect(x, 28, 18, S - 56);
    a.fillStyle = '#26313B';
    a.fillRect(x + 18, 28, 18, S - 56);
    b.fillStyle = '#DCDCDC';
    b.fillRect(x + 2, 28, 14, S - 56);
    b.fillStyle = '#3A3A3A';
    b.fillRect(x + 18, 28, 16, S - 56);
    r.fillStyle = '#6E6E6E';
    r.fillRect(x, 28, 18, S - 56);
  }

  // Painted orange edge wear frame
  a.strokeStyle = '#25303B';
  a.lineWidth = 42;
  a.strokeRect(21, 21, S - 42, S - 42);
  a.fillStyle = 'rgba(242,158,56,0.85)';
  a.fillRect(28, 444, 140, 18);

  b.strokeStyle = '#EFEFEF';
  b.lineWidth = 42;
  b.strokeRect(21, 21, S - 42, S - 42);

  addGrain(a, S, S, 12, 912);
  return {
    map: toTex(ac, 1, 1, true),
    bumpMap: toTex(bc, 1, 1, false),
    roughnessMap: toTex(rc, 1, 1, false)
  };
}

function buildSiteFloorTex(label: 'A' | 'B', color: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#BDA990';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = color;
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 476, 476);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 16;
  for (let i = -512; i < 1024; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(208, 190, 165, 0.8)';
  ctx.fillRect(52, 52, 408, 408);

  ctx.fillStyle = color;
  ctx.font = '900 286px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 272);

  ctx.strokeStyle = '#ECE8E1';
  ctx.lineWidth = 10;
  const br = 54;
  [
    [54, 54, 1, 1],
    [458, 54, -1, 1],
    [54, 458, 1, -1],
    [458, 458, -1, -1]
  ].forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * br);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * br, cy);
    ctx.stroke();
  });

  addGrain(ctx, 512, 512, 12, label === 'A' ? 99 : 101);
  return toTex(c, 1, 1, true);
}

function buildHazardStripeTex(color: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#2A3540';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = color;
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  return toTex(c, 2, 1, true);
}

function buildTerracottaLayers(): LayeredMaps {
  const S = 256;
  const [ac, a] = makeCanvas(S, S);
  const [bc, b] = makeCanvas(S, S);
  const [rc, r] = makeCanvas(S, S);

  a.fillStyle = '#A85236';
  a.fillRect(0, 0, S, S);
  b.fillStyle = '#707070';
  b.fillRect(0, 0, S, S);
  r.fillStyle = '#D8D8D8';
  r.fillRect(0, 0, S, S);

  // Curved barrel roof tile ridges
  for (let x = 0; x < S; x += 32) {
    const g = a.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, '#803922');
    g.addColorStop(0.5, '#C86E4E');
    g.addColorStop(1, '#7A351E');
    a.fillStyle = g;
    a.fillRect(x, 0, 32, S);

    const bg = b.createLinearGradient(x, 0, x + 32, 0);
    bg.addColorStop(0, '#222222');
    bg.addColorStop(0.5, '#F0F0F0');
    bg.addColorStop(1, '#222222');
    b.fillStyle = bg;
    b.fillRect(x, 0, 32, S);
  }
  for (let y = 0; y < S; y += 64) {
    a.fillStyle = 'rgba(38,16,8,0.4)';
    a.fillRect(0, y, S, 4);
    b.fillStyle = '#181818';
    b.fillRect(0, y, S, 4);
  }
  addGrain(a, S, S, 10, 412);
  return {
    map: toTex(ac, 2, 1, true),
    bumpMap: toTex(bc, 2, 1, false),
    roughnessMap: toTex(rc, 2, 1, false)
  };
}

/** Shared photorealistic battle-worn weapon PBR materials (matching weathered bronze-gunmetal reference!). */
export interface WeaponMaterialSet {
  bodyDark: THREE.MeshStandardMaterial;
  bodySlate: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  polymerGrip: THREE.MeshStandardMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
}

let cachedWeaponMats: WeaponMaterialSet | null = null;

export function getWeaponMaterialSet(): WeaponMaterialSet {
  if (cachedWeaponMats) return cachedWeaponMats;

  const rand = seededRand(505);

  // --- 1. Battle-worn olive-bronze / gunmetal receiver with chipped bare-steel edge scratches & grime ---
  const S = 512;
  const [wc, wctx] = makeCanvas(S, S);
  const [wr, wrctx] = makeCanvas(S, S);
  const [wb, wbctx] = makeCanvas(S, S);

  wctx.fillStyle = '#4B4339'; // weathered bronze-gunmetal coat
  wctx.fillRect(0, 0, S, S);
  wrctx.fillStyle = '#9C9C9C'; // satin worn paint
  wrctx.fillRect(0, 0, S, S);
  wbctx.fillStyle = '#868686';
  wbctx.fillRect(0, 0, S, S);

  // Subtle mottled oil/carbon fouling clouds
  for (let i = 0; i < 60; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 18 + rand() * 58;
    const og = wctx.createRadialGradient(x, y, 2, x, y, r);
    og.addColorStop(0, i % 2 === 0 ? 'rgba(28,24,20,0.28)' : 'rgba(128,112,88,0.18)');
    og.addColorStop(1, 'rgba(28,24,20,0)');
    wctx.fillStyle = og;
    wctx.fillRect(x - r, y - r, r * 2, r * 2);

    wrctx.fillStyle = i % 2 === 0 ? 'rgba(215,215,215,0.25)' : 'rgba(110,110,110,0.25)';
    wrctx.beginPath();
    wrctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    wrctx.fill();
  }

  // Directional brushed hairline micro-grain
  for (let y = 0; y < S; y += 2) {
    const a = (rand() - 0.5) * 0.08;
    wctx.fillStyle = a > 0 ? `rgba(220,210,192,${a})` : `rgba(18,16,14,${-a})`;
    wctx.fillRect(0, y, S, 1.5);
  }

  // Bright chipped bare-metal scratches & edge wear catching golden-hour light!
  for (let i = 0; i < 190; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 8 + rand() * 44;
    const ang = (rand() - 0.5) * 0.9;
    const thick = 0.8 + rand() * 2.1;
    wctx.strokeStyle = rand() < 0.72 ? 'rgba(208,214,218,0.72)' : 'rgba(235,232,226,0.85)';
    wctx.lineWidth = thick;
    wctx.beginPath();
    wctx.moveTo(x, y);
    wctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    wctx.stroke();

    // Bare steel scratches are glossy & recessed in roughness/height
    wrctx.strokeStyle = '#242424';
    wrctx.lineWidth = thick + 0.5;
    wrctx.beginPath();
    wrctx.moveTo(x, y);
    wrctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    wrctx.stroke();

    wbctx.strokeStyle = '#383838';
    wbctx.lineWidth = thick;
    wbctx.beginPath();
    wbctx.moveTo(x, y);
    wbctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    wbctx.stroke();
  }

  // Panel seam lines & white tactical serial stencil wear
  wctx.strokeStyle = 'rgba(20,18,16,0.75)';
  wctx.lineWidth = 3;
  wctx.strokeRect(18, 22, S - 36, S - 44);
  wctx.fillStyle = 'rgba(236,232,225,0.42)';
  wctx.font = '700 26px monospace';
  wctx.fillText('BL-09 // 5.56', 44, 72);
  wctx.fillRect(42, 420, 96, 12);

  addGrain(wctx, S, S, 14, 511);
  const receiverMap = toTex(wc, 1, 1, true);
  const receiverRough = toTex(wr, 1, 1, false);
  const receiverBump = toTex(wb, 1, 1, false);
  const receiverNorm = heightToNormalTexture(receiverBump, 2.2, 1, 1);

  // --- 2. Brushed stainless steel ---
  const [sc, sctx] = makeCanvas(256, 256);
  const [sb, sbctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#AEB6BE';
  sctx.fillRect(0, 0, 256, 256);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 158 + Math.floor((rand() - 0.5) * 34);
    sctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    sctx.fillRect(0, y, 256, 2);
    const bv = 105 + Math.floor((rand() - 0.5) * 90);
    sbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    sbctx.fillRect(0, y, 256, 2);
  }
  const steelMap = toTex(sc, 1, 1, true);
  const steelNorm = heightToNormalTexture(toTex(sb, 1, 1, false), 1.8, 1, 1);

  // --- 3. Diamond-knurled polymer grip ---
  const [gb, gbctx] = makeCanvas(128, 128);
  gbctx.fillStyle = '#383838';
  gbctx.fillRect(0, 0, 128, 128);
  gbctx.strokeStyle = '#F0F0F0';
  gbctx.lineWidth = 2.2;
  for (let i = -128; i < 256; i += 10) {
    gbctx.beginPath();
    gbctx.moveTo(i, 0);
    gbctx.lineTo(i + 128, 128);
    gbctx.moveTo(i + 128, 0);
    gbctx.lineTo(i, 128);
    gbctx.stroke();
  }
  const gripNorm = heightToNormalTexture(toTex(gb, 2, 2, false), 2.8, 2, 2);

  // --- 4. Woven dark indigo/slate tactical denim-cordura sleeve (like user reference!) ---
  const [dc, dctx] = makeCanvas(256, 256);
  const [db, dbctx] = makeCanvas(256, 256);
  dctx.fillStyle = '#1E2A38';
  dctx.fillRect(0, 0, 256, 256);
  dbctx.fillStyle = '#686868';
  dbctx.fillRect(0, 0, 256, 256);
  for (let i = -256; i < 512; i += 6) {
    dctx.strokeStyle = i % 12 === 0 ? 'rgba(66,90,118,0.45)' : 'rgba(12,18,24,0.42)';
    dctx.lineWidth = 2;
    dctx.beginPath();
    dctx.moveTo(i, 0);
    dctx.lineTo(i + 256, 256);
    dctx.stroke();

    dbctx.strokeStyle = i % 12 === 0 ? '#A8A8A8' : '#3C3C3C';
    dbctx.lineWidth = 2;
    dbctx.beginPath();
    dbctx.moveTo(i, 0);
    dbctx.lineTo(i + 256, 256);
    dbctx.stroke();
  }
  // Subtle dust crease highlights along forearm fabric
  for (let y = 0; y < 256; y += 38) {
    const cg = dctx.createLinearGradient(0, y, 0, y + 26);
    cg.addColorStop(0, 'rgba(18,22,28,0.42)');
    cg.addColorStop(0.5, 'rgba(116,126,136,0.22)');
    cg.addColorStop(1, 'rgba(18,22,28,0)');
    dctx.fillStyle = cg;
    dctx.fillRect(0, y, 256, 26);
  }
  addGrain(dctx, 256, 256, 16, 610);
  const sleeveMap = toTex(dc, 2, 2, true);
  const sleeveNorm = heightToNormalTexture(toTex(db, 2, 2, false), 2.4, 2, 2);

  // --- 5. Worn charcoal-brown leather tactical gloves ---
  const [lc, lctx] = makeCanvas(256, 256);
  const [lb, lbctx] = makeCanvas(256, 256);
  lctx.fillStyle = '#3B3026';
  lctx.fillRect(0, 0, 256, 256);
  lbctx.fillStyle = '#808080';
  lbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rad = 2 + rand() * 5;
    lctx.fillStyle = i % 2 === 0 ? 'rgba(84,68,52,0.28)' : 'rgba(22,18,14,0.26)';
    lctx.beginPath();
    lctx.arc(x, y, rad, 0, Math.PI * 2);
    lctx.fill();
    lbctx.fillStyle = i % 2 === 0 ? '#A8A8A8' : '#4E4E4E';
    lbctx.beginPath();
    lbctx.arc(x, y, rad, 0, Math.PI * 2);
    lbctx.fill();
  }
  addGrain(lctx, 256, 256, 14, 615);
  const gloveMap = toTex(lc, 1, 1, true);
  const gloveNorm = heightToNormalTexture(toTex(lb, 1, 1, false), 2.2, 1, 1);

  cachedWeaponMats = {
    bodyDark: new THREE.MeshStandardMaterial({
      map: receiverMap,
      normalMap: receiverNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: receiverRough,
      roughness: 0.72,
      metalness: 0.72,
      envMapIntensity: 1.35
    }),
    bodySlate: new THREE.MeshStandardMaterial({
      map: receiverMap,
      color: 0xd0c6b8,
      normalMap: receiverNorm,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: receiverRough,
      roughness: 0.58,
      metalness: 0.82,
      envMapIntensity: 1.45
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      map: steelMap,
      normalMap: steelNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.6
    }),
    polymerGrip: new THREE.MeshStandardMaterial({
      color: 0x1a1c1f,
      normalMap: gripNorm,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.82,
      metalness: 0.1
    }),
    sleeveMat: new THREE.MeshStandardMaterial({
      map: sleeveMap,
      normalMap: sleeveNorm,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.92,
      metalness: 0.04
    }),
    gloveMat: new THREE.MeshStandardMaterial({
      map: gloveMap,
      normalMap: gloveNorm,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.68,
      metalness: 0.12
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xc99c52,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.45
    })
  };
  return cachedWeaponMats;
}

export interface ExtendedPalette {
  materials: Record<MaterialKind, THREE.Material>;
  plinthMat: THREE.Material;
  corniceMat: THREE.Material;
  steelTrimMat: THREE.Material;
  glowAmberMat: THREE.Material;
  glowTealMat: THREE.Material;
}

export function createMaterialPalette(highQuality: boolean): ExtendedPalette {
  const sand = buildSandstoneLayers(false);
  const sandDark = buildSandstoneLayers(true);
  const slate = buildSlateLayers();
  const floor = buildFloorLayers();
  const siteATex = buildSiteFloorTex('A', '#F28B30');
  const siteBTex = buildSiteFloorTex('B', '#22C9B5');
  const cyanCrate = buildCyanCrateLayers();
  const woodCrate = buildWoodCrateLayers();
  const metalCrate = buildMetalCrateLayers();
  const terra = buildTerracottaLayers();
  const amberTex = buildHazardStripeTex('#F29E38');
  const tealTex = buildHazardStripeTex('#22D3BE');

  const sandNorm = highQuality ? heightToNormalTexture(sand.bumpMap, 2.8, 2, 1) : undefined;
  const sandDarkNorm = highQuality ? heightToNormalTexture(sandDark.bumpMap, 3.0, 2, 1) : undefined;
  const slateNorm = highQuality ? heightToNormalTexture(slate.bumpMap, 2.2, 2, 1) : undefined;
  const floorNorm = highQuality ? heightToNormalTexture(floor.bumpMap, 2.4, 12, 12) : undefined;
  const cyanNorm = highQuality ? heightToNormalTexture(cyanCrate.bumpMap, 3.2, 1, 1) : undefined;
  const woodNorm = highQuality ? heightToNormalTexture(woodCrate.bumpMap, 2.6, 1, 1) : undefined;
  const metalNorm = highQuality ? heightToNormalTexture(metalCrate.bumpMap, 3.4, 1, 1) : undefined;
  const terraNorm = highQuality ? heightToNormalTexture(terra.bumpMap, 3.2, 2, 1) : undefined;

  const mk = (params: THREE.MeshStandardMaterialParameters) =>
    highQuality
      ? new THREE.MeshStandardMaterial(params)
      : new THREE.MeshLambertMaterial({
          color: params.color,
          map: params.map,
          emissive: params.emissive,
          emissiveIntensity: params.emissiveIntensity
        });

  const materials: Record<MaterialKind, THREE.Material> = {
    sandstone: mk({
      map: sand.map,
      normalMap: sandNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: sand.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      envMapIntensity: 0.65
    }),
    sandstoneDark: mk({
      map: sandDark.map,
      normalMap: sandDarkNorm,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: sandDark.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.6
    }),
    concrete: mk({
      color: 0x87919a,
      normalMap: slateNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.82,
      metalness: 0.1
    }),
    slate: mk({
      map: slate.map,
      normalMap: slateNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: slate.roughnessMap,
      roughness: 0.68,
      metalness: 0.28,
      envMapIntensity: 0.9
    }),
    terracotta: mk({
      map: terra.map,
      normalMap: terraNorm,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: terra.roughnessMap,
      roughness: 0.84,
      metalness: 0.04
    }),
    crateCyan: mk({
      map: cyanCrate.map,
      normalMap: cyanNorm,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: cyanCrate.roughnessMap,
      roughness: 0.86,
      metalness: 0.52,
      envMapIntensity: 1.35,
      emissive: new THREE.Color(0x2cf4df),
      emissiveMap: cyanCrate.emissiveMap,
      emissiveIntensity: 1.25
    }),
    crateWood: mk({
      map: woodCrate.map,
      normalMap: woodNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: woodCrate.roughnessMap,
      roughness: 0.85,
      metalness: 0.08
    }),
    crateMetal: mk({
      map: metalCrate.map,
      normalMap: metalNorm,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: metalCrate.roughnessMap,
      roughness: 0.54,
      metalness: 0.78,
      envMapIntensity: 1.3
    }),
    floorMain: mk({
      map: floor.map,
      normalMap: floorNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: floor.roughnessMap,
      roughness: 0.92,
      metalness: 0.03,
      envMapIntensity: 0.6
    }),
    floorSiteA: mk({
      map: siteATex,
      normalMap: floorNorm,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.78,
      metalness: 0.06
    }),
    floorSiteB: mk({
      map: siteBTex,
      normalMap: floorNorm,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.78,
      metalness: 0.06
    }),
    pillar: mk({
      map: sand.map,
      normalMap: sandNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.06
    }),
    accentAmber: mk({ map: amberTex, roughness: 0.48, metalness: 0.25 }),
    accentTeal: mk({ map: tealTex, roughness: 0.48, metalness: 0.25 })
  };

  return {
    materials,
    plinthMat: mk({
      map: slate.map,
      color: 0x35404a,
      normalMap: slateNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.62,
      metalness: 0.32
    }),
    corniceMat: mk({
      color: 0xead7bb,
      roughness: 0.82,
      metalness: 0.04
    }),
    steelTrimMat: mk({
      color: 0x26323e,
      roughness: 0.32,
      metalness: 0.85,
      envMapIntensity: 1.4
    }),
    glowAmberMat: new THREE.MeshBasicMaterial({ color: 0xffb347 }),
    glowTealMat: new THREE.MeshBasicMaterial({ color: 0x22f2d0 })
  };
}

/** Generate a golden-hour sunset sky environment cubemap with sunlit cloud wisps for realistic reflections. */
export function createSunlitEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#26466D');
  g.addColorStop(0.3, '#5884B0');
  g.addColorStop(0.45, '#DF986A');
  g.addColorStop(0.54, '#FFD599');
  g.addColorStop(0.66, '#BF8352');
  g.addColorStop(1.0, '#4E3524');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Soft sunlit sunset cloud streaks reflecting on metallic gun wear & helmet visors
  const rand = seededRand(88);
  for (let i = 0; i < 24; i++) {
    const cx = rand() * 512;
    const cy = 62 + rand() * 56;
    const cw = 42 + rand() * 90;
    const ch = 6 + rand() * 14;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cw);
    cg.addColorStop(0, i % 2 === 0 ? 'rgba(255,222,175,0.45)' : 'rgba(218,142,102,0.34)');
    cg.addColorStop(1, 'rgba(255,200,150,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ch / cw);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, cw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Low golden-hour sun disc highlight
  const sun = ctx.createRadialGradient(408, 114, 5, 408, 114, 68);
  sun.addColorStop(0, '#FFFDF5');
  sun.addColorStop(0.28, 'rgba(255,212,130,0.94)');
  sun.addColorStop(0.65, 'rgba(245,148,72,0.42)');
  sun.addColorStop(1, 'rgba(245,148,72,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(320, 36, 184, 160);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;

  const envGeo = new THREE.SphereGeometry(20, 24, 16);
  const envMesh = new THREE.Mesh(envGeo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
  envScene.add(envMesh);

  const target = pmrem.fromScene(envScene, 0.02);
  envGeo.dispose();
  tex.dispose();
  pmrem.dispose();
  return target.texture;
}

/** Layered PBR character textures & shared normal/eye maps (game-dev-character-model pillars). */
export interface CharacterMaterialSet {
  fabricNorm: THREE.CanvasTexture;
  plateNorm: THREE.CanvasTexture;
  leatherNorm: THREE.CanvasTexture;
  eyeMap: THREE.CanvasTexture;
  skinNorm: THREE.CanvasTexture;
}

let cachedCharMats: CharacterMaterialSet | null = null;

export function getCharacterMaterialSet(): CharacterMaterialSet {
  if (cachedCharMats) return cachedCharMats;
  const rand = seededRand(777);

  // 1. Ripstop / cordura tactical fabric weave normal map (soft low-aliasing weave)
  const [fc, fctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#808080';
  fctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 8) {
    fctx.fillStyle = 'rgba(154,154,154,0.35)';
    fctx.fillRect(i, 0, 3, 256);
    fctx.fillRect(0, i, 256, 3);
    fctx.fillStyle = 'rgba(104,104,104,0.28)';
    fctx.fillRect(i + 4, 0, 2, 256);
    fctx.fillRect(0, i + 4, 256, 2);
  }
  addGrain(fctx, 256, 256, 8, 709);
  const fabricNorm = heightToNormalTexture(toTex(fc, 2, 2, false), 0.75, 2, 2);

  // 2. Matte ceramic ballistic plate normal map (fine micro-pebble + subtle molded seam grid)
  const [pc, pctx] = makeCanvas(256, 256);
  pctx.fillStyle = '#808080';
  pctx.fillRect(0, 0, 256, 256);
  pctx.strokeStyle = 'rgba(92,92,92,0.55)';
  pctx.lineWidth = 3;
  for (let y = 42; y < 256; y += 42) {
    pctx.beginPath();
    pctx.moveTo(0, y);
    pctx.lineTo(256, y);
    pctx.stroke();
  }
  for (let x = 64; x < 256; x += 64) {
    pctx.beginPath();
    pctx.moveTo(x, 0);
    pctx.lineTo(x, 256);
    pctx.stroke();
  }
  addGrain(pctx, 256, 256, 7, 711);
  const plateNorm = heightToNormalTexture(toTex(pc, 1, 1, false), 0.55, 1, 1);

  // 3. Creased leather grain normal map for boots, belts & holsters
  const [lc, lctx] = makeCanvas(256, 256);
  lctx.fillStyle = '#808080';
  lctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 320; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    lctx.fillStyle = i % 2 === 0 ? '#9C9C9C' : '#646464';
    lctx.beginPath();
    lctx.arc(x, y, 2.0 + rand() * 4.0, 0, Math.PI * 2);
    lctx.fill();
  }
  const leatherNorm = heightToNormalTexture(toTex(lc, 2, 2, false), 1.35, 2, 2);

  // 4. Micro skin pore bump/normal map (subtle realism without artifacts)
  const [skc, skctx] = makeCanvas(128, 128);
  skctx.fillStyle = '#808080';
  skctx.fillRect(0, 0, 128, 128);
  addGrain(skctx, 128, 128, 10, 717);
  const skinNorm = heightToNormalTexture(toTex(skc, 2, 2, false), 0.4, 2, 2);

  // 5. Realistic procedural eye globe texture (warm sclera, dark limbal ring, hazel iris, pupil)
  const [ec, ectx] = makeCanvas(256, 128);
  ectx.fillStyle = '#ECE4DA'; // warm realistic sclera
  ectx.fillRect(0, 0, 256, 128);
  // Subtle lid occlusion top band on globe
  const lidAO = ectx.createLinearGradient(0, 0, 0, 44);
  lidAO.addColorStop(0, 'rgba(62,48,40,0.42)');
  lidAO.addColorStop(1, 'rgba(62,48,40,0)');
  ectx.fillStyle = lidAO;
  ectx.fillRect(0, 0, 256, 44);
  // Iris centered at front (+U=0.5, V=0.5)
  const cx = 128;
  const cy = 64;
  // Dark limbal ring
  ectx.fillStyle = '#1C1612';
  ectx.beginPath();
  ectx.arc(cx, cy, 20, 0, Math.PI * 2);
  ectx.fill();
  const irisG = ectx.createRadialGradient(cx, cy, 5, cx, cy, 17.5);
  irisG.addColorStop(0, '#B8844A');
  irisG.addColorStop(0.55, '#6B4D30');
  irisG.addColorStop(1, '#2B1F16');
  ectx.fillStyle = irisG;
  ectx.beginPath();
  ectx.arc(cx, cy, 17.5, 0, Math.PI * 2);
  ectx.fill();
  // Pupil
  ectx.fillStyle = '#090909';
  ectx.beginPath();
  ectx.arc(cx, cy, 7.8, 0, Math.PI * 2);
  ectx.fill();
  // Subtle corneal catchlight glint
  ectx.fillStyle = 'rgba(255,252,240,0.85)';
  ectx.beginPath();
  ectx.arc(cx - 4.5, cy - 5, 2.8, 0, Math.PI * 2);
  ectx.fill();

  const eyeMap = toTex(ec, 1, 1, true);
  cachedCharMats = { fabricNorm, plateNorm, leatherNorm, eyeMap, skinNorm };
  return cachedCharMats;
}

