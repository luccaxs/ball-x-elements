import { HeroClassId, HeroSkinId, SpellPalette } from './types';

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  title: string;
  color: string;
  description: string;
  bonusesText: string;
  hpMult: number;
  bonusShield: number;
  damageMultBonus: number;
  castSpeedBonus: number;
  moveSpeedBonus: number;
  critBonus: number;
  lifestealBonus: number;
  skillSummary: [string, string, string];
}

export const HERO_CLASSES: HeroClassDef[] = [
  {
    id: 'conjurador',
    name: 'Conjurador',
    title: 'Arquimago das Sinergias',
    color: '#63d2ff',
    description: 'Domina círculos rúnicos, meteoros elementais e funde Arma + Grimório em Skills Híbridas devastadoras.',
    bonusesText: '+10% Dano Mágico · +15% Carga Supremo · Skill Fundida [3]',
    hpMult: 1.0,
    bonusShield: 0,
    damageMultBonus: 0.1,
    castSpeedBonus: 0.04,
    moveSpeedBonus: 0,
    critBonus: 0.02,
    lifestealBonus: 0,
    skillSummary: ['Técnica Elemental + Pilar', 'Postura do Arquétipo', 'Skill Fundida de Sinergia'],
  },
  {
    id: 'guerreiro',
    name: 'Guerreiro',
    title: 'Cavaleiro Rúnico',
    color: '#e8a848',
    description: 'Tanque brutal que rasga inimigos com cortes colossais em arco, investidas blindadas e espadas orbitais.',
    bonusesText: '+30% HP Máx · +28 Escudo · +12% Dano',
    hpMult: 1.3,
    bonusShield: 28,
    damageMultBonus: 0.12,
    castSpeedBonus: 0,
    moveSpeedBonus: 0.04,
    critBonus: 0.04,
    lifestealBonus: 0.03,
    skillSummary: ['Corte Colossal (Arco 150°)', 'Investida do Bastião (Dash)', 'Ciclone de 3 Lâminas Orbitais'],
  },
  {
    id: 'atirador',
    name: 'Atirador',
    title: 'Patrulheiro Elemental',
    color: '#63c74d',
    description: 'Precisão letal à distância com tiros perfurantes supersônicos, saltos táticos e chuvas de flechas do céu.',
    bonusesText: '+22% Vel. Ataque · +12% Crítico · +10% Vel. Arena',
    hpMult: 0.94,
    bonusShield: 8,
    damageMultBonus: 0.06,
    castSpeedBonus: 0.22,
    moveSpeedBonus: 0.1,
    critBonus: 0.12,
    lifestealBonus: 0,
    skillSummary: ['Disparo Perfurante em Linha', 'Salto Tático + 3 Flechas', 'Chuva de 8 Flechas Celestes'],
  },
  {
    id: 'assassino',
    name: 'Assassino',
    title: 'Lâmina das Sombras',
    color: '#d16ba5',
    description: 'Velocidade extrema com cortes cruzados em X, adagas orbitais e execuções com clones fantasma.',
    bonusesText: '+22% Crítico · +10% Vampirismo · +18% Vel. Arena',
    hpMult: 0.9,
    bonusShield: 0,
    damageMultBonus: 0.08,
    castSpeedBonus: 0.14,
    moveSpeedBonus: 0.18,
    critBonus: 0.22,
    lifestealBonus: 0.1,
    skillSummary: ['Corte em X (Crítico)', 'Véu de Adagas Orbitais', 'Execução Fantasma (3 Dashes)'],
  },
];

export function getHeroClass(id: HeroClassId): HeroClassDef {
  return HERO_CLASSES.find((c) => c.id === id) ?? HERO_CLASSES[0];
}

export interface HeroSkinDef {
  id: HeroSkinId;
  name: string;
  rarityLabel: string;
  color: string;
  accentColor: string;
  bodyPalette: SpellPalette;
  costGold: number;
  freeUnlockHint?: string;
  description: string;
}

export const HERO_SKINS: HeroSkinDef[] = [
  {
    id: 'padrao',
    name: 'Andarilho Rúnico',
    rarityLabel: 'Padrão',
    color: '#c8ab78',
    accentColor: '#e8cfa0',
    bodyPalette: { outline: '#0b090a', dark: '#29272b', mid: '#4e525e', light: '#9aa4b8', highlight: '#e6edf7' },
    costGold: 0,
    description: 'Armadura de aço escurecido com acabamento em bronze antigo — neutra e fiel às suas armas.',
  },
  {
    id: 'paladino',
    name: 'Cavaleiro Solar',
    rarityLabel: 'Rara',
    color: '#f0c85d',
    accentColor: '#fff7c7',
    bodyPalette: { outline: '#1a1207', dark: '#7a561a', mid: '#cfa03c', light: '#f5dc82', highlight: '#fffbe6' },
    costGold: 320,
    description: 'Armadura dourada consagrada, auréola sagrada flutuante e faíscas solares.',
  },
  {
    id: 'cavaleiro_cinzas',
    name: 'Cavaleiro das Cinzas',
    rarityLabel: 'Épica',
    color: '#e05834',
    accentColor: '#ffb35c',
    bodyPalette: { outline: '#0d0909', dark: '#361b18', mid: '#6e2e24', light: '#cf5e36', highlight: '#ffd4a3' },
    costGold: 620,
    description: 'Armadura forjada em ferro carbonizado com elmo Souls-like e visor em brasa viva.',
  },
  {
    id: 'ceifador',
    name: 'Ceifador Abissal',
    rarityLabel: 'Épica',
    color: '#b567d4',
    accentColor: '#e8b3ff',
    bodyPalette: { outline: '#0c0612', dark: '#241038', mid: '#562480', light: '#a45de0', highlight: '#f0d4ff' },
    costGold: 920,
    description: 'Corpo espectral do vazio, capuz sombrio pontudo e olhos violáceos brilhantes.',
  },
  {
    id: 'valquiria',
    name: 'Valquíria Cristalina',
    rarityLabel: 'Lendária',
    color: '#5ad8eb',
    accentColor: '#ffffff',
    bodyPalette: { outline: '#091821', dark: '#174d6b', mid: '#3298c4', light: '#8ceeff', highlight: '#ffffff' },
    costGold: 1350,
    description: 'Armadura de cristal azul-celeste, asas prismáticas animadas e coroa estelar.',
  },
  {
    id: 'soberano_dragao',
    name: 'Soberano Dracônico',
    rarityLabel: 'Mítica',
    color: '#ff4757',
    accentColor: '#ffe07d',
    bodyPalette: { outline: '#170609', dark: '#5e111d', mid: '#b52230', light: '#f25c54', highlight: '#ffe899' },
    costGold: 2200,
    freeUnlockHint: 'Ou conclua 1x o Torneio do Coliseu!',
    description: 'Escamas imperiais carmesim-obsidiana, chifres dourados e asas dracônicas flamejantes.',
  },
];

export function getHeroSkin(id: HeroSkinId): HeroSkinDef {
  return HERO_SKINS.find((s) => s.id === id) ?? HERO_SKINS[0];
}
