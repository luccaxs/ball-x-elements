import { ElementId, SpellPalette } from './types';

export interface ElementConfig {
  id: ElementId;
  name: string;
  shortName: string;
  spellName: string;
  ultName: string;
  description: string;
  palette: SpellPalette;
  // Base stats for balanced, distinct 1v1 combat
  maxHp: number;
  startShield: number;
  moveSpeed: number;
  mass: number;
  bounciness: number;
  castInterval: number; // seconds between normal spell casts
  baseDamage: number;
  ultDamage: number;
}

/**
 * 8 Elementos de Fantasia Elemental com paletas pixel art de 5 tons (estilo 16-bit)
 */
export const ELEMENTS: Record<ElementId, ElementConfig> = {
  fogo: {
    id: 'fogo',
    name: 'Fogo',
    shortName: 'FOGO',
    spellName: 'Bola de Fogo',
    ultName: 'Nova de Plasma',
    description: 'Bolas flamejantes explosivas que incendeiam o chão e aplicam Queimadura.',
    palette: {
      outline: '#2b0b12',
      dark: '#9e2835',
      mid: '#e43b44',
      light: '#feae34',
      highlight: '#fff3a1',
    },
    maxHp: 210,
    startShield: 0,
    moveSpeed: 138,
    mass: 1.0,
    bounciness: 0.98,
    castInterval: 1.55,
    baseDamage: 16,
    ultDamage: 22,
  },
  agua: {
    id: 'agua',
    name: 'Água',
    shortName: 'ÁGUA',
    spellName: 'Orbe de Maré',
    ultName: 'Nevasca Glacial',
    description: 'Ondas que apagam fogo e encharcam. Supremo dispara estilhaços congelantes.',
    palette: {
      outline: '#0d1b3d',
      dark: '#124e89',
      mid: '#0095e9',
      light: '#73eff7',
      highlight: '#e8ffff',
    },
    maxHp: 225,
    startShield: 16,
    moveSpeed: 132,
    mass: 1.08,
    bounciness: 0.96,
    castInterval: 1.6,
    baseDamage: 14,
    ultDamage: 14,
  },
  terra: {
    id: 'terra',
    name: 'Terra',
    shortName: 'TERRA',
    spellName: 'Lança de Rocha',
    ultName: 'Fúria Cristalina',
    description: 'Alta massa e escudos de rocha. Supremo ergue barreira e dispara cristais.',
    palette: {
      outline: '#24120e',
      dark: '#743f39',
      mid: '#b86f50',
      light: '#e4a672',
      highlight: '#ffdfb8',
    },
    maxHp: 255,
    startShield: 42,
    moveSpeed: 112,
    mass: 1.48,
    bounciness: 0.92,
    castInterval: 1.78,
    baseDamage: 17,
    ultDamage: 15,
  },
  vento: {
    id: 'vento',
    name: 'Vento',
    shortName: 'VENTO',
    spellName: 'Lâmina Sônica',
    ultName: 'Poço Gravitacional',
    description: 'Lâminas velozes que ricocheteiam nas paredes. Supremo cria vórtice gravitacional.',
    palette: {
      outline: '#0e2923',
      dark: '#1e6f50',
      mid: '#38b764',
      light: '#a7f070',
      highlight: '#e7ffd4',
    },
    maxHp: 200,
    startShield: 0,
    moveSpeed: 164,
    mass: 0.85,
    bounciness: 1.03,
    castInterval: 1.32,
    baseDamage: 12,
    ultDamage: 18,
  },
  raio: {
    id: 'raio',
    name: 'Raio',
    shortName: 'RAIO',
    spellName: 'Arco Voltaico',
    ultName: 'Tempestade Elétrica',
    description: 'Relâmpagos instantâneos que perfuram escudos e eletrocutam alvos molhados.',
    palette: {
      outline: '#29200b',
      dark: '#b37a10',
      mid: '#feae34',
      light: '#fee761',
      highlight: '#ffffff',
    },
    maxHp: 198,
    startShield: 0,
    moveSpeed: 156,
    mass: 0.9,
    bounciness: 1.01,
    castInterval: 1.45,
    baseDamage: 15,
    ultDamage: 16,
  },
  luz: {
    id: 'luz',
    name: 'Luz',
    shortName: 'LUZ',
    spellName: 'Feixe Solar',
    ultName: 'Prisma Estelar',
    description: 'Feixes solares precisos que aceleram a conjuração. Supremo divide em 5 raios.',
    palette: {
      outline: '#362310',
      dark: '#c28538',
      mid: '#ffcd75',
      light: '#fff2b2',
      highlight: '#ffffff',
    },
    maxHp: 212,
    startShield: 18,
    moveSpeed: 146,
    mass: 0.96,
    bounciness: 0.99,
    castInterval: 1.42,
    baseDamage: 14,
    ultDamage: 12,
  },
  sombra: {
    id: 'sombra',
    name: 'Sombra',
    shortName: 'SOMBRA',
    spellName: 'Orbe do Vácuo',
    ultName: 'Singularidade',
    description: 'Orbes teleguiados que drenam vida. Supremo invoca um buraco negro explosivo.',
    palette: {
      outline: '#160a21',
      dark: '#4a235a',
      mid: '#873e84',
      light: '#d16ba5',
      highlight: '#ffd4f0',
    },
    maxHp: 215,
    startShield: 10,
    moveSpeed: 136,
    mass: 1.02,
    bounciness: 0.97,
    castInterval: 1.62,
    baseDamage: 15,
    ultDamage: 24,
  },
  veneno: {
    id: 'veneno',
    name: 'Veneno',
    shortName: 'VENENO',
    spellName: 'Esfera Ácida',
    ultName: 'Praga de Esporos',
    description: 'Ácido corrosivo que destrói escudos e deixa poças tóxicas. Supremo cura e envenena.',
    palette: {
      outline: '#122614',
      dark: '#25562e',
      mid: '#468232',
      light: '#a7f070',
      highlight: '#e4ff9e',
    },
    maxHp: 222,
    startShield: 10,
    moveSpeed: 134,
    mass: 1.04,
    bounciness: 0.96,
    castInterval: 1.54,
    baseDamage: 13,
    ultDamage: 16,
  },
};

export const ELEMENT_LIST: ElementConfig[] = Object.values(ELEMENTS);

export function getElement(id: ElementId): ElementConfig {
  return ELEMENTS[id];
}
