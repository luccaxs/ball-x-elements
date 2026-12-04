import { BossArchetype, ElementId, MobKind } from './types';

export type DungeonMapId =
  | 'floresta_sombria'
  | 'cripta_gelo'
  | 'forja_cinzas'
  | 'pantano_toxico'
  | 'cidadela_solar'
  | 'abismo_vazio';

export interface DungeonMapDef {
  id: DungeonMapId;
  name: string;
  shortName: string;
  subtitle: string;
  unlockFloor: number;
  dominantElement: ElementId;
  secondaryElement: ElementId;
  mobPool: Exclude<MobKind, 'geode' | 'boss'>[];
  bossArchetype: BossArchetype;
  bossName: string;
  bossRace: string;
  bonusLabel: string;
  goldMult: number;
  chestBonus: number;
  dustMult: number;
  /** Coordenadas percentuais (0..100) no mapa interativo de masmorras */
  mapX: number;
  mapY: number;
  theme: {
    floorA: string;
    floorB: string;
    borderOuter: string;
    borderInner: string;
    trimGold: string;
    ringColor: string;
    torchCore: string;
    torchMid: string;
    torchGlow: string;
    moteA: string;
    moteB: string;
    accentHex: string;
  };
}

export const DUNGEON_MAPS: DungeonMapDef[] = [
  {
    id: 'floresta_sombria',
    name: 'Floresta das Sombras',
    shortName: 'Floresta',
    subtitle: 'Ruínas antigas tomadas por goblins e feras',
    unlockFloor: 1,
    dominantElement: 'vento',
    secondaryElement: 'terra',
    mobPool: ['goblin', 'slime', 'wolf', 'skeleton'],
    bossArchetype: 'orc_king',
    bossName: 'Rei Orc da Mata',
    bossRace: 'Chefe Orc',
    bonusLabel: '+15% Ritmo de Farm',
    goldMult: 1.0,
    chestBonus: 0,
    dustMult: 1.0,
    mapX: 18,
    mapY: 76,
    theme: {
      floorA: '#171c16',
      floorB: '#121712',
      borderOuter: '#222b20',
      borderInner: '#364531',
      trimGold: '#9c8652',
      ringColor: '#4e6346',
      torchCore: '#fff3a1',
      torchMid: '#feae34',
      torchGlow: '#63a84a',
      moteA: '#a7f070',
      moteB: '#dfbe82',
      accentHex: '#68b85c',
    },
  },
  {
    id: 'cripta_gelo',
    name: 'Cripta Glacial',
    shortName: 'Cripta',
    subtitle: 'Catacumbas congeladas guardadas pelo Lich',
    unlockFloor: 3,
    dominantElement: 'agua',
    secondaryElement: 'sombra',
    mobPool: ['skeleton', 'cultist', 'golem', 'wolf'],
    bossArchetype: 'lich',
    bossName: 'Lich do Inverno',
    bossRace: 'Chefe Morto-Vivo',
    bonusLabel: '+30% Fragmentos de Gema',
    goldMult: 1.05,
    chestBonus: 0.04,
    dustMult: 1.3,
    mapX: 48,
    mapY: 64,
    theme: {
      floorA: '#121924',
      floorB: '#0e141d',
      borderOuter: '#1c2738',
      borderInner: '#314663',
      trimGold: '#7ba6c7',
      ringColor: '#3b5c7d',
      torchCore: '#ffffff',
      torchMid: '#73eff7',
      torchGlow: '#1f7ab8',
      moteA: '#a8f2ff',
      moteB: '#63b8e8',
      accentHex: '#5bc8f0',
    },
  },
  {
    id: 'forja_cinzas',
    name: 'Forja das Cinzas',
    shortName: 'Forja',
    subtitle: 'Salões vulcânicos de orcs e demônios',
    unlockFloor: 5,
    dominantElement: 'fogo',
    secondaryElement: 'terra',
    mobPool: ['orc', 'demon', 'golem', 'goblin'],
    bossArchetype: 'demon_lord',
    bossName: 'Senhor da Forja',
    bossRace: 'Chefe Abissal',
    bonusLabel: '+25% Ouro PvE',
    goldMult: 1.25,
    chestBonus: 0.05,
    dustMult: 1.1,
    mapX: 80,
    mapY: 56,
    theme: {
      floorA: '#1d1414',
      floorB: '#160f0f',
      borderOuter: '#2e1d1a',
      borderInner: '#4f3028',
      trimGold: '#c98842',
      ringColor: '#693b2a',
      torchCore: '#fff3a1',
      torchMid: '#ff6e3a',
      torchGlow: '#d93a2b',
      moteA: '#ff8a3d',
      moteB: '#feae34',
      accentHex: '#e85d3c',
    },
  },
  {
    id: 'pantano_toxico',
    name: 'Pântano Corrosivo',
    shortName: 'Pântano',
    subtitle: 'Brejo alquímico repleto de esporos e tesouros',
    unlockFloor: 7,
    dominantElement: 'veneno',
    secondaryElement: 'agua',
    mobPool: ['slime', 'cultist', 'goblin', 'orc'],
    bossArchetype: 'dragon',
    bossName: 'Dragão Pútrido',
    bossRace: 'Chefe Dragão',
    bonusLabel: '+30% Drop de Baús',
    goldMult: 1.15,
    chestBonus: 0.12,
    dustMult: 1.15,
    mapX: 28,
    mapY: 42,
    theme: {
      floorA: '#131c15',
      floorB: '#0e1510',
      borderOuter: '#1d2b1f',
      borderInner: '#304a33',
      trimGold: '#87a85b',
      ringColor: '#3f6340',
      torchCore: '#ecffd6',
      torchMid: '#82f068',
      torchGlow: '#3d8f34',
      moteA: '#99e550',
      moteB: '#5ab552',
      accentHex: '#7be05c',
    },
  },
  {
    id: 'cidadela_solar',
    name: 'Cidadela Dourada',
    shortName: 'Cidadela',
    subtitle: 'Templo imperial banhado em luz e relâmpagos',
    unlockFloor: 10,
    dominantElement: 'luz',
    secondaryElement: 'raio',
    mobPool: ['golem', 'skeleton', 'cultist', 'demon'],
    bossArchetype: 'dragon',
    bossName: 'Dragão Solar',
    bossRace: 'Chefe Dragão',
    bonusLabel: '+35% Ouro · +25% Frag.',
    goldMult: 1.35,
    chestBonus: 0.08,
    dustMult: 1.25,
    mapX: 64,
    mapY: 32,
    theme: {
      floorA: '#1f1b14',
      floorB: '#17140f',
      borderOuter: '#332b1e',
      borderInner: '#594a30',
      trimGold: '#dfbe74',
      ringColor: '#7a653d',
      torchCore: '#ffffff',
      torchMid: '#ffe07d',
      torchGlow: '#d99e32',
      moteA: '#ffe899',
      moteB: '#dfbe82',
      accentHex: '#f0c762',
    },
  },
  {
    id: 'abismo_vazio',
    name: 'Fenda do Abismo',
    shortName: 'Abismo',
    subtitle: 'Dimensão quebrada onde moram os Lordes do Vazio',
    unlockFloor: 13,
    dominantElement: 'sombra',
    secondaryElement: 'raio',
    mobPool: ['demon', 'cultist', 'golem', 'orc'],
    bossArchetype: 'demon_lord',
    bossName: 'Soberano do Vazio',
    bossRace: 'Chefe Abissal',
    bonusLabel: '+45% Baús · +35% Ouro',
    goldMult: 1.35,
    chestBonus: 0.16,
    dustMult: 1.35,
    mapX: 46,
    mapY: 14,
    theme: {
      floorA: '#16101f',
      floorB: '#100b17',
      borderOuter: '#251836',
      borderInner: '#432b63',
      trimGold: '#b88ad9',
      ringColor: '#5a3a82',
      torchCore: '#ffe6ff',
      torchMid: '#d182ff',
      torchGlow: '#7e30b8',
      moteA: '#d182ff',
      moteB: '#73eff7',
      accentHex: '#c475ff',
    },
  },
];

export function getDungeonMap(id: DungeonMapId | undefined): DungeonMapDef {
  return DUNGEON_MAPS.find((m) => m.id === id) ?? DUNGEON_MAPS[0];
}

export function getDungeonMapTier(id: DungeonMapId | undefined): number {
  const idx = DUNGEON_MAPS.findIndex((m) => m.id === id);
  return idx >= 0 ? idx : 0;
}

export function getRecommendedMapForFloor(floor: number): DungeonMapDef {
  let best = DUNGEON_MAPS[0];
  for (const m of DUNGEON_MAPS) {
    if (floor >= m.unlockFloor) best = m;
  }
  return best;
}
