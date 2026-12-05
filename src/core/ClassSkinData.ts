import { HeroAscensionId, HeroClassId, HeroSkinId, SpellPalette } from './types';

export const MAX_LEVEL_FOR_REBORN = 20;
export const SKILL_SLOT_UNLOCK_LEVELS: [number, number, number] = [1, 5, 10];

export function isSkillSlotUnlocked(slot: 0 | 1 | 2, heroLevel: number, rebornCount = 0): boolean {
  if (rebornCount > 0) return true;
  return heroLevel >= SKILL_SLOT_UNLOCK_LEVELS[slot];
}

export interface HeroAscensionDef {
  id: HeroAscensionId;
  baseClass: HeroClassId;
  name: string;
  title: string;
  archetypeTag: string;
  color: string;
  secondaryColor: string;
  weaponsText: string;
  starterWeaponTemplateId: string;
  description: string;
  bonusesText: string;
  hpMultBonus: number;
  damageMultBonus: number;
  castSpeedBonus: number;
  critBonus: number;
  lifestealBonus: number;
  bonusShield: number;
  skillPreview: [string, string, string];
}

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
    description: 'Funde Arma e Grimório em magias elementais de alto impacto.',
    bonusesText: '+10% Dano · +15% Supremo · Sinergia',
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
    description: 'Tanque corpo a corpo com cortes em arco e escudo reforçado.',
    bonusesText: '+30% HP · +28 Escudo · +12% Dano',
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
    description: 'Ataques rápidos à distância com flechas perfurantes e chuva aérea.',
    bonusesText: '+22% Vel. Ataque · +12% Ch. Crít. · +10% Vel.',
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
    description: 'Cortes ultrarrápidos, alto crítico, vampirismo e teleporte.',
    bonusesText: '+22% Ch. Crít. · +10% Dreno · +18% Vel.',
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

/**
 * 8 ASCENSÕES DE CLASSE (REBORN NO NV. 20)
 */
export const HERO_ASCENSIONS: HeroAscensionDef[] = [
  // === CONJURADOR ===
  {
    id: 'necromante',
    baseClass: 'conjurador',
    name: 'Necromante',
    title: 'Senhor dos Espectros',
    archetypeTag: 'Invocação · Dreno',
    color: '#c475ff',
    secondaryColor: '#63e078',
    weaponsText: 'Cajado Necrótico · Foice · Grimório',
    starterWeaponTemplateId: 'w_con_cajado_necromante',
    description: 'Invoca espectros orbitais e drena vida em área.',
    bonusesText: '+22% Dano · +12% Dreno · +30 Escudo',
    hpMultBonus: 0.12,
    damageMultBonus: 0.22,
    castSpeedBonus: 0.08,
    critBonus: 0.06,
    lifestealBonus: 0.12,
    bonusShield: 30,
    skillPreview: ['Lança Cadavérica', 'Pacto de Ossos', 'Exército do Abismo'],
  },
  {
    id: 'feiticeiro',
    baseClass: 'conjurador',
    name: 'Feiticeiro',
    title: 'Mestre Elemental',
    archetypeTag: 'Fogo · Cura Arcana',
    color: '#ff8a3d',
    secondaryColor: '#63d2ff',
    weaponsText: 'Backsword · Cajado Fênix · Relíquia',
    starterWeaponTemplateId: 'w_con_backsword_taoista',
    description: 'Combina tornados de fogo, cura e relâmpagos.',
    bonusesText: '+26% Dano · +15% Cast · +10% Ch. Crít.',
    hpMultBonus: 0.08,
    damageMultBonus: 0.26,
    castSpeedBonus: 0.15,
    critBonus: 0.1,
    lifestealBonus: 0.04,
    bonusShield: 24,
    skillPreview: ['Tornado de Fogo', 'Estigma & Cura', 'Julgamento Elemental'],
  },
  // === GUERREIRO ===
  {
    id: 'trojan',
    baseClass: 'guerreiro',
    name: 'Trojan',
    title: 'Colosso Duplo',
    archetypeTag: 'Duas Lâminas · Fúria',
    color: '#ff5233',
    secondaryColor: '#ffe07d',
    weaponsText: 'Sabres · Clava · Machados',
    starterWeaponTemplateId: 'w_war_sabre_tigre',
    description: 'Ataques velozes com duas armas e impacto explosivo.',
    bonusesText: '+28% Dano · +22% Giro · +12% Ch. Crít.',
    hpMultBonus: 0.2,
    damageMultBonus: 0.28,
    castSpeedBonus: 0.22,
    critBonus: 0.12,
    lifestealBonus: 0.06,
    bonusShield: 20,
    skillPreview: ['Corte Sônico', 'Ciclone Trojan', 'Fúria de Hércules'],
  },
  {
    id: 'paladino',
    baseClass: 'guerreiro',
    name: 'Paladino',
    title: 'Templário da Égide',
    archetypeTag: 'Espada Grande · Escudo',
    color: '#f0c85d',
    secondaryColor: '#73eff7',
    weaponsText: 'Espada Grande · Alabarda · Escudo',
    starterWeaponTemplateId: 'w_war_espada_grande_dragao',
    description: 'Defesa sagrada de alto HP, purificação e pilares divinos.',
    bonusesText: '+42% HP · +70 Escudo · +18% Dano',
    hpMultBonus: 0.42,
    damageMultBonus: 0.18,
    castSpeedBonus: 0.08,
    critBonus: 0.06,
    lifestealBonus: 0.04,
    bonusShield: 70,
    skillPreview: ['Corte Sagrado', 'Escudo da Fé', 'Fúria Divina'],
  },
  // === ATIRADOR ===
  {
    id: 'arqueiro_celeste',
    baseClass: 'atirador',
    name: 'Arqueiro Celeste',
    title: 'Senhor dos Ventos',
    archetypeTag: 'Vento · Rajada',
    color: '#63e078',
    secondaryColor: '#fee761',
    weaponsText: 'Arco Fênix · Arco Longo · Aljava',
    starterWeaponTemplateId: 'w_rng_arco_fenix',
    description: 'Disparos em leque, voo evasivo e chuva de flechas.',
    bonusesText: '+28% Cadência · +14% Ch. Crít. · +14% Vel.',
    hpMultBonus: 0.1,
    damageMultBonus: 0.18,
    castSpeedBonus: 0.28,
    critBonus: 0.14,
    lifestealBonus: 0.04,
    bonusShield: 18,
    skillPreview: ['Rajada em Leque', 'Voo Celeste', 'Chuva de Flechas'],
  },
  {
    id: 'corsario',
    baseClass: 'atirador',
    name: 'Corsário',
    title: 'Artilheiro Rúnico',
    archetypeTag: 'Pistola · Artilharia',
    color: '#ffe07d',
    secondaryColor: '#ff5277',
    weaponsText: 'Pistola · Canhão Rúnico · Besta',
    starterWeaponTemplateId: 'w_rng_pistola_corsario',
    description: 'Tiros explosivos de alto crítico e bombardeio aéreo.',
    bonusesText: '+26% Dano · +22% Ch. Crít. · +12% Cadência',
    hpMultBonus: 0.14,
    damageMultBonus: 0.26,
    castSpeedBonus: 0.12,
    critBonus: 0.22,
    lifestealBonus: 0.04,
    bonusShield: 22,
    skillPreview: ['Tiro de Canhão', 'Dash Tático', 'Bombardeio Orbital'],
  },
  // === ASSASSINO ===
  {
    id: 'ninja',
    baseClass: 'assassino',
    name: 'Ninja',
    title: 'Mestre das Katanas',
    archetypeTag: 'Katanas · Névoa',
    color: '#5ad8eb',
    secondaryColor: '#ff4778',
    weaponsText: 'Katanas Duplas · Shurikens',
    starterWeaponTemplateId: 'w_asn_katana_lua',
    description: 'Teleporte cortante, névoa curativa e clones venenosos.',
    bonusesText: '+24% Giro · +22% Ch. Crít. · +10% Dreno',
    hpMultBonus: 0.1,
    damageMultBonus: 0.2,
    castSpeedBonus: 0.24,
    critBonus: 0.22,
    lifestealBonus: 0.1,
    bonusShield: 16,
    skillPreview: ['Lâmina Dupla', 'Névoa Ninja', 'Clones Tóxicos'],
  },
  {
    id: 'renegado',
    baseClass: 'assassino',
    name: 'Renegado',
    title: 'Carrasco Sombrio',
    archetypeTag: 'Katar · Veneno',
    color: '#d16ba5',
    secondaryColor: '#82f068',
    weaponsText: 'Adagas · Garras · Katar',
    starterWeaponTemplateId: 'w_asn_adaga_vibora',
    description: 'Crítico extremo, veneno corrosivo e alto vampirismo.',
    bonusesText: '+24% Dano · +26% Ch. Crít. · +16% Dreno',
    hpMultBonus: 0.12,
    damageMultBonus: 0.24,
    castSpeedBonus: 0.16,
    critBonus: 0.26,
    lifestealBonus: 0.16,
    bonusShield: 12,
    skillPreview: ['Golpe Traiçoeiro', 'Manto Sombrio', 'Sentença Final'],
  },
];

export function getHeroAscension(id: HeroAscensionId | null | undefined): HeroAscensionDef | null {
  if (!id) return null;
  return HERO_ASCENSIONS.find((a) => a.id === id) ?? null;
}

export function getAscensionsForClass(cls: HeroClassId): HeroAscensionDef[] {
  return HERO_ASCENSIONS.filter((a) => a.baseClass === cls);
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
    description: 'Aço escuro com bronze antigo.',
  },
  {
    id: 'paladino',
    name: 'Cavaleiro Solar',
    rarityLabel: 'Rara',
    color: '#f0c85d',
    accentColor: '#fff7c7',
    bodyPalette: { outline: '#1a1207', dark: '#7a561a', mid: '#cfa03c', light: '#f5dc82', highlight: '#fffbe6' },
    costGold: 320,
    description: 'Armadura dourada com auréola solar.',
  },
  {
    id: 'cavaleiro_cinzas',
    name: 'Cavaleiro das Cinzas',
    rarityLabel: 'Épica',
    color: '#e05834',
    accentColor: '#ffb35c',
    bodyPalette: { outline: '#0d0909', dark: '#361b18', mid: '#6e2e24', light: '#cf5e36', highlight: '#ffd4a3' },
    costGold: 620,
    description: 'Ferro carbonizado e visor em brasa.',
  },
  {
    id: 'ceifador',
    name: 'Ceifador Abissal',
    rarityLabel: 'Épica',
    color: '#b567d4',
    accentColor: '#e8b3ff',
    bodyPalette: { outline: '#0c0612', dark: '#241038', mid: '#562480', light: '#a45de0', highlight: '#f0d4ff' },
    costGold: 920,
    description: 'Capuz sombrio e olhos violáceos.',
  },
  {
    id: 'valquiria',
    name: 'Valquíria Cristalina',
    rarityLabel: 'Lendária',
    color: '#5ad8eb',
    accentColor: '#ffffff',
    bodyPalette: { outline: '#091821', dark: '#174d6b', mid: '#3298c4', light: '#8ceeff', highlight: '#ffffff' },
    costGold: 1350,
    description: 'Cristal celeste com asas prismáticas.',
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
