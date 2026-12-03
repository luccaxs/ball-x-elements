import { ElementId, SpellPalette } from '../core/types';

export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Desenha uma esfera pixel art 16-bit com sombreamento em 5 tons, dithering Bayer 2x2
 * e suporte a squash & stretch (scaleX, scaleY).
 */
export function drawShadedOrb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  palette: SpellPalette,
  scaleX = 1,
  scaleY = 1,
  flashWhite = false
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const rx = Math.max(3, Math.round(radius * scaleX));
  const ry = Math.max(3, Math.round(radius * scaleY));

  const lx = -0.36;
  const ly = -0.42;

  for (let dy = -ry - 1; dy <= ry + 1; dy++) {
    for (let dx = -rx - 1; dx <= rx + 1; dx++) {
      const nx = dx / rx;
      const ny = dy / ry;
      const distSq = nx * nx + ny * ny;

      if (distSq > 1.18) continue;

      if (distSq > 0.94) {
        ctx.fillStyle = palette.outline;
        ctx.fillRect(ix + dx, iy + dy, 1, 1);
        continue;
      }

      if (flashWhite) {
        ctx.fillStyle = distSq > 0.72 ? palette.light : '#ffffff';
        ctx.fillRect(ix + dx, iy + dy, 1, 1);
        continue;
      }

      // Iluminação esférica pseudo-3D + dithering ordenado 2x2
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, distSq)));
      const light = nx * lx + ny * ly + nz * 0.72;
      const bayer = ((dx + 64) & 1) * 0.045 + ((dy + 64) & 1) * 0.045 - 0.045;
      const shade = light + bayer;

      let color: string;
      if (shade > 0.84) {
        color = palette.highlight;
      } else if (shade > 0.56) {
        color = palette.light;
      } else if (shade > 0.28) {
        color = palette.mid;
      } else {
        color = palette.dark;
      }

      ctx.fillStyle = color;
      ctx.fillRect(ix + dx, iy + dy, 1, 1);
    }
  }
}

export function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  fill: string,
  outline?: string
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const r = Math.max(1, Math.round(radius));

  if (outline) {
    ctx.fillStyle = outline;
    const ro = r + 1;
    for (let dy = -ro; dy <= ro; dy++) {
      const span = Math.floor(Math.sqrt(ro * ro - dy * dy + 0.25));
      ctx.fillRect(ix - span, iy + dy, span * 2 + 1, 1);
    }
  }

  ctx.fillStyle = fill;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(r * r - dy * dy + 0.2));
    ctx.fillRect(ix - span, iy + dy, span * 2 + 1, 1);
  }
}

export function drawPixelCircleOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  dashed = false,
  phase = 0
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const r = Math.max(2, Math.round(radius));
  const steps = Math.max(16, Math.round(r * 5));
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i++) {
    if (dashed && (i + Math.floor(phase)) % 3 !== 0) continue;
    const a = (Math.PI * 2 * i) / steps;
    ctx.fillRect(Math.round(ix + Math.cos(a) * r), Math.round(iy + Math.sin(a) * r), 1, 1);
  }
}

/**
 * Emblemas elementais 7x7 de alta leitura em pixel art
 */
const EMBLEMS_7X7: Record<ElementId, string[]> = {
  fogo: [
    '...2...',
    '..212..',
    '.21112.',
    '2113112',
    '2133312',
    '.21312.',
    '..222..',
  ],
  agua: [
    '...2...',
    '..212..',
    '.21312.',
    '2133112',
    '2111112',
    '.21112.',
    '..222..',
  ],
  terra: [
    '...2...',
    '..212..',
    '.21312.',
    '2131112',
    '2111312',
    '2211122',
    '.22222.',
  ],
  vento: [
    '.2222..',
    '211312.',
    '..2212.',
    '.21312.',
    '2122...',
    '211312.',
    '.2222..',
  ],
  raio: [
    '...22..',
    '..212..',
    '.2132..',
    '213312.',
    '..2312.',
    '..212..',
    '.22....',
  ],
  luz: [
    '...3...',
    '.2.1.2.',
    '..131..',
    '3133313',
    '..131..',
    '.2.1.2.',
    '...3...',
  ],
  sombra: [
    '..222..',
    '.21312.',
    '2132...',
    '213....',
    '2132...',
    '.21312.',
    '..222..',
  ],
  veneno: [
    '..222..',
    '.21312.',
    '2121212',
    '2111112',
    '.21312.',
    '..2.2..',
    '.2...2.',
  ],
};

export function drawElementEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  element: ElementId,
  palette: SpellPalette
): void {
  const rows = EMBLEMS_7X7[element];
  const ox = Math.round(cx) - 3;
  const oy = Math.round(cy) - 3;
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '.') continue;
      ctx.fillStyle =
        ch === '2' ? palette.outline : ch === '1' ? palette.light : palette.highlight;
      ctx.fillRect(ox + c, oy + r, 1, 1);
    }
  }
}

/**
 * Desenha uma linha pixelada nítida (algoritmo de Bresenham) com espessura configurável
 */
export function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);

  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  const half = Math.floor(thickness / 2);
  ctx.fillStyle = color;

  let guard = 0;
  while (guard++ < 600) {
    ctx.fillRect(ix0 - half, iy0 - half, thickness, thickness);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}
