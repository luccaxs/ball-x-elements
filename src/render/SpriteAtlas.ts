import { ElementId, MobWeaponKind } from '../core/types';
import { SynergyFxStyle } from '../core/SpellSystem';

/**
 * ATLAS DE SPRITES PIXEL ART (armas + efeitos de skills)
 * ------------------------------------------------------
 * Todos os sprites são pintados pixel a pixel em grades procedurais, recebem
 * contorno automático escuro (estilo das referências 16-bit), sombreamento em
 * 4 tons + brilho elemental e são cacheados em canvases offscreen.
 *
 * Convenção das armas: desenhadas na horizontal (cabo à esquerda, ponta à direita).
 * Lâminas assimétricas (machado, foice) ficam no lado +Y = lado que "lidera" o giro,
 * e o sprite é espelhado quando o giro inverte (feedback visual do ricochete!).
 */

export interface Pal5 {
  o: string;
  d: string;
  m: string;
  l: string;
  h: string;
}

export interface WeaponSprite {
  canvas: HTMLCanvasElement;
  /** Coordenada X (no canvas) da ponta/face da arma: alinhada ao fim da hitbox. */
  tipX: number;
  /** Linha central do sprite. */
  cy: number;
}

export interface FxSprite {
  canvas: HTMLCanvasElement;
  cx: number;
  cy: number;
}

const OUT = '#0b090a';

export const ELEMENT_ACCENT: Record<ElementId, Pal5> = {
  fogo: { o: '#2a0a0c', d: '#8a1c1c', m: '#e43b44', l: '#feae34', h: '#fff4c2' },
  agua: { o: '#08182c', d: '#123e73', m: '#0095e9', l: '#63d2ff', h: '#e6fbff' },
  terra: { o: '#1e130b', d: '#5c3c24', m: '#b8763e', l: '#e4a672', h: '#ffe8c2' },
  vento: { o: '#0b2416', d: '#1e5c3a', m: '#38b764', l: '#99e550', h: '#f0ffe0' },
  raio: { o: '#241a05', d: '#7d5a10', m: '#e8b72e', l: '#fee761', h: '#ffffe8' },
  luz: { o: '#2a200a', d: '#8f6b24', m: '#f0c451', l: '#ffe999', h: '#ffffff' },
  sombra: { o: '#140820', d: '#3b1c54', m: '#8f47c4', l: '#d182ff', h: '#f8e6ff' },
  veneno: { o: '#0b1a07', d: '#245218', m: '#5ab53c', l: '#a7f070', h: '#ecffd6' },
};

const STEEL: Pal5 = { o: OUT, d: '#3c4454', m: '#7d8798', l: '#c3ccd8', h: '#f4f8ff' };
const DARK_IRON: Pal5 = { o: OUT, d: '#2b2e35', m: '#565c68', l: '#9aa2ae', h: '#e0e6ee' };
const RUSTY: Pal5 = { o: OUT, d: '#4a3a30', m: '#857464', l: '#c4b6a2', h: '#efe6d6' };
const BONE: Pal5 = { o: OUT, d: '#6f665a', m: '#a89e8c', l: '#dcd3c2', h: '#fbf7ee' };
const STONE: Pal5 = { o: OUT, d: '#34302f', m: '#625d59', l: '#958e87', h: '#cfc8c0' };
const CRIMSON: Pal5 = { o: OUT, d: '#3a0d12', m: '#8c1c26', l: '#e04848', h: '#ffb070' };
const INFERNAL: Pal5 = { o: OUT, d: '#4a1218', m: '#9e2530', l: '#e05a5a', h: '#ffd0a0' };
const SPECTRAL: Pal5 = { o: OUT, d: '#1d4652', m: '#3fa9c4', l: '#8ef0ff', h: '#e8fdff' };
const CYAN_CRYSTAL: Pal5 = { o: OUT, d: '#1b4d6b', m: '#2ca7d8', l: '#7cf4ff', h: '#ffffff' };
const TOXIC_BLADE: Pal5 = { o: OUT, d: '#24461d', m: '#4f8f3a', l: '#a7f070', h: '#ecffd6' };
const GOLD = { d: '#7a5418', m: '#c98f2c', l: '#ffd770' };
const WOOD = { d: '#3b2414', m: '#6e4526', l: '#9c6b3e' };
const DARK_WOOD = { d: '#1f1420', m: '#3e2a3a', l: '#6a4a5e' };

// ============================================================
// GRADE DE PIXELS COM CONTORNO AUTOMÁTICO
// ============================================================

class PixelGrid {
  readonly cells: (string | null)[];

  constructor(
    readonly w: number,
    readonly h: number
  ) {
    this.cells = new Array(w * h).fill(null);
  }

  set(x: number, y: number, c: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.cells[iy * this.w + ix] = c;
  }

  has(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.cells[y * this.w + x] !== null;
  }

  rect(x: number, y: number, w: number, h: number, c: string): void {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) this.set(x + xx, y + yy, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    let guard = 0;
    while (guard++ < 400) {
      this.set(ix0, iy0, c);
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

  /** Esfera sombreada com luz vindo do canto superior esquerdo. */
  orb(cx: number, cy: number, r: number, p: Pal5): void {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (d > r + 0.35) continue;
        let c = p.m;
        if (d > r - 0.9) c = p.d;
        else if (x + y <= -r * 0.7) c = p.h;
        else if (x + y < 0) c = p.l;
        this.set(cx + x, cy + y, c);
      }
    }
  }

  outline(color = OUT): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.cells[y * this.w + x] !== null) continue;
        if (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1)) {
          add.push(y * this.w + x);
        }
      }
    }
    for (const i of add) this.cells[i] = color;
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const col = this.cells[y * this.w + x];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }
}

const WEAPON_CACHE = new Map<string, WeaponSprite>();
const FX_CACHE = new Map<string, FxSprite>();

function cachedWeapon(key: string, build: () => WeaponSprite): WeaponSprite {
  const hit = WEAPON_CACHE.get(key);
  if (hit) return hit;
  const s = build();
  WEAPON_CACHE.set(key, s);
  return s;
}

// ============================================================
// GERADORES DE ARMAS
// ============================================================

function genSword(
  reach: number,
  hw: number,
  blade: Pal5,
  accent: Pal5,
  tier: number,
  gripFrac = 0.17,
  serrated = false
): WeaponSprite {
  const len = reach + 3;
  const guardHalf = hw + 2;
  const H = guardHalf * 2 + 1;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const x0 = 1;
  const grip = Math.max(3, Math.round(len * gripFrac));

  // Pomo com gema elemental
  g.set(x0, cy - 1, accent.l);
  g.set(x0, cy, accent.m);
  g.set(x0, cy + 1, accent.d);
  g.set(x0 + 1, cy, accent.h);
  // Cabo enrolado em couro
  for (let x = x0 + 2; x < x0 + grip; x++) {
    g.set(x, cy, x % 2 === 0 ? WOOD.l : WOOD.m);
    if (hw >= 3) {
      g.set(x, cy - 1, WOOD.m);
      g.set(x, cy + 1, WOOD.d);
    }
  }
  // Guarda dourada em cruz com gema central
  const gx = x0 + grip;
  for (let y = cy - guardHalf; y <= cy + guardHalf; y++) {
    g.set(gx, y, y < cy ? GOLD.l : GOLD.m);
    g.set(gx + 1, y, GOLD.d);
  }
  g.set(gx, cy, accent.l);
  g.set(gx + 1, cy, accent.m);

  // Lâmina sombreada com fio elemental brilhante, sulco central e runas detalhadas
  const bx0 = gx + 2;
  const tipX = x0 + len - 1;
  for (let x = bx0; x <= tipX; x++) {
    const rem = tipX - x;
    const half = Math.min(hw, rem);
    for (let dy = -half; dy <= half; dy++) {
      if (serrated && dy === half && half > 0 && x % 2 === 0) continue;
      let c: string;
      if (dy === -half) c = tier >= 1 ? accent.h : accent.l;
      else if (dy === half) c = tier >= 2 ? accent.m : blade.d;
      else if (dy === 0) c = (x - bx0) % 3 === 1 && rem > hw + 1 ? accent.h : accent.l;
      else c = dy < 0 ? blade.l : blade.m;
      g.set(x, cy + dy, c);
    }
  }
  g.set(tipX, cy, accent.h);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genAxe(reach: number, headHalf: number, metal: Pal5, accent: Pal5, tier: number): WeaponSprite {
  const len = reach + 3;
  const H = headHalf * 2 + 1;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;

  // Cabo de madeira com faixas
  for (let x = 1; x <= tipX; x++) {
    g.set(x, cy, x % 5 === 0 ? WOOD.d : WOOD.m);
  }
  g.set(1, cy, GOLD.m);

  // Cabeça: lâmina em meia-lua com fio elemental brilhante e rebites dourados
  const headW = Math.max(6, Math.round(reach * 0.36));
  const hx0 = tipX - headW;
  for (let x = hx0; x <= tipX; x++) {
    const t = (x - hx0) / headW;
    const ext = Math.max(2, Math.round(headHalf * (0.48 + 0.52 * Math.sin(t * Math.PI))));
    for (let y = 1; y <= ext; y++) {
      let c = metal.m;
      if (y === ext) c = tier >= 1 ? accent.h : accent.l;
      else if (y === ext - 1) c = accent.m;
      else if (x === hx0 || x === tipX) c = metal.d;
      else if (y === 2 && x % 2 === 0) c = GOLD.l;
      g.set(x, cy + y, c);
    }
  }
  // Espigão traseiro ornamentado
  for (let x = hx0 + 1; x <= hx0 + 3; x++) {
    const e = x === hx0 + 2 ? 3 : 2;
    for (let y = 1; y <= e; y++) g.set(x, cy - y, y === e ? accent.l : metal.m);
  }
  // Soquete com gema brilhante
  g.set(hx0 + 2, cy, accent.h);
  g.set(hx0 + 3, cy, GOLD.l);
  g.set(tipX, cy, GOLD.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genHammer(reach: number, headHalf: number, metal: Pal5, accent: Pal5, tier: number): WeaponSprite {
  const len = reach + 3;
  const H = headHalf * 2 + 1;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;
  const headW = Math.max(6, Math.round(reach * 0.3));
  const hx0 = tipX - headW + 1;

  for (let x = 1; x < hx0; x++) g.set(x, cy, x % 4 === 0 ? WOOD.d : WOOD.m);
  for (let x = hx0; x <= tipX; x++) {
    for (let y = -headHalf; y <= headHalf; y++) {
      let c = metal.m;
      if (y === -headHalf) c = metal.l;
      else if (y === headHalf) c = metal.d;
      else if (x === tipX) c = metal.h;
      else if (x === hx0) c = GOLD.m;
      g.set(x, cy + y, c);
    }
  }
  // Runa elemental no centro
  const rx = Math.round((hx0 + tipX) / 2);
  g.set(rx, cy, tier >= 1 ? accent.h : accent.l);
  g.set(rx - 1, cy, accent.m);
  g.set(rx + 1, cy, accent.m);
  g.set(rx, cy - 1, accent.m);
  g.set(rx, cy + 1, accent.m);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genClaws(reach: number, claw: Pal5, metal: Pal5): WeaponSprite {
  const len = reach + 3;
  const H = 9;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;
  g.rect(1, cy - 4, 3, 9, metal.m);
  for (let y = -4; y <= 4; y++) g.set(1, cy + y, metal.d);
  g.set(2, cy - 4, metal.l);
  for (const off of [-3, 0, 3]) {
    for (let x = 4; x <= tipX; x++) {
      const bend = x > tipX - 4 ? 1 : 0;
      g.set(x, cy + off + bend, x >= tipX - 1 ? claw.h : x % 3 === 0 ? claw.m : claw.l);
    }
  }
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genBow(reach: number, wood: { d: string; m: string; l: string }, accent: Pal5, tier: number, crossbow = false): WeaponSprite {
  const len = reach + 3;
  const hh = 7;
  const H = hh * 2 + 1;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;

  if (crossbow) {
    // Coronha + arco reto perpendicular
    for (let x = 1; x <= Math.round(len * 0.62); x++) {
      g.set(x, cy, wood.m);
      g.set(x, cy + 1, wood.d);
    }
    const lx = Math.round(len * 0.55);
    for (let y = -hh; y <= hh; y++) {
      const bx = lx - Math.round(Math.abs(y) * 0.25);
      g.set(bx, cy + y, Math.abs(y) >= hh - 1 ? GOLD.l : STEEL.m);
    }
    for (let y = -hh + 1; y <= hh - 1; y++) g.set(lx - 3 - Math.round(Math.abs(y) * 0.1), cy + y, '#e6dfd3');
  } else {
    // Arco recurvo de madeira com pontas douradas
    for (let y = -hh; y <= hh; y++) {
      const bx = 3 + Math.round(5 * (1 - (y * y) / (hh * hh)));
      const tipLimb = Math.abs(y) >= hh - 1;
      g.set(bx, cy + y, tipLimb ? GOLD.l : wood.m);
      if (!tipLimb) g.set(bx - 1, cy + y, wood.l);
    }
    for (let y = -hh + 2; y <= hh - 2; y++) {
      if (!g.has(3, cy + y)) g.set(3, cy + y, '#e6dfd3');
    }
  }

  // Flecha encaixada com ponta metálica e penas elementais
  for (let x = 2; x <= tipX - 4; x++) g.set(x, cy, WOOD.l);
  for (let x = 2; x <= 4; x++) {
    g.set(x, cy - 1, accent.m);
    g.set(x, cy + 1, accent.d);
  }
  g.set(2, cy - 2, accent.l);
  g.set(2, cy + 2, accent.m);
  for (let x = tipX - 4; x <= tipX; x++) {
    const half = Math.min(2, Math.floor((tipX - x + 1) / 2));
    for (let dy = -half; dy <= half; dy++) {
      g.set(x, cy + dy, dy === 0 ? (tier >= 2 ? accent.h : STEEL.h) : dy < 0 ? STEEL.l : STEEL.m);
    }
  }
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genStaff(
  reach: number,
  shaft: { d: string; m: string; l: string },
  orb: Pal5,
  tier: number,
  orbR = 3
): WeaponSprite {
  const len = reach + 3;
  const H = orbR * 2 + 5;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;
  const ocx = tipX - orbR;

  for (let x = 1; x <= ocx - orbR - 1; x++) {
    g.set(x, cy, x % 5 === 0 ? shaft.d : x % 2 === 0 ? shaft.l : shaft.m);
  }
  // Garras douradas segurando o orbe
  const px0 = ocx - orbR - 1;
  g.set(px0, cy - 1, GOLD.m);
  g.set(px0, cy + 1, GOLD.m);
  g.set(px0 + 1, cy - orbR - 1, GOLD.l);
  g.set(px0 + 1, cy + orbR + 1, GOLD.d);
  g.set(px0, cy - orbR, GOLD.m);
  g.set(px0, cy + orbR, GOLD.m);
  g.orb(ocx, cy, orbR, orb);
  if (tier >= 1) g.set(ocx + 1, cy - orbR - 1, '#ffffff');
  if (tier >= 2) g.set(ocx - 1, cy + orbR + 1, orb.h);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genShield(span: number, metal: Pal5, accent: Pal5, tier: number): WeaponSprite {
  const H = span * 2 + 1;
  const W = 6;
  const g = new PixelGrid(W + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  for (let y = -span; y <= span; y++) {
    const back = Math.round(2.4 * ((y * y) / (span * span)));
    const xf = W - back;
    for (let x = xf - 2; x <= xf; x++) {
      let c = metal.m;
      if (x === xf) c = y < 0 ? GOLD.l : GOLD.m;
      else if (x === xf - 2) c = metal.d;
      else if (y < 0) c = metal.l;
      g.set(x, cy + y, c);
    }
  }
  // Emblema elemental
  for (let y = -2; y <= 2; y++) g.set(W - 1, cy + y, Math.abs(y) <= 1 ? accent.l : accent.m);
  g.set(W - 1, cy, tier >= 1 ? accent.h : accent.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX: W - 1, cy };
}

function genScythe(reach: number, shaft: { d: string; m: string; l: string }, blade: Pal5, tier: number): WeaponSprite {
  const len = reach + 3;
  const bl = Math.max(7, Math.round(reach * 0.45));
  const H = (bl + 2) * 2 + 1;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;
  for (let x = 1; x <= tipX; x++) g.set(x, cy, x % 4 === 0 ? shaft.d : shaft.m);
  // Lâmina curva para trás no lado +Y
  for (let k = 0; k <= bl; k++) {
    const t = k / bl;
    const x = tipX - Math.round(bl * 0.85 * t * t);
    const y = cy + 1 + Math.round(bl * 0.8 * t);
    const th = k < bl * 0.6 ? 3 : k < bl * 0.85 ? 2 : 1;
    for (let i = 0; i < th; i++) {
      g.set(x - i, y, i === 0 ? (tier >= 2 ? blade.h : blade.l) : i === 1 ? blade.m : blade.d);
    }
  }
  g.set(tipX, cy, GOLD.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genTrident(reach: number, metal: Pal5, accent: Pal5, prong: { d: string; m: string; l: string }): WeaponSprite {
  const len = reach + 3;
  const H = 9;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;
  for (let x = 1; x <= tipX - 6; x++) g.set(x, cy, x % 3 === 0 ? metal.d : metal.m);
  for (let y = -3; y <= 3; y++) g.set(tipX - 6, cy + y, prong.m);
  g.set(tipX - 7, cy, accent.l);
  for (const off of [-3, 0, 3]) {
    const end = off === 0 ? tipX : tipX - 1;
    for (let x = tipX - 5; x <= end; x++) g.set(x, cy + off, x >= end - 1 ? prong.l : prong.m);
  }
  g.set(tipX - 1, cy - 1, prong.l);
  g.set(tipX - 1, cy + 1, prong.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genThorn(reach: number, p: Pal5, faceted = false): WeaponSprite {
  const len = reach + 3;
  const H = 7;
  const g = new PixelGrid(len + 2, H + 2);
  const cy = Math.floor((H + 2) / 2);
  const tipX = len;
  for (let x = 1; x <= tipX; x++) {
    const t = (x - 1) / (tipX - 1);
    const half = faceted ? Math.round(3 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) : Math.round(3 * (1 - t));
    for (let dy = -half; dy <= half; dy++) {
      let c = p.m;
      if (dy === 0) c = p.h;
      else if (dy < 0) c = p.l;
      else if (dy === half) c = p.d;
      g.set(x, cy + dy, c);
    }
  }
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

// ============================================================
// API PÚBLICA: SPRITES DE ARMAS
// ============================================================

export type HeroWeaponSpriteKind =
  | 'sword'
  | 'greatsword'
  | 'sabre'
  | 'offsword'
  | 'axe'
  | 'club'
  | 'halberd'
  | 'dagger'
  | 'katana'
  | 'toxic_dagger'
  | 'claws'
  | 'bow'
  | 'crossbow'
  | 'pistol'
  | 'staff'
  | 'scepter'
  | 'relic_staff'
  | 'grimoire'
  | 'shield'
  | 'quiver'
  | 'scope'
  | 'vial';

function genSabre(reach: number, metal: Pal5, accent: Pal5, tier: number): WeaponSprite {
  const len = reach + 3;
  const g = new PixelGrid(len + 2, 13);
  const cy = 6;
  const tipX = len;
  const grip = Math.max(4, Math.round(len * 0.2));
  g.set(1, cy, accent.h);
  for (let x = 2; x < 2 + grip; x++) g.set(x, cy, x % 2 === 0 ? WOOD.l : WOOD.d);
  const gx = 2 + grip;
  // Guarda curva dourada
  for (let dy = -3; dy <= 3; dy++) g.set(gx, cy + dy, dy === 0 ? accent.h : GOLD.l);
  g.set(gx - 1, cy + 3, GOLD.m);
  g.set(gx - 2, cy + 2, GOLD.d);
  // Lâmina curva larga de sabre com fio elemental
  for (let x = gx + 1; x <= tipX; x++) {
    const t = (x - gx) / Math.max(1, tipX - gx);
    const curve = t > 0.72 ? -2 : t > 0.42 ? -1 : 0;
    const wide = t > 0.3 && t < 0.85 ? 2 : 1;
    g.set(x, cy + curve - 1, tier >= 1 ? accent.h : accent.l);
    g.set(x, cy + curve, metal.h);
    if (wide >= 2) g.set(x, cy + curve + 1, metal.m);
    if (x % 4 === 0 && t < 0.8) g.set(x, cy + curve, accent.l);
  }
  g.set(tipX, cy - 2, accent.h);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genHalberd(reach: number, metal: Pal5, accent: Pal5, tier: number): WeaponSprite {
  const len = reach + 4;
  const g = new PixelGrid(len + 2, 17);
  const cy = 8;
  const tipX = len;
  // Haste longa com anéis dourados
  for (let x = 1; x <= tipX - 5; x++) {
    g.set(x, cy, x % 6 === 0 ? GOLD.l : x % 2 === 0 ? WOOD.m : WOOD.d);
  }
  // Ponta de lança perfurante no extremo
  for (let x = tipX - 6; x <= tipX; x++) {
    const rem = tipX - x;
    const hw = Math.min(2, Math.floor(rem / 2));
    for (let dy = -hw; dy <= hw; dy++) {
      g.set(x, cy + dy, dy === 0 ? accent.h : metal.l);
    }
  }
  // Lâmina de machado em meia-lua + gancho traseiro
  const hx0 = tipX - 13;
  for (let x = hx0; x <= tipX - 5; x++) {
    const t = (x - hx0) / 8;
    const ext = Math.max(2, Math.round(6 * Math.sin(t * Math.PI)));
    for (let y = 1; y <= ext; y++) {
      g.set(x, cy + y, y === ext ? (tier >= 1 ? accent.h : accent.l) : y === ext - 1 ? accent.m : metal.m);
    }
  }
  g.set(hx0 + 3, cy - 1, metal.l);
  g.set(hx0 + 2, cy - 2, accent.l);
  g.set(hx0 + 1, cy - 3, accent.h);
  g.set(hx0 + 4, cy, GOLD.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genGrimoireSprite(accent: Pal5, tier: number): WeaponSprite {
  const g = new PixelGrid(13, 13);
  const cy = 6;
  g.rect(2, 2, 9, 9, accent.d);
  g.rect(3, 3, 7, 7, accent.m);
  g.rect(4, 4, 2, 5, '#fff6df');
  g.rect(7, 4, 2, 5, '#fff6df');
  g.set(6, 3, GOLD.l);
  g.set(6, 6, tier >= 1 ? '#ffffff' : accent.h);
  g.set(6, 9, GOLD.l);
  g.set(2, 2, GOLD.l);
  g.set(10, 2, GOLD.l);
  g.set(2, 10, GOLD.l);
  g.set(10, 10, GOLD.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX: 10, cy };
}

function genQuiverSprite(accent: Pal5): WeaponSprite {
  const g = new PixelGrid(11, 13);
  g.rect(3, 5, 5, 6, WOOD.m);
  g.rect(4, 6, 3, 4, WOOD.l);
  g.rect(3, 5, 5, 1, GOLD.l);
  g.set(3, 3, accent.h);
  g.set(4, 4, '#ffffff');
  g.set(5, 2, accent.l);
  g.set(5, 4, '#ffffff');
  g.set(7, 3, accent.h);
  g.set(6, 4, '#ffffff');
  g.outline();
  return { canvas: g.toCanvas(), tipX: 8, cy: 6 };
}

function genScopeSprite(accent: Pal5): WeaponSprite {
  const g = new PixelGrid(11, 11);
  g.orb(5, 5, 3, accent);
  g.set(5, 1, GOLD.l);
  g.set(5, 9, GOLD.l);
  g.set(1, 5, GOLD.l);
  g.set(9, 5, GOLD.l);
  g.set(5, 5, '#ffffff');
  g.outline();
  return { canvas: g.toCanvas(), tipX: 9, cy: 5 };
}

function genVialSprite(accent: Pal5): WeaponSprite {
  const g = new PixelGrid(11, 13);
  g.rect(4, 2, 3, 2, WOOD.l);
  g.rect(4, 4, 3, 1, STEEL.l);
  g.orb(5, 8, 3, accent);
  g.set(4, 7, '#ffffff');
  g.outline();
  return { canvas: g.toCanvas(), tipX: 8, cy: 6 };
}

function genKatana(reach: number, metal: Pal5, accent: Pal5, tier: number): WeaponSprite {
  const len = reach + 3;
  const g = new PixelGrid(len + 2, 11);
  const cy = 5;
  const tipX = len;
  const grip = Math.max(4, Math.round(len * 0.22));
  for (let x = 1; x < 1 + grip; x++) {
    g.set(x, cy, x % 2 === 0 ? '#1b1420' : accent.m);
  }
  const gx = 1 + grip;
  g.rect(gx, cy - 2, 2, 5, GOLD.l);
  g.set(gx, cy, accent.h);
  for (let x = gx + 2; x <= tipX; x++) {
    const t = (x - gx) / Math.max(1, tipX - gx);
    const curve = t > 0.55 ? -1 : 0;
    g.set(x, cy + curve, x % 3 === 0 || tier >= 1 ? accent.l : metal.h);
    g.set(x, cy + curve + 1, metal.m);
  }
  g.set(tipX, cy - 1, accent.h);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genClub(reach: number, acc: Pal5, tier: number): WeaponSprite {
  const len = reach + 3;
  const g = new PixelGrid(len + 2, 15);
  const cy = 7;
  const tipX = len;
  for (let x = 1; x <= tipX - 5; x++) {
    g.set(x, cy, x % 3 === 0 ? WOOD.l : WOOD.m);
  }
  const hx = tipX - 4;
  g.orb(hx, cy, 4, DARK_IRON);
  g.set(hx + 3, cy, acc.h);
  g.set(hx, cy - 4, acc.l);
  g.set(hx, cy + 4, acc.l);
  if (tier >= 1) {
    g.set(hx + 2, cy - 3, GOLD.l);
    g.set(hx + 2, cy + 3, GOLD.l);
  }
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

function genPistol(reach: number, acc: Pal5, tier: number): WeaponSprite {
  const len = Math.max(14, reach);
  const g = new PixelGrid(len + 3, 11);
  const cy = 5;
  const tipX = len + 1;
  g.rect(2, cy + 1, 3, 3, WOOD.m);
  g.rect(4, cy - 1, len - 3, 3, DARK_IRON.m);
  g.rect(5, cy - 1, len - 5, 1, tier >= 1 ? GOLD.l : STEEL.l);
  g.set(tipX - 1, cy, acc.h);
  g.set(tipX - 3, cy, acc.l);
  g.outline();
  return { canvas: g.toCanvas(), tipX, cy };
}

export function getHeroWeaponSprite(kind: HeroWeaponSpriteKind, reach: number, element: ElementId, tier: number): WeaponSprite {
  const r = Math.max(6, Math.round(reach));
  const acc = ELEMENT_ACCENT[element];
  const key = `hero|${kind}|${r}|${element}|${tier}`;
  return cachedWeapon(key, () => {
    switch (kind) {
      case 'sword':
        return genSword(r, 2, { ...STEEL, h: acc.h }, acc, tier);
      case 'greatsword':
        return genSword(r, 4, { ...STEEL, h: acc.h }, acc, Math.max(1, tier), 0.16, true);
      case 'sabre':
        return genSabre(r, STEEL, acc, Math.max(1, tier));
      case 'offsword':
        return genSword(r, 2, { ...STEEL, h: acc.h }, acc, tier, 0.15);
      case 'axe':
        return genAxe(r, 6, STEEL, acc, tier);
      case 'club':
        return genClub(r, acc, tier);
      case 'halberd':
        return genHalberd(r, STEEL, acc, Math.max(1, tier));
      case 'dagger':
        return genSword(r, 1, { ...STEEL, h: acc.h }, acc, tier, 0.2);
      case 'katana':
        return genKatana(r, DARK_IRON, acc, Math.max(1, tier));
      case 'toxic_dagger':
        return genSword(r, 1, TOXIC_BLADE, ELEMENT_ACCENT.veneno, Math.max(1, tier), 0.2);
      case 'claws':
        return genClaws(r, { ...STEEL, l: acc.l, h: acc.h }, DARK_IRON);
      case 'bow':
        return genBow(r, WOOD, acc, tier);
      case 'crossbow':
        return genBow(r, WOOD, acc, tier, true);
      case 'pistol':
        return genPistol(r, acc, tier);
      case 'scepter':
        return genStaff(r, GOLD, acc, Math.max(1, tier), 3);
      case 'relic_staff':
        return genStaff(r, DARK_WOOD, acc, Math.max(1, tier), 4);
      case 'grimoire':
        return genGrimoireSprite(acc, tier);
      case 'shield':
        return genShield(r, STEEL, acc, Math.max(1, tier));
      case 'quiver':
        return genQuiverSprite(acc);
      case 'scope':
        return genScopeSprite(acc);
      case 'vial':
        return genVialSprite(acc);
      case 'staff':
      default:
        return genStaff(r, WOOD, acc, tier, 3);
    }
  });
}

export function getMobWeaponSprite(kind: MobWeaponKind, reach: number, element: ElementId, tier: number): WeaponSprite {
  const r = Math.max(6, Math.round(reach));
  const acc = ELEMENT_ACCENT[element];
  const key = `mob|${kind}|${r}|${element}|${tier}`;
  return cachedWeapon(key, () => {
    switch (kind) {
      case 'dagger':
        return genSword(r, 1, RUSTY, acc, 0, 0.22);
      case 'axe':
        return genAxe(r, tier >= 2 ? 7 : 5, tier >= 2 ? STEEL : DARK_IRON, acc, tier);
      case 'claws':
        return genClaws(r, BONE, DARK_IRON);
      case 'hammer':
        return genHammer(r, 5, STONE, acc, tier);
      case 'spike':
        return genThorn(r, acc);
      case 'crystal':
        return genThorn(r, CYAN_CRYSTAL, true);
      case 'bow':
        return genBow(r, { d: '#5e5446', m: '#a89e8c', l: '#dcd3c2' }, acc, 0);
      case 'staff':
        return genStaff(r, DARK_WOOD, acc, tier, 3);
      case 'trident':
        return genTrident(r, INFERNAL, acc, tier >= 2 ? GOLD : { d: '#5e1420', m: '#b82532', l: '#ff8a6a' });
      case 'scythe':
        return genScythe(r, DARK_WOOD, SPECTRAL, tier);
      case 'greatsword':
      default:
        return genSword(r, 3, CRIMSON, ELEMENT_ACCENT.fogo, 2, 0.16, true);
    }
  });
}

/** Sprite pequeno usado nas lâminas orbitais das skills. */
export function getOrbitSprite(style: 'sword' | 'dagger' | 'rune', element: ElementId): WeaponSprite {
  if (style === 'rune') return cachedWeapon(`orb|rune|${element}`, () => genThorn(8, ELEMENT_ACCENT[element], true));
  if (style === 'dagger') return getHeroWeaponSprite('dagger', 9, element, 1);
  return getHeroWeaponSprite('offsword', 12, element, 1);
}

/**
 * Desenha um canvas rotacionado colocando o ponto (ox, oy) do sprite em (x, y) do mundo.
 */
export function blitRotated(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  angle: number,
  ox: number,
  oy: number,
  flipY = 1,
  alpha = 1,
  scale = 1
): void {
  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  if (scale !== 1 || flipY < 0) ctx.scale(scale, scale * flipY);
  ctx.drawImage(canvas, -ox, -oy);
  ctx.restore();
}

/**
 * Desenha uma arma presa ao corpo (cx, cy) girando em `angle`, com a ponta em `outerR`.
 */
export function drawWeaponOnBody(
  ctx: CanvasRenderingContext2D,
  sprite: WeaponSprite,
  cx: number,
  cy: number,
  angle: number,
  outerR: number,
  flipY = 1,
  alpha = 1
): void {
  blitRotated(
    ctx,
    sprite.canvas,
    cx + Math.cos(angle) * outerR,
    cy + Math.sin(angle) * outerR,
    angle,
    sprite.tipX,
    sprite.cy,
    flipY,
    alpha
  );
}

// ============================================================
// SPRITES DE PROJÉTEIS / SKILLS (orientados para +X)
// ============================================================

export type ProjectileSpriteStyle =
  | 'fireball'
  | 'plasma_orb'
  | 'water_wave'
  | 'ice_shard'
  | 'rock_lance'
  | 'crystal_shard'
  | 'wind_blade'
  | 'solar_bolt'
  | 'void_orb'
  | 'singularity'
  | 'acid_glob'
  | 'spore_pod';

const PLASMA: Pal5 = { o: '#3b0926', d: '#c22962', m: '#ff5277', l: '#ffcd75', h: '#ffffff' };
const VOID: Pal5 = { o: OUT, d: '#160a21', m: '#4a235a', l: '#d16ba5', h: '#ffd4f0' };

function hash(a: number, b: number): number {
  return ((a * 73856093) ^ (b * 19349663)) >>> 0;
}

function genProjectile(style: ProjectileSpriteStyle, p: Pal5, frame: number): FxSprite {
  switch (style) {
    case 'fireball':
    case 'plasma_orb': {
      const pal = style === 'plasma_orb' ? PLASMA : p;
      const r = style === 'plasma_orb' ? 5 : 4;
      const W = r * 2 + 11;
      const H = r * 2 + 3;
      const g = new PixelGrid(W + 2, H + 2);
      const cy = Math.floor((H + 2) / 2);
      const hx = W - r;
      // Cauda flamejante cintilante
      for (let x = 1; x < hx; x++) {
        const t = x / hx;
        let half = Math.round(r * t * 0.95);
        if (hash(x, frame) % 3 === 0) half = Math.max(0, half - 1);
        for (let dy = -half; dy <= half; dy++) {
          const edge = Math.abs(dy) === half;
          g.set(x, cy + dy, t > 0.66 ? (edge ? pal.m : pal.l) : t > 0.33 ? (edge ? pal.d : pal.m) : pal.d);
        }
      }
      g.orb(hx, cy, r, { ...pal, d: pal.m, m: pal.l, l: pal.h, h: '#ffffff' });
      g.outline(pal.o);
      return { canvas: g.toCanvas(), cx: hx, cy };
    }
    case 'water_wave': {
      const W = 8;
      const H = 17;
      const g = new PixelGrid(W + 2, H + 2);
      const cy = Math.floor((H + 2) / 2);
      for (let y = -8; y <= 8; y++) {
        const xf = 6 - Math.round(0.08 * y * y) + (frame && Math.abs(y) % 4 === 0 ? 1 : 0);
        g.set(xf, cy + y, p.h);
        g.set(xf - 1, cy + y, p.l);
        if (Math.abs(y) < 7) g.set(xf - 2, cy + y, p.m);
      }
      g.outline(p.o);
      return { canvas: g.toCanvas(), cx: 4, cy };
    }
    case 'ice_shard': {
      const W = 14;
      const g = new PixelGrid(W + 2, 7);
      const cy = 3;
      for (let x = 1; x <= W; x++) {
        const t = x / W;
        const half = Math.round(2.3 * Math.sin(Math.pow(t, 0.75) * Math.PI));
        for (let dy = -half; dy <= half; dy++) {
          g.set(x, cy + dy, dy === 0 ? '#ffffff' : dy < 0 ? '#9ff5ff' : '#3aa6d8');
        }
      }
      if (frame) g.set(4, cy - 2, '#ffffff');
      g.outline('#0c2a44');
      return { canvas: g.toCanvas(), cx: 9, cy };
    }
    case 'rock_lance': {
      const W = 13;
      const g = new PixelGrid(W + 2, 9);
      const cy = 4;
      const rock = ELEMENT_ACCENT.terra;
      for (let x = 1; x <= W; x++) {
        const half = x < 9 ? 2 + (x % 3 === 0 ? 1 : 0) : Math.max(0, W - x);
        for (let dy = -half; dy <= half; dy++) g.set(x, cy + dy, dy < 0 ? rock.l : dy === 0 ? rock.m : rock.d);
      }
      g.set(W - 2, cy - 1, rock.h);
      g.outline();
      return { canvas: g.toCanvas(), cx: 8, cy };
    }
    case 'crystal_shard': {
      // Flecha elemental (Atirador / Esqueleto)
      const W = 15;
      const g = new PixelGrid(W + 2, 7);
      const cy = 3;
      for (let x = 1; x <= W - 4; x++) g.set(x, cy, WOOD.l);
      for (let x = 1; x <= 3; x++) {
        g.set(x, cy - 1, p.l);
        g.set(x, cy + 1, p.m);
      }
      g.set(1, cy - 2, p.h);
      g.set(1, cy + 2, p.l);
      for (let x = W - 4; x <= W; x++) {
        const half = Math.min(2, Math.floor((W - x + 1) / 2));
        for (let dy = -half; dy <= half; dy++) g.set(x, cy + dy, dy === 0 ? p.h : dy < 0 ? STEEL.l : STEEL.m);
      }
      g.outline();
      return { canvas: g.toCanvas(), cx: 11, cy };
    }
    case 'wind_blade': {
      const S = 13;
      const g = new PixelGrid(S + 2, S + 2);
      const c = Math.floor((S + 2) / 2);
      for (let a = -1.25; a <= 1.25; a += 0.08) {
        g.set(c + Math.cos(a) * 5.5, c + Math.sin(a) * 5.5, Math.abs(a) > 1.05 ? p.h : p.l);
        if (Math.abs(a) < 0.95) g.set(c + Math.cos(a) * 4.3, c + Math.sin(a) * 4.3, p.m);
      }
      g.outline(p.o);
      return { canvas: g.toCanvas(), cx: c, cy: c };
    }
    case 'solar_bolt': {
      const W = 15;
      const g = new PixelGrid(W + 2, 7);
      const cy = 3;
      for (let x = 1; x <= W; x++) {
        const half = x > W - 3 ? 0 : x > 3 ? 1 : 0;
        for (let dy = -half; dy <= half; dy++) g.set(x, cy + dy, dy === 0 ? '#ffffff' : p.l);
      }
      g.set(W - 4, cy - 2, frame ? '#ffffff' : p.h);
      g.set(W - 4, cy + 2, frame ? p.h : '#ffffff');
      g.outline(p.d);
      return { canvas: g.toCanvas(), cx: 10, cy };
    }
    case 'void_orb':
    case 'singularity': {
      const r = style === 'singularity' ? 6 : 4;
      const S = r * 2 + 5;
      const g = new PixelGrid(S + 2, S + 2);
      const c = Math.floor((S + 2) / 2);
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          const d = Math.sqrt(x * x + y * y);
          if (d > r + 0.35) continue;
          g.set(c + x, c + y, d > r - 1 ? VOID.l : d > r - 2.2 ? VOID.m : '#090512');
        }
      }
      const orbit = style === 'singularity' ? 6 : 4;
      for (let i = 0; i < orbit; i++) {
        const a = (Math.PI * 2 * i) / orbit + frame * 0.5;
        g.set(c + Math.cos(a) * (r + 2), c + Math.sin(a) * (r + 2), i % 2 === 0 ? VOID.h : VOID.l);
      }
      g.set(c - 1, c - 1, VOID.h);
      g.outline();
      return { canvas: g.toCanvas(), cx: c, cy: c };
    }
    case 'acid_glob':
    case 'spore_pod': {
      const pal = ELEMENT_ACCENT.veneno;
      const W = 13;
      const H = 9;
      const g = new PixelGrid(W + 2, H + 2);
      const cy = Math.floor((H + 2) / 2);
      const hx = W - 4;
      if (style === 'acid_glob') {
        g.orb(hx, cy, 3, pal);
        g.set(hx - 5, cy + (frame ? 1 : 0), pal.l);
        g.set(hx - 7, cy - (frame ? 0 : 1), pal.m);
        g.set(hx - 4, cy - 2, pal.m);
      } else {
        for (let y = -3; y <= 3; y++) {
          for (let x = -4; x <= 4; x++) {
            if ((x * x) / 16 + (y * y) / 9 > 1.05) continue;
            g.set(hx + x, cy + y, y < 0 ? pal.l : pal.m);
          }
        }
        g.set(hx - 1, cy - 1, '#f6757a');
        g.set(hx + 2, cy + 1, '#f6757a');
        g.set(hx + 1, cy - 2, pal.h);
      }
      g.outline(pal.o);
      return { canvas: g.toCanvas(), cx: hx, cy };
    }
  }
}

export function getProjectileSprite(style: ProjectileSpriteStyle, element: ElementId, frame: number): FxSprite {
  const f = frame % 2;
  const key = `${style}|${element}|${f}`;
  const hit = FX_CACHE.get(key);
  if (hit) return hit;
  const s = genProjectile(style, ELEMENT_ACCENT[element], f);
  FX_CACHE.set(key, s);
  return s;
}

/**
 * ASSETS DE ANIMAÇÃO EXCLUSIVOS DE SINERGIA (2 QUADROS · PIXEL ART BICOLOR!)
 * Fundem as paletas de ambos os elementos da sinergia em sprites animados distintos.
 */
function genSynergyProjectile(fx: SynergyFxStyle, p1: Pal5, p2: Pal5, frame: number): FxSprite {
  switch (fx) {
    case 'steam_crest': {
      const S = 17;
      const g = new PixelGrid(S, S);
      const c = 8;
      for (let a = -1.35; a <= 1.35; a += 0.08) {
        const r1 = 6.2;
        const r2 = 4.6;
        g.set(c + Math.cos(a) * r1, c + Math.sin(a) * r1, Math.abs(a) < 0.7 ? p1.h : p1.l);
        g.set(c + Math.cos(a) * r2, c + Math.sin(a) * r2, a < 0 ? p2.l : p2.m);
      }
      g.orb(c + 2, c, 2, frame ? p2 : p1);
      g.set(c - 4, c + (frame ? -2 : 2), p2.h);
      g.set(c - 5, c + (frame ? 2 : -2), p1.l);
      g.outline(p1.o);
      return { canvas: g.toCanvas(), cx: c + 1, cy: c };
    }
    case 'magma_core': {
      const W = 19;
      const H = 15;
      const g = new PixelGrid(W, H);
      const cy = 7;
      const hx = 12;
      g.orb(hx, cy, 4, p1);
      // Fissuras brilhantes do segundo elemento
      g.line(hx - 2, cy - 2, hx + 2, cy + 2, p2.h);
      g.line(hx - 1, cy + 2, hx + 2, cy - 1, p2.l);
      // Cauda vulcânica flamejante alternada
      for (let x = 2; x <= hx - 4; x++) {
        const wave = Math.round(Math.sin(x * 0.9 + frame * 3.1) * 1.6);
        g.set(x, cy + wave, x % 2 === 0 ? p1.l : p2.l);
        if (x > 4) g.set(x, cy - wave, p1.m);
      }
      g.set(hx + 4, cy + (frame ? -2 : 2), p2.h);
      g.outline(p1.o);
      return { canvas: g.toCanvas(), cx: hx, cy };
    }
    case 'plasma_spear': {
      const W = 21;
      const H = 11;
      const g = new PixelGrid(W, H);
      const cy = 5;
      for (let x = 2; x <= 18; x++) {
        const half = x >= 16 ? 18 - x : x >= 12 ? 2 : 1;
        for (let dy = -half; dy <= half; dy++) {
          const c = dy === 0 ? '#ffffff' : Math.abs(dy) === 1 ? p1.l : p2.m;
          g.set(x, cy + dy, c);
        }
      }
      // Arcos elétricos do 2º elemento ao longo da haste
      g.set(6, cy + (frame ? -3 : 3), p2.h);
      g.set(11, cy + (frame ? 3 : -3), p2.l);
      g.set(14, cy + (frame ? -3 : 3), p1.h);
      g.outline(p1.o);
      return { canvas: g.toCanvas(), cx: 14, cy };
    }
    case 'frost_star': {
      const S = 17;
      const g = new PixelGrid(S, S);
      const c = 8;
      // Estrela cristalina de 4 pontas + diagonais no segundo elemento
      for (let d = -6; d <= 6; d++) {
        g.set(c + d, c, Math.abs(d) <= 2 ? '#ffffff' : p1.l);
        g.set(c, c + d, Math.abs(d) <= 2 ? '#ffffff' : p1.l);
      }
      const diag = frame ? 4 : 3;
      for (let d = -diag; d <= diag; d++) {
        if (d === 0) continue;
        g.set(c + d, c + d, p2.l);
        g.set(c + d, c - d, p2.m);
      }
      g.set(c, c, p2.h);
      g.outline(p1.o);
      return { canvas: g.toCanvas(), cx: c, cy: c };
    }
    case 'eclipse_crescent': {
      const S = 17;
      const g = new PixelGrid(S, S);
      const c = 8;
      for (let a = -1.5; a <= 1.5; a += 0.07) {
        g.set(c + Math.cos(a) * 6.4, c + Math.sin(a) * 6.4, p2.h);
        g.set(c + Math.cos(a) * 5.2, c + Math.sin(a) * 5.2, p1.l);
        if (Math.abs(a) < 1.1) {
          g.set(c + Math.cos(a) * 3.9, c + Math.sin(a) * 3.9, p1.d);
        }
      }
      g.set(c + 1, c + (frame ? -2 : 2), p2.l);
      g.set(c + 2, c, '#ffffff');
      g.outline(p1.o);
      return { canvas: g.toCanvas(), cx: c + 1, cy: c };
    }
    case 'toxic_vortex':
    default: {
      const S = 17;
      const g = new PixelGrid(S, S);
      const c = 8;
      g.orb(c, c, 3, p1);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + frame * 0.52;
        const r = i % 2 === 0 ? 5.6 : 4.6;
        g.set(c + Math.cos(a) * r, c + Math.sin(a) * r, i % 2 === 0 ? p2.h : p2.l);
        g.set(c + Math.cos(a - 0.35) * (r - 1), c + Math.sin(a - 0.35) * (r - 1), p1.m);
      }
      g.set(c, c, '#ffffff');
      g.outline(p1.o);
      return { canvas: g.toCanvas(), cx: c, cy: c };
    }
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function pal5FromHex(hex: string): Pal5 {
  const [r, g, b] = hexToRgb(hex);
  return {
    o: rgbToHex(r * 0.22, g * 0.2, b * 0.22),
    d: rgbToHex(r * 0.52, g * 0.48, b * 0.52),
    m: rgbToHex(r * 0.86, g * 0.82, b * 0.86),
    l: hex,
    h: rgbToHex(r + (255 - r) * 0.68, g + (255 - g) * 0.68, b + (255 - b) * 0.68),
  };
}

export function getSynergyProjectileSprite(
  fx: SynergyFxStyle,
  primaryEl: ElementId,
  secondaryEl: ElementId,
  frame: number,
  color1?: string,
  color2?: string
): FxSprite {
  const f = frame % 2;
  const key = `synfx|${fx}|${color1 ?? primaryEl}|${color2 ?? secondaryEl}|${f}`;
  const hit = FX_CACHE.get(key);
  if (hit) return hit;
  const p1 = color1 ? pal5FromHex(color1) : ELEMENT_ACCENT[primaryEl];
  const p2 = color2 ? pal5FromHex(color2) : ELEMENT_ACCENT[secondaryEl];
  const s = genSynergyProjectile(fx, p1, p2, f);
  FX_CACHE.set(key, s);
  return s;
}

// ============================================================
// FAÍSCAS DE IMPACTO (4 quadros, desenhadas direto em pixels)
// ============================================================

export type ImpactKind = 'hit' | 'crit' | 'clash' | 'burst' | 'block';

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, c: string, s = 1): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), s, s);
}

export function drawImpactSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: ImpactKind,
  color: string,
  color2: string,
  t: number
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const f = Math.min(3, Math.floor(t * 4));
  ctx.save();

  if (kind === 'clash' || kind === 'block') {
    const c1 = kind === 'block' ? color : '#ffe07d';
    if (f === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix - 6, iy, 13, 1);
      ctx.fillRect(ix, iy - 6, 1, 13);
      ctx.fillStyle = c1;
      ctx.fillRect(ix - 1, iy - 1, 3, 3);
      for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) dot(ctx, ix + dx, iy + dy, c1);
    } else if (f === 1) {
      ctx.fillStyle = c1;
      ctx.fillRect(ix - 8, iy, 17, 1);
      ctx.fillRect(ix, iy - 8, 1, 17);
      dot(ctx, ix, iy, '#ffffff');
      for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) dot(ctx, ix + dx, iy + dy, '#ffffff');
    } else {
      ctx.globalAlpha = f === 2 ? 0.9 : 0.45;
      const r = f === 2 ? 7 : 9;
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + 0.39;
        dot(ctx, ix + Math.cos(a) * r, iy + Math.sin(a) * r, i % 2 === 0 ? '#ffffff' : c1);
      }
    }
  } else if (kind === 'burst') {
    if (f === 0) {
      for (let dy = -4; dy <= 4; dy++) {
        const sp = Math.floor(Math.sqrt(16 - dy * dy));
        ctx.fillStyle = Math.abs(dy) <= 2 ? '#ffffff' : color2;
        ctx.fillRect(ix - sp, iy + dy, sp * 2 + 1, 1);
      }
    } else if (f === 1) {
      for (let dy = -6; dy <= 6; dy++) {
        const sp = Math.floor(Math.sqrt(36 - dy * dy));
        ctx.fillStyle = Math.abs(dy) <= 3 ? color2 : color;
        ctx.fillRect(ix - sp, iy + dy, sp * 2 + 1, 1);
      }
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        dot(ctx, ix + Math.cos(a) * 8, iy + Math.sin(a) * 8, color2, 2);
      }
    } else {
      ctx.globalAlpha = f === 2 ? 0.75 : 0.4;
      const r = f === 2 ? 8 : 10;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        dot(ctx, ix + Math.cos(a) * r, iy + Math.sin(a) * r, f === 2 ? color : '#3a3340', 2);
      }
    }
  } else {
    // hit / crit: estrela de impacto
    const big = kind === 'crit' ? 1.6 : 1;
    if (f === 0) {
      const L = Math.round(4 * big);
      ctx.fillStyle = color;
      ctx.fillRect(ix - L, iy, L * 2 + 1, 1);
      ctx.fillRect(ix, iy - L, 1, L * 2 + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix - 1, iy - 1, 3, 3);
    } else if (f === 1) {
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const card = i % 2 === 0;
        const r1 = (card ? 3 : 2) * big;
        const r2 = (card ? 5 : 3) * big;
        dot(ctx, ix + Math.cos(a) * r1, iy + Math.sin(a) * r1, color);
        dot(ctx, ix + Math.cos(a) * r2, iy + Math.sin(a) * r2, card ? '#ffffff' : color2);
      }
      dot(ctx, ix, iy, '#ffffff');
    } else {
      ctx.globalAlpha = f === 2 ? 0.85 : 0.4;
      const r = (f === 2 ? 6 : 8) * big;
      const n = f === 2 ? 8 : 4;
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + 0.39;
        dot(ctx, ix + Math.cos(a) * r, iy + Math.sin(a) * r, color);
      }
    }
  }
  ctx.restore();
}
