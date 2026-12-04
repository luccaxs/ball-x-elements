import { ChestCategory, ElementId, EquipSlot, GemKind, OwnedItem, SkillId, WeaponArchetype } from '../core/types';

/**
 * Atlas Procedural de Ícones Pixel Art 16×16 (100% livre de emojis).
 * Cada sprite é desenhado em matriz 16×16 com contorno escuro, sombreamento
 * e brilho especular, renderizado uma única vez em Data URL PNG e em cache.
 */

type PaletteMap = Record<string, string>;

const CACHE = new Map<string, string>();

function renderMatrixToDataUrl(rows: string[], palette: PaletteMap, bgGrad?: [string, string]): string {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (bgGrad) {
    const g = ctx.createLinearGradient(0, 0, 0, 16);
    g.addColorStop(0, bgGrad[0]);
    g.addColorStop(1, bgGrad[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 16);
  }

  for (let y = 0; y < 16; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c.toDataURL('image/png');
}

function getCached(key: string, rows: string[], palette: PaletteMap, bgGrad?: [string, string]): string {
  const hit = CACHE.get(key);
  if (hit) return hit;
  const url = renderMatrixToDataUrl(rows, palette, bgGrad);
  CACHE.set(key, url);
  return url;
}

// === PALETAS ELEMENTAIS ===
const ELEM_PAL: Record<ElementId, { d: string; m: string; l: string; h: string; bg: [string, string] }> = {
  fogo: { d: '#8a1c1c', m: '#e43b44', l: '#feae34', h: '#fff4c2', bg: ['#361414', '#18090a'] },
  agua: { d: '#123e73', m: '#0095e9', l: '#63d2ff', h: '#e6fbff', bg: ['#0e253e', '#08121f'] },
  terra: { d: '#5c3c24', m: '#b8763e', l: '#e4a672', h: '#ffe8c2', bg: ['#2b1e14', '#140e0a'] },
  vento: { d: '#1e5c3a', m: '#38b764', l: '#99e550', h: '#f0ffe0', bg: ['#132c1d', '#09150e'] },
  raio: { d: '#7d5a10', m: '#e8b72e', l: '#fee761', h: '#ffffe8', bg: ['#30260d', '#141007'] },
  luz: { d: '#8f6b24', m: '#f0c451', l: '#ffe999', h: '#ffffff', bg: ['#352b14', '#171208'] },
  sombra: { d: '#3b1c54', m: '#8f47c4', l: '#d182ff', h: '#f8e6ff', bg: ['#231133', '#100818'] },
  veneno: { d: '#245218', m: '#5ab53c', l: '#a7f070', h: '#ecffd6', bg: ['#162b10', '#0a1408'] },
};

const GEM_PAL: Record<GemKind, { d: string; m: string; l: string; h: string }> = {
  rubi: { d: '#7a151c', m: '#df3b44', l: '#ff7a7a', h: '#ffe0e0' },
  safira: { d: '#143875', m: '#367ee0', l: '#7cc5ff', h: '#e6f5ff' },
  esmeralda: { d: '#13592d', m: '#3bb562', l: '#82eb9e', h: '#e6ffec' },
  topazio: { d: '#805712', m: '#dfab35', l: '#ffe07d', h: '#fffbe0' },
  ametista: { d: '#4c1e6e', m: '#9e4fd1', l: '#d796ff', h: '#f7e6ff' },
  diamante: { d: '#25708a', m: '#5ad8eb', l: '#b3f7ff', h: '#ffffff' },
};

const BASE = {
  k: '#0b090a', // outline escuro
  w: '#fff9ea', // branco quente
  g0: '#4a371a', // ouro escuro
  g1: '#9c7838', // bronze/ouro médio
  g2: '#dfbe74', // ouro claro
  g3: '#fff0bd', // brilho ouro
  s0: '#2d3138', // aço escuro
  s1: '#626b78', // aço médio
  s2: '#a4b0bf', // aço claro
  s3: '#e1ebf5', // brilho aço
  b0: '#332014', // madeira/couro escuro
  b1: '#694328', // madeira médio
  b2: '#9c6b42', // madeira claro
  r0: '#6e161d', // carmesim escuro
  r1: '#cf343e', // carmesim
  r2: '#ff7d7d', // brilho carmesim
  p0: '#3e1a54', // púrpura escuro
  p1: '#9447c2', // púrpura
  p2: '#d58cff', // púrpura claro
  e0: '#164d29', // esmeralda escuro
  e1: '#3cb863', // esmeralda
  e2: '#92f0ac', // esmeralda claro
  c0: '#144478', // azul escuro
  c1: '#3b8ce0', // azul
  c2: '#8ad4ff', // azul claro
};

// ============================================================
// MATRIZES 16×16 PIXEL ART
// ============================================================

// --- MOEDAS & HUD ---
const MAT_GOLD: string[] = [
  '................',
  '.....kkkkkk.....',
  '...kk233321kk...',
  '..k2332222110k..',
  '.k232000001100k.',
  '.k320332201100k.',
  '.k220322301000k.',
  '.k220223201000k.',
  '.k210222201000k.',
  '.k110000001000k.',
  '..k1122211000k..',
  '...kk111000kk...',
  '.....kkkkkk.....',
  '................',
  '................',
  '................',
];

const MAT_HEART: string[] = [
  '................',
  '..kkkk....kkkk..',
  '.k2211k..k1100k.',
  'k2w2111kk111000k',
  'k22111111111000k',
  'k11111111110000k',
  'k11111111100000k',
  '.k111111100000k.',
  '..k1111100000k..',
  '...k11100000k...',
  '....k100000k....',
  '.....k0000k.....',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
];

const MAT_SHARD: string[] = [
  '.......kk.......',
  '......k32k......',
  '.....k3221k.....',
  '....k322110k....',
  '...k32111100k...',
  '..k3211221000k..',
  '..k2111110000k..',
  '...k11110000k...',
  '....k110000k....',
  '.....k1000k.....',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
  '................',
  '................',
];

const MAT_STAR_SP: string[] = [
  '.......kk.......',
  '......k32k......',
  '......k32k......',
  '.....k3221k.....',
  '.kkkk322211kkkk.',
  'k332223w3221100k',
  '.kk2223322110kk.',
  '...k22222110k...',
  '...k22111100k...',
  '..k221k..k100k..',
  '..k21k....k00k..',
  '.k10k......k00k.',
  '.kkk........kkk.',
  '................',
  '................',
  '................',
];

const MAT_XP_DIAMOND: string[] = [
  '.......kk.......',
  '......k32k......',
  '.....k3221k.....',
  '....k3w2210k....',
  '...k32211100k...',
  '..k2211110000k..',
  '...k11110000k...',
  '....k110000k....',
  '.....k1000k.....',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const MAT_SOUND_ON: string[] = [
  '................',
  '.......kk.......',
  '......k21k..k...',
  '.....k321k...k..',
  '..kkk3211k.k..k.',
  '.k2212111k..k.k.',
  '.k2111110k..k.k.',
  '.k1101100k..k.k.',
  '.k1000100k.k..k.',
  '..kkk0000k...k..',
  '.....k000k..k...',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
  '................',
];

const MAT_SOUND_OFF: string[] = [
  '................',
  '.......kk.......',
  '......k21k......',
  '.....k321k......',
  '..kkk3211k.r..r.',
  '.k2212111k..rr..',
  '.k2111110k..rr..',
  '.k1101100k.r..r.',
  '.k1000100k......',
  '..kkk0000k......',
  '.....k000k......',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
  '................',
];

const MAT_RETURN: string[] = [
  '................',
  '.....kk.........',
  '....k32k........',
  '...k321k........',
  '..k3211kkkkkk...',
  '.k32111222211k..',
  '..k11100000110k.',
  '...k100k...k100k',
  '....k0k.....k10k',
  '.....k......k10k',
  '...........k100k',
  '.........kk100k.',
  '........k100kk..',
  '........kkkk....',
  '................',
  '................',
];

const MAT_AUTO_GEAR: string[] = [
  '......kkkk......',
  '......k32k......',
  '..kk..k21k..kk..',
  '.k32kk2211kk21k.',
  '.k212210012210k.',
  '..k210k..k010k..',
  'kkk10k.ww.k00kkk',
  'k3210k.w3.k0000k',
  'k2100k.32.k0000k',
  'kkk00k....k00kkk',
  '..k100k..k000k..',
  '.k210110011000k.',
  '.k10kk0000kk00k.',
  '..kk..k00k..kk..',
  '......k00k......',
  '......kkkk......',
];

// --- ABAS / NAVEGAÇÃO ---
const MAT_SCROLL: string[] = [
  '...kkkkkkkkkk...',
  '..k3322222210k..',
  '.k322111111000k.',
  '..kkk222221kkk..',
  '....k210010k....',
  '....k222210k....',
  '....k210000k....',
  '....k222210k....',
  '....k210010k....',
  '....k222210k....',
  '..kkk222210kkk..',
  '.k322111111000k.',
  '..k2211111000k..',
  '...kkkkkkkkkk...',
  '................',
  '................',
];

const MAT_SWORDS: string[] = [
  '.kk..........kk.',
  'k32k........k23k',
  'k232k......k232k',
  '.k232k....k232k.',
  '..k132k..k231k..',
  '...k132kk231k...',
  '....k123321k....',
  '.....k1221k.....',
  '....k221122k....',
  '...k211kk112k...',
  '.kk10kk..kk01kk.',
  'kgg0kk....kk0ggk',
  '.kkbgk....kgbkk.',
  '..kbbk....kbbk..',
  '...kk......kk...',
  '................',
];

const MAT_TREE: string[] = [
  '.....kkkkkk.....',
  '...kk223321kk...',
  '..k2332221110k..',
  '.k232211110000k.',
  '.k221122210000k.',
  '..k1111100000k..',
  '...kk110000kk...',
  '.....kkbbkk.....',
  '......kbbk......',
  '.....kbb0bk.....',
  '......kbbk......',
  '.....kbb0bk.....',
  '....kbb000bk....',
  '...kkbb000bkk...',
  '....kkkkkkkk....',
  '................',
];

const MAT_CROWN: string[] = [
  '................',
  '.......kk.......',
  '.kk...k32k...kk.',
  'k32k..k21k..k23k',
  'k21k.k3221k.k12k',
  'k21k.k2r21k.k12k',
  'k211k222211k110k',
  'k22222332221100k',
  'k21r222222r1000k',
  'k11111111100000k',
  '.k222222211100k.',
  '.k111111110000k.',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
  '................',
];

const MAT_CHEST: string[] = [
  '................',
  '..kkkkkkkkkkkk..',
  '.k2222gggg2222k.',
  'k21111g33g11110k',
  'k11111g22g11100k',
  'kggggggggggggggk',
  'k21000g33g00010k',
  'k10000gkkg00000k',
  'k10000g22g00000k',
  'k10000gggg00000k',
  'k10000000000000k',
  'kggggggggggggggk',
  '.kkkkkkkkkkkkkk.',
  '................',
  '................',
  '................',
];

// --- ARMAS (4 ARQUÉTIPOS COLORIDOS PELO ELEMENTO) ---
const MAT_STAFF: string[] = [
  '.........kkkk...',
  '........k3322k..',
  '.......k3w3221k.',
  '.......k322210k.',
  '.......k221100k.',
  '........k100kk..',
  '.......kg2gk....',
  '......kbbgk.....',
  '.....kbb0k......',
  '....kbb0k.......',
  '...kbb0k........',
  '..kbb0k.........',
  '.kbb0k..........',
  '.kg0k...........',
  '..kk............',
  '................',
];

const MAT_GRIMOIRE: string[] = [
  '................',
  '...kkkkkkkkkk...',
  '..kggggggggg0k..',
  '.kg1111111110gk.',
  '.kg1122332110gk.',
  '.kg123w332100gk.',
  '.kg1232221000gk.',
  '.kg1121110000gk.',
  '.kg1111100000gk.',
  '.kg0000000000gk.',
  '.kggggggggggggk.',
  '..kwwwwwwwwwwk..',
  '..kssssssssssk..',
  '...kkkkkkkkkk...',
  '................',
  '................',
];

const MAT_SCEPTER: string[] = [
  '..........kkk...',
  '........kk321k..',
  '.......kg3w21gk.',
  '.......kgg21ggk.',
  '......kg2g11g2gk',
  '.......kkgg2ggk.',
  '........kgggk...',
  '.......kg20k....',
  '......kg20k.....',
  '.....kg20k......',
  '....kg20k.......',
  '...kg20k........',
  '..kg20k.........',
  '.kgg0k..........',
  '..kkk...........',
  '................',
];

const MAT_RELIC: string[] = [
  '......kkkk......',
  '....kkgg32kk....',
  '...kg2k3w2k1k...',
  '..kg2k32210k0k..',
  '.kg2k3221100k0k.',
  '.kgk3w2111000kk.',
  '.kgk321110000kk.',
  '.kgk211100000kk.',
  '..kgk1100000k0k.',
  '...kgk00000k0k..',
  '....kkgggggkk...',
  '......k321k.....',
  '.....k22100k....',
  '......kkkkk.....',
  '................',
  '................',
];

// --- ARMADURAS, ANÉIS, AMULETOS & ALMAS ---
const MAT_ARMOR: string[] = [
  '................',
  '..kkk......kkk..',
  '.k321kk..kk123k.',
  'k322111kk111220k',
  'k22111233211100k',
  '.k21112w321100k.',
  '..k1111221100k..',
  '..k2111111100k..',
  '..k211gggg100k..',
  '..k110g32g000k..',
  '..k100gggg000k..',
  '..k1000kk0000k..',
  '..k000k..k000k..',
  '...kkk....kkk...',
  '................',
  '................',
];

const MAT_RING: string[] = [
  '................',
  '......kkkk......',
  '.....k3w21k.....',
  '....k322110k....',
  '....k211100k....',
  '...kggk00kggk...',
  '..kg32gggg21gk..',
  '.kg32k....k10gk.',
  '.kg2k......k00k.',
  '.kg2k......k00k.',
  '.kg1k......k00k.',
  '..kg1k....k00k..',
  '...kggkkkkggk...',
  '....kggggggk....',
  '.....kkkkkk.....',
  '................',
];

const MAT_AMULET: string[] = [
  '....kk....kk....',
  '...kg2k..k2gk...',
  '....kgk..kgk....',
  '.....kgkkggk....',
  '......kgggk.....',
  '.....kg332gk....',
  '....kg3w221gk...',
  '...kg3222110gk..',
  '...kg2211100gk..',
  '....kg11100gk...',
  '.....kg100gk....',
  '......kg0gk.....',
  '.......kgk......',
  '........k.......',
  '................',
  '................',
];

const MAT_SOUL: string[] = [
  '.......kk.......',
  '......k32k......',
  '.....k3w21k.....',
  '....k322210k....',
  '...k32222100k...',
  '..k322k22k100k..',
  '..k22k3k2k300k..',
  '..k2222222100k..',
  '...k221k1000k...',
  '...k21111000k...',
  '..k210k10k000k..',
  '...kk..k0k..kk..',
  '......k210k.....',
  '.......k0k......',
  '........k.......',
  '................',
];

// --- GEMAS (3 CORTES POR TIER: T1 BRUTA, T2 LAPIDADA, T3 RADIANTE) ---
const MAT_GEM_T1: string[] = [
  '................',
  '.......kk.......',
  '......k32k......',
  '.....k3w21k.....',
  '....k322110k....',
  '...k22111000k...',
  '..k2111100000k..',
  '..k1110000000k..',
  '...k10000000k...',
  '....k000000k....',
  '.....k0000k.....',
  '......kkkk......',
  '................',
  '................',
  '................',
  '................',
];

const MAT_GEM_T2: string[] = [
  '................',
  '....kkkkkkkk....',
  '...k33222211k...',
  '..k3w22211100k..',
  '.k322111110000k.',
  '.k221123210000k.',
  '.k211122110000k.',
  '.k111111100000k.',
  '..k1111000000k..',
  '...k11000000k...',
  '....k000000k....',
  '.....k0000k.....',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
];

const MAT_GEM_T3: string[] = [
  '.......w........',
  '....kkkwkkk.....',
  '...k3332221k....',
  '.wk3w3222110kw..',
  '.k33223w211000k.',
  'k32211222100000k',
  'k22112332110000k',
  '.k211122110000k.',
  '..k1111100000k..',
  '...k11100000k...',
  '....k100000k....',
  '.....k0000k.....',
  '......k00k......',
  '.......kk.......',
  '.......w........',
  '................',
];

const MAT_SOCKET_EMPTY: string[] = [
  '................',
  '....kkkkkkkk....',
  '...k00000000k...',
  '..k0111111100k..',
  '.k010000000100k.',
  '.k010......010k.',
  '.k010..kk..010k.',
  '.k010..kk..010k.',
  '.k010......010k.',
  '.k010000000100k.',
  '..k0011111100k..',
  '...k00000000k...',
  '....kkkkkkkk....',
  '................',
  '................',
  '................',
];

// --- SKILLS ATIVAS & TALENTOS (ESTILO REFERÊNCIAS #1 E #2!) ---
const MAT_SK_FIREBALL: string[] = [
  '................',
  '.........kkk....',
  '.......kk232k...',
  '......k233w32k..',
  '.....k123ww32k..',
  '....k01233321k..',
  '...k01222211k...',
  '..k01211100k....',
  '..k011000kk.....',
  '.k0100k0k.......',
  '.k00k.kk........',
  '..kk............',
  '................',
  '................',
  '................',
  '................',
];

const MAT_SK_WAVE: string[] = [
  '................',
  '......kkkkk.....',
  '....kk3w322k....',
  '...k3w322110k...',
  '..k3221100000k..',
  '.k321100k22100k.',
  '.k21100k3w2100k.',
  '.k21000k321000k.',
  '..k10000110000k.',
  '...k000000000k..',
  '....kkkkkkkkk...',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const MAT_SK_SLAM: string[] = [
  '................',
  '.....kkkkkk.....',
  '....k332211k....',
  '...k32221100k...',
  '..k3221110000k..',
  '..k2211000000k..',
  '...k11000000k...',
  '....kkkkkkkk....',
  '..kk21k..k12kk..',
  '.k321k.kk.k123k.',
  'k210k.k32k.k012k',
  '.kkk..k10k..kkk.',
  '.......kk.......',
  '................',
  '................',
  '................',
];

const MAT_SK_WIND: string[] = [
  '................',
  '.....kkkkkkk....',
  '...kk3322211k...',
  '..k3w21100001k..',
  '.k3210kk..kk10k.',
  '.k210k......k0k.',
  '..k1k..kkkk..k..',
  '......k3w21k....',
  '..kk.k321000k...',
  '.k32k.k1000k....',
  '..k21kk000k.....',
  '...kk2210k......',
  '.....kkkk.......',
  '................',
  '................',
  '................',
];

const MAT_SK_LIGHTNING: string[] = [
  '........kkk.....',
  '.......k3w2k....',
  '......k3w21k....',
  '.....k3221k.....',
  '....k3221k......',
  '...k3w2211kkk...',
  '..k3w33222110k..',
  '...kkkk22110k...',
  '......k2210k....',
  '.....k2210k.....',
  '....k2110k......',
  '...k2100k.......',
  '..k110k.........',
  '..k10k..........',
  '...kk...........',
  '................',
];

const MAT_SK_SOLAR: string[] = [
  '.......kk.......',
  '..k...k32k...k..',
  '..kk..k21k..kk..',
  '...k.kk22kk.k...',
  '....k33ww33k....',
  '..kk3www3321kk..',
  '.k323ww3322100k.',
  '..kk33322210kk..',
  '....k222110k....',
  '...k.kk10kk.k...',
  '..kk..k10k..kk..',
  '..k...k00k...k..',
  '.......kk.......',
  '................',
  '................',
  '................',
];

const MAT_SK_VOID: string[] = [
  '................',
  '.....kkkkkk.....',
  '...kk332211kk...',
  '..k3211000110k..',
  '.k3210kkkk0100k.',
  '.k210k0000k000k.',
  '.k210k0ww0k000k.',
  '.k110k0w30k000k.',
  '.k100k0000k000k.',
  '.k1000kkkk0000k.',
  '..k0010000000k..',
  '...kk000000kk...',
  '.....kkkkkk.....',
  '................',
  '................',
  '................',
];

const MAT_SK_ACID: string[] = [
  '......kkkk......',
  '......k21k......',
  '.....kk10kk.....',
  '......k21k......',
  '.....k3210k.....',
  '....k322100k....',
  '...k3w221100k...',
  '..k3221110000k..',
  '..k2212w21000k..',
  '..k2111110000k..',
  '..k1100000000k..',
  '...k00000000k...',
  '....kkkkkkkk....',
  '................',
  '................',
  '................',
];

const MAT_SK_SHIELD: string[] = [
  '................',
  '..kkkkkkkkkkkk..',
  '.k332222222211k.',
  '.k3w2111111100k.',
  '.k22113w311100k.',
  '.k211132211000k.',
  '.k211122111000k.',
  '..k1111111000k..',
  '..k1111110000k..',
  '...k11110000k...',
  '....k110000k....',
  '.....k1000k.....',
  '......k00k......',
  '.......kk.......',
  '................',
  '................',
];

const MAT_SK_HASTE: string[] = [
  '................',
  '....kk....kk....',
  '...k32k..k32k...',
  '..k3w21kk3w21k..',
  '.k322110k32210k.',
  '..k2110k.k210k..',
  '...k10k...k10k..',
  '..k321k..k321k..',
  '.k3w210kk3w210k.',
  'k3221000k322100k',
  '.k2100k..k2100k.',
  '..k10k....k10k..',
  '...kk......kk...',
  '................',
  '................',
  '................',
];

const MAT_SK_HEAL: string[] = [
  '................',
  '.....kkkkkk.....',
  '.....k3w21k.....',
  '.....k3221k.....',
  '.....k2210k.....',
  '.kkkkk2210kkkkk.',
  'k3w32223w221100k',
  'k32222222211000k',
  'k21111111100000k',
  '.kkkkk1100kkkkk.',
  '.....k1100k.....',
  '.....k1000k.....',
  '.....k0000k.....',
  '.....kkkkkk.....',
  '................',
  '................',
];

const MAT_SK_CRIT: string[] = [
  '................',
  '...........kkk..',
  '..........k3w2k.',
  '.........k3w21k.',
  '........k3221k..',
  '..kk...k3210k...',
  '.k32k.k3210k....',
  '..k21k2210k.....',
  '...k22210k......',
  '..k22110k.......',
  '.k321000k.......',
  '.k210k10k.......',
  '..kkk..kk.......',
  '................',
  '................',
  '................',
];

const MAT_SK_MULTISHOT: string[] = [
  '......kkk.......',
  '.....k3w2k......',
  '....k32210k.....',
  '..kkk2110kkk....',
  '.k3w2k10k3w2k...',
  'k32210kk32210k..',
  '.k210k..k210k...',
  '..k0k....k0k....',
  '....kk..kk......',
  '...k21kk21k.....',
  '..k3w2112w3k....',
  '...k210012k.....',
  '....k0000k......',
  '.....kkkk.......',
  '................',
  '................',
];

const MAT_SK_FROST: string[] = [
  '.......kk.......',
  '..k...k32k...k..',
  '..kk..k21k..kk..',
  '...k2k3w2k2k....',
  '....k3www3k.....',
  '.kkk3ww3ww3kkk..',
  'k32223w3w32210k.',
  '.kkk2233322kkk..',
  '....k22122k.....',
  '...k2k101k2k....',
  '..kk..k10k..kk..',
  '..k...k00k...k..',
  '.......kk.......',
  '................',
  '................',
  '................',
];

const MAT_SKULL_BOSS: string[] = [
  '..kk........kk..',
  '.k21k.kkkk.k12k.',
  '.k10kk3322kk01k.',
  '..k0k33ww22k0k..',
  '...k32222211k...',
  '...k22k22k10k...',
  '...k2kr22rk0k...',
  '...k22222210k...',
  '....k21kk10k....',
  '....k211110k....',
  '....k1k1k10k....',
  '.....kkkkkk.....',
  '................',
  '................',
  '................',
  '................',
];

const MAT_PICKAXE: string[] = [
  '................',
  '....kkkkkkkk....',
  '..kk33322211kk..',
  '.k3w2110001122k.',
  'k3210kkkkkk0120k',
  '.kkk..kbbk..kkk.',
  '.....kbb0k......',
  '....kbb0k.......',
  '...kbb0k........',
  '..kbb0k.........',
  '.kbb0k..........',
  'kbb0k...........',
  '.kkk............',
  '................',
  '................',
  '................',
];

const MAT_FUSE: string[] = [
  '................',
  '.....kkkkkk.....',
  '....k322210k....',
  '....k211100k....',
  '.....kk10kk.....',
  '....k332211k....',
  '...k3w222100k...',
  '..k3223ww2100k..',
  '..k2212321000k..',
  '..k2111110000k..',
  '...k11000000k...',
  '....k000000k....',
  '.....kkkkkk.....',
  '................',
  '................',
  '................',
];

const MAT_ANVIL: string[] = [
  '................',
  '................',
  '.kkkkkkkkkkkkkk.',
  'k33332222221110k',
  'k22211111110000k',
  '.kkk11111100kkk.',
  '....k111100k....',
  '.....k1100k.....',
  '....k211000k....',
  '...k21110000k...',
  '..k2111100000k..',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
  '................',
  '................',
];

const MAT_LOCK: string[] = [
  '................',
  '.....kkkkkk.....',
  '....k221100k....',
  '...k21k..k00k...',
  '...k21k..k00k...',
  '..kkkkkkkkkkkk..',
  '..k2222221100k..',
  '..k2111kk1000k..',
  '..k211k00k000k..',
  '..k1111kk0000k..',
  '..k1110000000k..',
  '..k0000000000k..',
  '..kkkkkkkkkkkk..',
  '................',
  '................',
  '................',
];

// ============================================================
// GERADORES DE DATA URL
// ============================================================

function tonePal(d: string, m: string, l: string, h: string): PaletteMap {
  return {
    k: BASE.k,
    w: BASE.w,
    '0': d,
    '1': m,
    '2': l,
    '3': h,
    g: BASE.g2,
    b: BASE.b1,
    s: BASE.s1,
    r: BASE.r1,
  };
}

export type UiIconName =
  | 'gold'
  | 'shard'
  | 'sp'
  | 'xp'
  | 'hp'
  | 'ult'
  | 'sound_on'
  | 'sound_off'
  | 'return'
  | 'auto_on'
  | 'auto_off'
  | 'tab_status'
  | 'tab_build'
  | 'tab_gems'
  | 'tab_skills'
  | 'tab_shop'
  | 'tab_coliseum'
  | 'pickaxe'
  | 'fuse'
  | 'anvil'
  | 'boss_skull'
  | 'socket_empty'
  | 'lock'
  | 'power';

export function getUiIconUrl(name: UiIconName): string {
  switch (name) {
    case 'gold':
      return getCached('ui_gold', MAT_GOLD, tonePal(BASE.g0, BASE.g1, BASE.g2, BASE.g3));
    case 'shard':
      return getCached('ui_shard', MAT_SHARD, tonePal(BASE.c0, BASE.c1, BASE.c2, '#ffffff'));
    case 'sp':
      return getCached('ui_sp', MAT_STAR_SP, tonePal(BASE.e0, BASE.e1, BASE.e2, '#ffffff'));
    case 'xp':
      return getCached('ui_xp', MAT_XP_DIAMOND, tonePal(BASE.e0, BASE.e1, BASE.e2, '#ffffff'));
    case 'hp':
      return getCached('ui_hp', MAT_HEART, tonePal(BASE.r0, BASE.r1, BASE.r2, '#ffffff'));
    case 'ult':
      return getCached('ui_ult', MAT_SK_LIGHTNING, tonePal(BASE.c0, BASE.c1, BASE.c2, '#ffffff'));
    case 'power':
      return getCached('ui_power', MAT_SK_LIGHTNING, tonePal(BASE.g0, BASE.g1, BASE.g2, BASE.g3));
    case 'sound_on':
      return getCached('ui_snd_on', MAT_SOUND_ON, tonePal(BASE.g0, BASE.g1, BASE.g2, BASE.g3));
    case 'sound_off':
      return getCached('ui_snd_off', MAT_SOUND_OFF, tonePal(BASE.s0, BASE.s1, BASE.s2, BASE.s3));
    case 'return':
      return getCached('ui_ret', MAT_RETURN, tonePal(BASE.r0, BASE.r1, BASE.r2, '#ffdcdc'));
    case 'auto_on':
      return getCached('ui_auto_on', MAT_AUTO_GEAR, tonePal(BASE.e0, BASE.e1, BASE.e2, '#ffffff'), ['#163b22', '#0a1c10']);
    case 'auto_off':
      return getCached('ui_auto_off', MAT_AUTO_GEAR, tonePal('#2a2422', '#5c524a', '#9e9384', '#cfc6b8'), ['#221d1c', '#120f10']);
    case 'tab_status':
      return getCached('ui_tab_status', MAT_SCROLL, tonePal('#5c462b', '#a88754', '#e0c48d', '#fff4d4'));
    case 'tab_build':
      return getCached('ui_tab_build', MAT_SWORDS, tonePal(BASE.s0, BASE.s1, BASE.s2, BASE.s3));
    case 'tab_gems':
      return getCached('ui_tab_gems', MAT_GEM_T2, tonePal(BASE.c0, BASE.c1, BASE.c2, '#ffffff'));
    case 'tab_skills':
      return getCached('ui_tab_skills', MAT_TREE, tonePal(BASE.e0, BASE.e1, BASE.e2, '#e6ffec'));
    case 'tab_shop':
      return getCached('ui_tab_shop', MAT_CHEST, tonePal(BASE.b0, BASE.b1, BASE.b2, BASE.g3));
    case 'tab_coliseum':
      return getCached('ui_tab_coliseum', MAT_CROWN, tonePal(BASE.g0, BASE.g1, BASE.g2, BASE.g3));
    case 'pickaxe':
      return getCached('ui_pickaxe', MAT_PICKAXE, tonePal(BASE.c0, BASE.c1, BASE.c2, '#ffffff'));
    case 'fuse':
      return getCached('ui_fuse', MAT_FUSE, tonePal(BASE.p0, BASE.p1, BASE.p2, '#ffffff'));
    case 'anvil':
      return getCached('ui_anvil', MAT_ANVIL, tonePal(BASE.s0, BASE.s1, BASE.s2, BASE.s3));
    case 'boss_skull':
      return getCached('ui_boss_skull', MAT_SKULL_BOSS, tonePal('#5e1919', '#c4b8a8', '#ebe3d5', '#ffffff'));
    case 'socket_empty':
      return getCached('ui_sock_empty', MAT_SOCKET_EMPTY, tonePal('#2b2522', '#52463a', '#7f6849', '#c8ab78'));
    case 'lock':
      return getCached('ui_lock', MAT_LOCK, tonePal(BASE.s0, BASE.s1, BASE.s2, BASE.s3));
  }
}

export function getElementIconUrl(el: ElementId): string {
  const p = ELEM_PAL[el];
  const mat: Record<ElementId, string[]> = {
    fogo: MAT_SK_FIREBALL,
    agua: MAT_SK_WAVE,
    terra: MAT_SK_SLAM,
    vento: MAT_SK_WIND,
    raio: MAT_SK_LIGHTNING,
    luz: MAT_SK_SOLAR,
    sombra: MAT_SK_VOID,
    veneno: MAT_SK_ACID,
  };
  return getCached(`el_${el}`, mat[el], tonePal(p.d, p.m, p.l, p.h));
}

export function getGemIconUrl(kind: GemKind, tier: 1 | 2 | 3 = 1): string {
  const p = GEM_PAL[kind];
  const mat = tier === 3 ? MAT_GEM_T3 : tier === 2 ? MAT_GEM_T2 : MAT_GEM_T1;
  return getCached(`gem_${kind}_t${tier}`, mat, tonePal(p.d, p.m, p.l, p.h));
}

export function getChestIconUrl(cat: ChestCategory): string {
  const map: Record<ChestCategory, { d: string; m: string; l: string; h: string }> = {
    padrao: { d: '#3d2817', m: '#754e2e', l: '#a87a52', h: '#d9b58c' },
    raro: { d: '#12335e', m: '#2e6bb8', l: '#6eb0f7', h: '#d4ebff' },
    epico: { d: '#3d1757', m: '#7f38ad', l: '#c47cf0', h: '#f5dbff' },
    lendario: { d: '#6b4710', m: '#bd8828', l: '#f0c85d', h: '#fff7c7' },
  };
  const p = map[cat];
  return getCached(`chest_${cat}`, MAT_CHEST, tonePal(p.d, p.m, p.l, p.h));
}

export function getSlotPlaceholderUrl(slot: EquipSlot): string {
  const dim = tonePal('#26211e', '#4c433c', '#6e6258', '#8a7c70');
  if (slot === 'weapon') return getCached('ph_weapon', MAT_STAFF, dim);
  if (slot === 'armor') return getCached('ph_armor', MAT_ARMOR, dim);
  if (slot === 'ring') return getCached('ph_ring', MAT_RING, dim);
  if (slot === 'amulet') return getCached('ph_amulet', MAT_AMULET, dim);
  return getCached('ph_soul', MAT_SOUL, dim);
}

export function getItemIconUrl(item: {
  templateId?: string;
  slot: EquipSlot;
  element?: ElementId;
  archetype?: WeaponArchetype;
  soulTier?: number;
}): string {
  if (item.slot === 'weapon') {
    const el = item.element ?? 'fogo';
    const arch = item.archetype ?? 'cajado';
    const p = ELEM_PAL[el];
    const mat =
      arch === 'grimorio'
        ? MAT_GRIMOIRE
        : arch === 'cetro'
        ? MAT_SCEPTER
        : arch === 'reliquia'
        ? MAT_RELIC
        : MAT_STAFF;
    return getCached(`wpn_${el}_${arch}`, mat, tonePal(p.d, p.m, p.l, p.h));
  }

  if (item.slot === 'soul') {
    const tier = Math.max(1, item.soulTier ?? 1);
    const palettes = [
      { d: '#7a2914', m: '#e0632b', l: '#ffb35c', h: '#fff2cc' }, // Cinzas
      { d: '#10496e', m: '#2998d6', l: '#73eff7', h: '#ebfdff' }, // Maré Eterna
      { d: '#594225', m: '#ad8245', l: '#e8c47d', h: '#fff4d4' }, // Colosso
      { d: '#6e520e', m: '#d9ac26', l: '#fff06e', h: '#ffffff' }, // Tempestade
      { d: '#3d1559', m: '#993ee0', l: '#de96ff', h: '#fae8ff' }, // Eclipse
      { d: '#7a1939', m: '#e04166', l: '#ffd670', h: '#ffffff' }, // Primordial
    ];
    const p = palettes[Math.min(palettes.length - 1, tier - 1)];
    return getCached(`soul_t${tier}`, MAT_SOUL, tonePal(p.d, p.m, p.l, p.h));
  }

  const tpl = item.templateId ?? '';
  if (item.slot === 'armor') {
    const map: Record<string, [string, string, string, string]> = {
      a_tunica_aprendiz: ['#3d2e24', '#705845', '#a88c72', '#ded0be'],
      a_couraca_pedra: ['#262930', '#505766', '#8a94a6', '#d1dbe8'],
      a_manto_arcano: ['#22255e', '#4654b5', '#8798f5', '#dce3ff'],
      a_veste_cristal: ['#175269', '#38a6c7', '#8ef0ff', '#ebfdff'],
    };
    const [d, m, l, h] = map[tpl] ?? map.a_tunica_aprendiz;
    return getCached(`arm_${tpl || 'def'}`, MAT_ARMOR, tonePal(d, m, l, h));
  }

  if (item.slot === 'ring') {
    const map: Record<string, [string, string, string, string]> = {
      r_anel_impeto: ['#784e12', '#d99b29', '#ffe073', '#fffbe0'],
      r_anel_brisa: ['#175938', '#38b573', '#8ef5b8', '#e6fff0'],
      r_anel_sanguineo: ['#6e111a', '#cf2b38', '#ff7580', '#ffe0e3'],
      r_anel_supremo: ['#421966', '#9a47d6', '#e09eff', '#fff5ff'],
    };
    const [d, m, l, h] = map[tpl] ?? map.r_anel_impeto;
    return getCached(`rng_${tpl || 'def'}`, MAT_RING, tonePal(d, m, l, h));
  }

  // Amulet
  const map: Record<string, [string, string, string, string]> = {
    m_amuleto_rubi: ['#75141c', '#d93644', '#ff7d88', '#ffe3e6'],
    m_amuleto_safira: ['#143875', '#3680e0', '#85c8ff', '#e8f5ff'],
    m_amuleto_vital: ['#155c2e', '#3cb863', '#8ef5ab', '#ebffef'],
    m_amuleto_eco: ['#4c246b', '#9e54cf', '#db9eff', '#f9ebff'],
  };
  const [d, m, l, h] = map[tpl] ?? map.m_amuleto_rubi;
  return getCached(`amu_${tpl || 'def'}`, MAT_AMULET, tonePal(d, m, l, h));
}

export function getActiveSkillIconUrl(skillId: string): string {
  // Slot 1: sk1_<element>, Slot 2: sk2_<archetype>, Slot 3: sk3_<element>
  const [prefix, key] = skillId.split('_');
  if (prefix === 'sk2') {
    if (key === 'cajado') {
      return getCached(skillId, MAT_SK_SHIELD, tonePal('#134c6b', '#32a8d9', '#8cecff', '#ffffff'), ['#132c3d', '#09151e']);
    }
    if (key === 'grimorio') {
      return getCached(skillId, MAT_SK_HASTE, tonePal('#173b78', '#4287e8', '#96ccff', '#ffffff'), ['#132442', '#0a1221']);
    }
    if (key === 'cetro') {
      return getCached(skillId, MAT_SK_WIND, tonePal('#1a5c34', '#40bd6c', '#9ef5a8', '#ffffff'), ['#13301d', '#09170e']);
    }
    return getCached(skillId, MAT_SK_HEAL, tonePal('#6e4e13', '#d4a135', '#ffe385', '#ffffff'), ['#332610', '#171107']);
  }

  const el = (key as ElementId) in ELEM_PAL ? (key as ElementId) : 'fogo';
  const p = ELEM_PAL[el];

  if (prefix === 'sk1') {
    const mat: Record<ElementId, string[]> = {
      fogo: MAT_SK_FIREBALL,
      agua: MAT_SK_WAVE,
      terra: MAT_SK_SLAM,
      vento: MAT_SK_WIND,
      raio: MAT_SK_LIGHTNING,
      luz: MAT_SK_SOLAR,
      sombra: MAT_SK_VOID,
      veneno: MAT_SK_ACID,
    };
    return getCached(skillId, mat[el], tonePal(p.d, p.m, p.l, p.h), p.bg);
  }

  // Slot 3: assinatura elemental com arte distinta
  const mat3: Record<ElementId, string[]> = {
    fogo: MAT_SK_SOLAR,
    agua: MAT_SK_FROST,
    terra: MAT_GEM_T3,
    vento: MAT_SK_VOID,
    raio: MAT_SK_LIGHTNING,
    luz: MAT_STAR_SP,
    sombra: MAT_SOUL,
    veneno: MAT_SK_ACID,
  };
  return getCached(skillId, mat3[el], tonePal(p.d, p.m, p.l, p.h), p.bg);
}

export function getTalentIconUrl(skillId: SkillId): string {
  switch (skillId) {
    case 'root_awaken':
      return getCached('tal_root', MAT_STAR_SP, tonePal('#6e4c14', '#c99736', '#f7d87c', '#fffbe6'), ['#332712', '#171108']);
    case 'power':
      return getCached('tal_power', MAT_SK_FIREBALL, tonePal('#7d1818', '#e03b3b', '#ff9d3b', '#fff5cc'), ['#381313', '#1a0808']);
    case 'crit_mastery':
      return getCached('tal_crit', MAT_SK_CRIT, tonePal('#751722', '#d9364a', '#ff8787', '#ffffff'), ['#361118', '#17080a']);
    case 'multishot':
      return getCached('tal_multi', MAT_SK_MULTISHOT, tonePal('#804c12', '#e89925', '#ffe169', '#ffffff'), ['#38230e', '#1a1006']);
    case 'attack_speed':
      return getCached('tal_aspd', MAT_SK_HASTE, tonePal('#143c78', '#3c8be8', '#8ad2ff', '#ffffff'), ['#102342', '#081121']);
    case 'ult_fury':
      return getCached('tal_ult', MAT_SK_LIGHTNING, tonePal('#2b2075', '#6859e0', '#b8adff', '#ffffff'), ['#1a1440', '#0c091f']);
    case 'arcane_surge':
      return getCached('tal_surge', MAT_SK_VOID, tonePal('#13536e', '#2ec4e0', '#9ef7ff', '#ffffff'), ['#0e2b38', '#07151c']);
    case 'vitality':
      return getCached('tal_vit', MAT_HEART, tonePal('#185e2f', '#3eb863', '#8ff0aa', '#ffffff'), ['#11301b', '#08170d']);
    case 'gold_harvest':
      return getCached('tal_gold', MAT_GOLD, tonePal('#704d13', '#cf9c30', '#fae078', '#ffffff'), ['#33250e', '#171006']);
    case 'chest_hunter':
      return getCached('tal_chest', MAT_CHEST, tonePal('#4a1c6e', '#9947d4', '#dfa3ff', '#ffffff'), ['#271138', '#12081a']);
  }
}

// === HELPERS HTML ===

export function imgTag(url: string, size = 16, cls = ''): string {
  return `<img class="px-ico ${cls}" src="${url}" width="${size}" height="${size}" alt="" draggable="false" />`;
}

export function uiIco(name: UiIconName, size = 14, cls = ''): string {
  return imgTag(getUiIconUrl(name), size, cls);
}

export function itemIco(item: OwnedItem | { templateId?: string; slot: EquipSlot; element?: ElementId; archetype?: WeaponArchetype; soulTier?: number }, size = 24, cls = ''): string {
  return imgTag(getItemIconUrl(item), size, cls);
}

export function gemIco(kind: GemKind, tier: 1 | 2 | 3 = 1, size = 20, cls = ''): string {
  return imgTag(getGemIconUrl(kind, tier), size, cls);
}

export function chestIco(cat: ChestCategory, size = 26, cls = ''): string {
  return imgTag(getChestIconUrl(cat), size, cls);
}

export function activeSkillIco(skillId: string, size = 34, cls = ''): string {
  return imgTag(getActiveSkillIconUrl(skillId), size, cls);
}

export function talentIco(skillId: SkillId, size = 34, cls = ''): string {
  return imgTag(getTalentIconUrl(skillId), size, cls);
}

export function elemIco(el: ElementId, size = 16, cls = ''): string {
  return imgTag(getElementIconUrl(el), size, cls);
}

export function slotPlaceholderIco(slot: EquipSlot, size = 24, cls = ''): string {
  return imgTag(getSlotPlaceholderUrl(slot), size, cls);
}
