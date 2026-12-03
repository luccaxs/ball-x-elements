import {
  ChestCategory,
  ElementId,
  EquipSlot,
  GemKind,
  ItemStatBonuses,
  OwnedGem,
  OwnedItem,
  Rarity,
  ShopOffer,
  SkillId,
  WeaponArchetype,
} from './types';

export const MAX_WEAPON_UPGRADE = 12;

export interface ItemTemplate {
  id: string;
  name: string;
  slot: EquipSlot;
  element?: ElementId;
  archetype?: WeaponArchetype;
  icon: string;
  description: string;
  baseStats: ItemStatBonuses;
}

export const RARITY_META: Record<
  Rarity,
  { label: string; color: string; mult: number; sellBase: number; gemSlots: number; shopPrice: number }
> = {
  comum: { label: 'Comum', color: '#a89f95', mult: 1.0, sellBase: 30, gemSlots: 1, shopPrice: 120 },
  raro: { label: 'Raro', color: '#4d94e0', mult: 1.35, sellBase: 75, gemSlots: 2, shopPrice: 280 },
  epico: { label: 'Épico', color: '#b567d4', mult: 1.78, sellBase: 165, gemSlots: 2, shopPrice: 620 },
  lendario: { label: 'Lendário', color: '#dfbe82', mult: 2.35, sellBase: 350, gemSlots: 3, shopPrice: 1350 },
};

const ZERO: ItemStatBonuses = {
  bonusHp: 0,
  bonusShield: 0,
  damageMult: 0,
  castSpeedMult: 0,
  moveSpeedMult: 0,
  ultChargeMult: 0,
  lifesteal: 0,
  extraProjectiles: 0,
  critChance: 0,
};

function stats(p: Partial<ItemStatBonuses>): ItemStatBonuses {
  return { ...ZERO, ...p };
}

export const WEAPON_TEMPLATES: ItemTemplate[] = [
  {
    id: 'w_fogo_cajado',
    name: 'Cajado das Brasas',
    slot: 'weapon',
    element: 'fogo',
    archetype: 'cajado',
    icon: '🔥',
    description: 'Bolas de Fogo explosivas de alto impacto.',
    baseStats: stats({ damageMult: 0.16, critChance: 0.05 }),
  },
  {
    id: 'w_fogo_cetro',
    name: 'Cetro de Magma',
    slot: 'weapon',
    element: 'fogo',
    archetype: 'cetro',
    icon: '☄️',
    description: 'Lança projétil flamejante extra em leque.',
    baseStats: stats({ damageMult: 0.08, extraProjectiles: 1 }),
  },
  {
    id: 'w_agua_grimorio',
    name: 'Grimório da Maré',
    slot: 'weapon',
    element: 'agua',
    archetype: 'grimorio',
    icon: '🌊',
    description: 'Conjuração acelerada de Orbes de Maré e Nevasca.',
    baseStats: stats({ castSpeedMult: 0.16, ultChargeMult: 0.14, bonusShield: 12 }),
  },
  {
    id: 'w_agua_cajado',
    name: 'Cajado Glacial',
    slot: 'weapon',
    element: 'agua',
    archetype: 'cajado',
    icon: '❄️',
    description: 'Ondas reforçadas e barreira de gelo.',
    baseStats: stats({ damageMult: 0.13, bonusShield: 22 }),
  },
  {
    id: 'w_terra_cajado',
    name: 'Martelo Rúnico',
    slot: 'weapon',
    element: 'terra',
    archetype: 'cajado',
    icon: '🪨',
    description: 'Rochas massivas, muita vida e escudo pesado.',
    baseStats: stats({ damageMult: 0.14, bonusHp: 35, bonusShield: 26 }),
  },
  {
    id: 'w_terra_reliquia',
    name: 'Orbe de Cristal',
    slot: 'weapon',
    element: 'terra',
    archetype: 'reliquia',
    icon: '💎',
    description: 'Dispara fragmentos múltiplos de cristal.',
    baseStats: stats({ bonusShield: 24, extraProjectiles: 1 }),
  },
  {
    id: 'w_vento_cetro',
    name: 'Cetro do Vendaval',
    slot: 'weapon',
    element: 'vento',
    archetype: 'cetro',
    icon: '🌪️',
    description: 'Lâminas Sônicas rápidas e alta mobilidade.',
    baseStats: stats({ castSpeedMult: 0.18, moveSpeedMult: 0.14 }),
  },
  {
    id: 'w_vento_reliquia',
    name: 'Lira Sônica',
    slot: 'weapon',
    element: 'vento',
    archetype: 'reliquia',
    icon: '🍃',
    description: 'Lâminas duplas que ricocheteiam na arena.',
    baseStats: stats({ moveSpeedMult: 0.1, extraProjectiles: 1 }),
  },
  {
    id: 'w_raio_cajado',
    name: 'Vara Voltaica',
    slot: 'weapon',
    element: 'raio',
    archetype: 'cajado',
    icon: '⚡',
    description: 'Relâmpagos instantâneos com alta chance de crítico.',
    baseStats: stats({ damageMult: 0.18, critChance: 0.12 }),
  },
  {
    id: 'w_raio_grimorio',
    name: 'Códice da Tempestade',
    slot: 'weapon',
    element: 'raio',
    archetype: 'grimorio',
    icon: '🌩️',
    description: 'Carrega Tempestade Elétrica rapidamente.',
    baseStats: stats({ castSpeedMult: 0.16, ultChargeMult: 0.24 }),
  },
  {
    id: 'w_luz_cetro',
    name: 'Cetro Solar',
    slot: 'weapon',
    element: 'luz',
    archetype: 'cetro',
    icon: '☀️',
    description: 'Feixes solares precisos com aceleração.',
    baseStats: stats({ damageMult: 0.15, castSpeedMult: 0.14, bonusShield: 14 }),
  },
  {
    id: 'w_luz_reliquia',
    name: 'Prisma Celestial',
    slot: 'weapon',
    element: 'luz',
    archetype: 'reliquia',
    icon: '✨',
    description: 'Multiplica feixes solares e carrega o Supremo.',
    baseStats: stats({ ultChargeMult: 0.22, extraProjectiles: 1 }),
  },
  {
    id: 'w_sombra_grimorio',
    name: 'Grimório do Vácuo',
    slot: 'weapon',
    element: 'sombra',
    archetype: 'grimorio',
    icon: '🌑',
    description: 'Orbes teleguiados com drenagem de vida.',
    baseStats: stats({ damageMult: 0.12, lifesteal: 0.12, ultChargeMult: 0.14 }),
  },
  {
    id: 'w_sombra_reliquia',
    name: 'Foice Abissal',
    slot: 'weapon',
    element: 'sombra',
    archetype: 'reliquia',
    icon: '🔮',
    description: 'Conjura orbes duplos sombrios teleguiados.',
    baseStats: stats({ lifesteal: 0.08, extraProjectiles: 1 }),
  },
  {
    id: 'w_veneno_cajado',
    name: 'Cajado Corrosivo',
    slot: 'weapon',
    element: 'veneno',
    archetype: 'cajado',
    icon: '🧪',
    description: 'Esferas ácidas que derretem armaduras.',
    baseStats: stats({ damageMult: 0.15, bonusHp: 24 }),
  },
  {
    id: 'w_veneno_grimorio',
    name: 'Herbário de Esporos',
    slot: 'weapon',
    element: 'veneno',
    archetype: 'grimorio',
    icon: '🍄',
    description: 'Nuvens tóxicas e cura constante via Supremo.',
    baseStats: stats({ castSpeedMult: 0.14, ultChargeMult: 0.22, bonusHp: 20 }),
  },
];

export const GEAR_TEMPLATES: ItemTemplate[] = [
  {
    id: 'a_tunica_aprendiz',
    name: 'Túnica do Aprendiz',
    slot: 'armor',
    icon: '🧥',
    description: 'Proteção mágica básica com vida extra.',
    baseStats: stats({ bonusHp: 32, bonusShield: 12 }),
  },
  {
    id: 'a_couraca_pedra',
    name: 'Couraça de Obsidiana',
    slot: 'armor',
    icon: '🛡️',
    description: 'Armadura pesada com escudo reforçado.',
    baseStats: stats({ bonusHp: 56, bonusShield: 28 }),
  },
  {
    id: 'a_manto_arcano',
    name: 'Manto Astral',
    slot: 'armor',
    icon: '👘',
    description: 'Defesa equilibrada com velocidade de conjuração.',
    baseStats: stats({ bonusHp: 34, bonusShield: 20, castSpeedMult: 0.1 }),
  },
  {
    id: 'a_veste_cristal',
    name: 'Veste de Cristal',
    slot: 'armor',
    icon: '💠',
    description: 'Escudo rúnico massivo.',
    baseStats: stats({ bonusHp: 28, bonusShield: 46 }),
  },
  {
    id: 'r_anel_impeto',
    name: 'Anel do Ímpeto',
    slot: 'ring',
    icon: '💍',
    description: 'Acelera velocidade de ataque mágico.',
    baseStats: stats({ castSpeedMult: 0.16 }),
  },
  {
    id: 'r_anel_brisa',
    name: 'Anel da Brisa',
    slot: 'ring',
    icon: '🌀',
    description: 'Mais velocidade na arena e cadência.',
    baseStats: stats({ moveSpeedMult: 0.18, castSpeedMult: 0.08 }),
  },
  {
    id: 'r_anel_sanguineo',
    name: 'Anel Vampírico',
    slot: 'ring',
    icon: '🩸',
    description: 'Drena vida dos inimigos ao causar dano.',
    baseStats: stats({ lifesteal: 0.14, bonusHp: 18 }),
  },
  {
    id: 'r_anel_supremo',
    name: 'Selo do Supremo',
    slot: 'ring',
    icon: '⭐',
    description: 'Carrega Poder Supremo muito mais rápido.',
    baseStats: stats({ ultChargeMult: 0.28, critChance: 0.06 }),
  },
  {
    id: 'm_amuleto_rubi',
    name: 'Amuleto de Rubi',
    slot: 'amulet',
    icon: '🔺',
    description: 'Eleva o dano de todos os poderes.',
    baseStats: stats({ damageMult: 0.18, critChance: 0.06 }),
  },
  {
    id: 'm_amuleto_safira',
    name: 'Talismã de Safira',
    slot: 'amulet',
    icon: '🔷',
    description: 'Dano mágico e escudo rúnico.',
    baseStats: stats({ damageMult: 0.1, bonusShield: 28 }),
  },
  {
    id: 'm_amuleto_vital',
    name: 'Coração da Floresta',
    slot: 'amulet',
    icon: '💚',
    description: 'Vida máxima elevada e sustento.',
    baseStats: stats({ bonusHp: 60, lifesteal: 0.07 }),
  },
  {
    id: 'm_amuleto_eco',
    name: 'Pêndulo do Eco',
    slot: 'amulet',
    icon: '⏳',
    description: 'Poder e velocidade de conjuração.',
    baseStats: stats({ damageMult: 0.12, castSpeedMult: 0.12 }),
  },
];

export const ALL_TEMPLATES: ItemTemplate[] = [...WEAPON_TEMPLATES, ...GEAR_TEMPLATES];

export function getTemplate(id: string): ItemTemplate {
  return ALL_TEMPLATES.find((t) => t.id === id) ?? WEAPON_TEMPLATES[0];
}

export function createOwnedItem(templateId: string, rarity: Rarity, upgrade = 0): OwnedItem {
  const tpl = getTemplate(templateId);
  const uid = `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    uid,
    templateId: tpl.id,
    name: tpl.name,
    slot: tpl.slot,
    rarity,
    upgrade,
    element: tpl.element,
    archetype: tpl.archetype,
    icon: tpl.icon,
    description: tpl.description,
    baseStats: { ...tpl.baseStats },
    gemSlots: tpl.slot === 'weapon' ? RARITY_META[rarity].gemSlots : 0,
    socketedGemUids: [],
  };
}

// === GEMAS ===

export interface GemMeta {
  kind: GemKind;
  name: string;
  icon: string;
  color: string;
  statLabel: string;
  perTier: Partial<ItemStatBonuses>;
}

export const GEM_CATALOG: Record<GemKind, GemMeta> = {
  rubi: { kind: 'rubi', name: 'Rubi', icon: '🔴', color: '#df4b4b', statLabel: '+Dano', perTier: { damageMult: 0.1 } },
  safira: { kind: 'safira', name: 'Safira', icon: '🔵', color: '#4990e2', statLabel: '+Vel. Cast', perTier: { castSpeedMult: 0.1 } },
  esmeralda: { kind: 'esmeralda', name: 'Esmeralda', icon: '🟢', color: '#56c473', statLabel: '+HP', perTier: { bonusHp: 38 } },
  topazio: { kind: 'topazio', name: 'Topázio', icon: '🟡', color: '#dfbe82', statLabel: '+Crítico', perTier: { critChance: 0.08, moveSpeedMult: 0.06 } },
  ametista: { kind: 'ametista', name: 'Ametista', icon: '🟣', color: '#b567d4', statLabel: '+Dreno', perTier: { lifesteal: 0.06 } },
  diamante: { kind: 'diamante', name: 'Diamante', icon: '💎', color: '#73eff7', statLabel: '+Ult & Esc.', perTier: { ultChargeMult: 0.14, bonusShield: 18 } },
};

export const GEM_KINDS: GemKind[] = ['rubi', 'safira', 'esmeralda', 'topazio', 'ametista', 'diamante'];

export const GEM_TIER_NAMES: Record<1 | 2 | 3, string> = { 1: 'Bruta', 2: 'Lapidada', 3: 'Radiante' };

export function createGem(kind: GemKind, tier: 1 | 2 | 3 = 1): OwnedGem {
  return { uid: `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, kind, tier };
}

export function getGemStats(gem: OwnedGem): ItemStatBonuses {
  const meta = GEM_CATALOG[gem.kind];
  const mult = gem.tier === 3 ? 2.4 : gem.tier === 2 ? 1.6 : 1.0;
  const out = { ...ZERO };
  if (meta.perTier.bonusHp) out.bonusHp = Math.round(meta.perTier.bonusHp * mult);
  if (meta.perTier.bonusShield) out.bonusShield = Math.round(meta.perTier.bonusShield * mult);
  if (meta.perTier.damageMult) out.damageMult = Number((meta.perTier.damageMult * mult).toFixed(2));
  if (meta.perTier.castSpeedMult) out.castSpeedMult = Number((meta.perTier.castSpeedMult * mult).toFixed(2));
  if (meta.perTier.moveSpeedMult) out.moveSpeedMult = Number((meta.perTier.moveSpeedMult * mult).toFixed(2));
  if (meta.perTier.ultChargeMult) out.ultChargeMult = Number((meta.perTier.ultChargeMult * mult).toFixed(2));
  if (meta.perTier.lifesteal) out.lifesteal = Number((meta.perTier.lifesteal * mult).toFixed(2));
  if (meta.perTier.critChance) out.critChance = Number((meta.perTier.critChance * mult).toFixed(2));
  return out;
}

export function formatGemBonus(gem: OwnedGem): string {
  const s = getGemStats(gem);
  const parts: string[] = [];
  if (s.damageMult) parts.push(`+${Math.round(s.damageMult * 100)}% Dano`);
  if (s.castSpeedMult) parts.push(`+${Math.round(s.castSpeedMult * 100)}% Cast`);
  if (s.bonusHp) parts.push(`+${s.bonusHp} HP`);
  if (s.bonusShield) parts.push(`+${s.bonusShield} Esc`);
  if (s.critChance) parts.push(`+${Math.round(s.critChance * 100)}% Crit`);
  if (s.lifesteal) parts.push(`+${Math.round(s.lifesteal * 100)}% Dreno`);
  if (s.ultChargeMult) parts.push(`+${Math.round(s.ultChargeMult * 100)}% Ult`);
  return parts.join(' ');
}

// === BAÚS POR CATEGORIA ===

export interface ChestConfig {
  id: ChestCategory;
  name: string;
  icon: string;
  cost: number;
  color: string;
  oddsText: string;
  weaponsOnly: boolean;
  weights: Record<Rarity, number>;
}

export const CHEST_CATALOG: ChestConfig[] = [
  { id: 'padrao', name: 'Baú Padrão', icon: '📦', cost: 85, color: '#a89f95', oddsText: 'Comum 65% • Raro 30% • Épico 5%', weaponsOnly: false, weights: { comum: 65, raro: 30, epico: 5, lendario: 0 } },
  { id: 'raro', name: 'Baú Raro', icon: '🔷', cost: 195, color: '#4d94e0', oddsText: 'Raro 72% • Épico 24% • Lendário 4%', weaponsOnly: true, weights: { comum: 0, raro: 72, epico: 24, lendario: 4 } },
  { id: 'epico', name: 'Baú Épico', icon: '💜', cost: 440, color: '#b567d4', oddsText: 'Épico 80% • Lendário 20%', weaponsOnly: true, weights: { comum: 0, raro: 0, epico: 80, lendario: 20 } },
  { id: 'lendario', name: 'Baú Lendário', icon: '👑', cost: 960, color: '#dfbe82', oddsText: '100% Arma Lendária (3 Slots Gema)', weaponsOnly: true, weights: { comum: 0, raro: 0, epico: 0, lendario: 100 } },
];

export function rollChestItem(category: ChestCategory): OwnedItem {
  const cfg = CHEST_CATALOG.find((c) => c.id === category) ?? CHEST_CATALOG[0];
  const roll = Math.random() * 100;
  let acc = 0;
  let rarity: Rarity = 'comum';
  for (const r of ['comum', 'raro', 'epico', 'lendario'] as Rarity[]) {
    acc += cfg.weights[r];
    if (roll <= acc) {
      rarity = r;
      break;
    }
  }
  const pool = cfg.weaponsOnly ? WEAPON_TEMPLATES : Math.random() < 0.55 ? WEAPON_TEMPLATES : GEAR_TEMPLATES;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return createOwnedItem(pick.id, rarity, 0);
}

// === ÁRVORE DE HABILIDADES DINÂMICA EM GRAFO (10 NÓS EM 3 RAMOS) ===

export interface SkillNodeConfig {
  id: SkillId;
  name: string;
  shortName: string;
  icon: string;
  branch: 'core' | 'destruction' | 'arcane' | 'bastion';
  requires?: { id: SkillId; minLevel: number };
  // Posição no grafo visual (coordenadas em % 0..100)
  gx: number;
  gy: number;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  descPerLevel: string;
  color: string;
}

export const SKILL_TREE: SkillNodeConfig[] = [
  // Núcleo Raiz (Topo Centro)
  {
    id: 'root_awaken',
    name: 'Despertar Rúnico',
    shortName: 'Despertar',
    icon: '⚜️',
    branch: 'core',
    gx: 50,
    gy: 13,
    maxLevel: 5,
    baseCost: 35,
    costStep: 25,
    descPerLevel: '+6% Dano & +20 HP Máximo',
    color: '#dfbe82',
  },

  // Ramo 1: Destruição (Esquerda — Carmesim)
  {
    id: 'power',
    name: 'Poder Arcano',
    shortName: 'Poder',
    icon: '🔥',
    branch: 'destruction',
    requires: { id: 'root_awaken', minLevel: 1 },
    gx: 18,
    gy: 38,
    maxLevel: 12,
    baseCost: 50,
    costStep: 35,
    descPerLevel: '+9% Dano Mágico',
    color: '#df4b4b',
  },
  {
    id: 'crit_mastery',
    name: 'Selo Crítico',
    shortName: 'Crítico',
    icon: '🗡️',
    branch: 'destruction',
    requires: { id: 'power', minLevel: 2 },
    gx: 18,
    gy: 63,
    maxLevel: 10,
    baseCost: 75,
    costStep: 45,
    descPerLevel: '+4% Chance Crítica & +4% Dano',
    color: '#df4b4b',
  },
  {
    id: 'multishot',
    name: 'Mais Poderes',
    shortName: 'Multicast',
    icon: '✨',
    branch: 'destruction',
    requires: { id: 'crit_mastery', minLevel: 2 },
    gx: 18,
    gy: 87,
    maxLevel: 2,
    baseCost: 260,
    costStep: 420,
    descPerLevel: '+1 Projétil Extra por Conjuração!',
    color: '#dfbe82',
  },

  // Ramo 2: Ritmo Arcano (Centro — Azul Real)
  {
    id: 'attack_speed',
    name: 'Velocidade de Ataque',
    shortName: 'Vel. Cast',
    icon: '⚡',
    branch: 'arcane',
    requires: { id: 'root_awaken', minLevel: 1 },
    gx: 50,
    gy: 38,
    maxLevel: 12,
    baseCost: 55,
    costStep: 40,
    descPerLevel: '+7% Vel. Conjuração',
    color: '#4990e2',
  },
  {
    id: 'ult_fury',
    name: 'Fúria Suprema',
    shortName: 'Supremo',
    icon: '🌟',
    branch: 'arcane',
    requires: { id: 'attack_speed', minLevel: 2 },
    gx: 50,
    gy: 63,
    maxLevel: 10,
    baseCost: 70,
    costStep: 45,
    descPerLevel: '+11% Carga de Supremo',
    color: '#4990e2',
  },
  {
    id: 'arcane_surge',
    name: 'Sobrecarga Astral',
    shortName: 'Astral',
    icon: '🌀',
    branch: 'arcane',
    requires: { id: 'ult_fury', minLevel: 2 },
    gx: 50,
    gy: 87,
    maxLevel: 8,
    baseCost: 110,
    costStep: 65,
    descPerLevel: '+5% Vel. Mov, +5% Cast & +5% Dreno',
    color: '#73eff7',
  },

  // Ramo 3: Bastião & Fortuna (Direita — Esmeralda)
  {
    id: 'vitality',
    name: 'Vitalidade',
    shortName: 'Vida HP',
    icon: '❤️',
    branch: 'bastion',
    requires: { id: 'root_awaken', minLevel: 1 },
    gx: 82,
    gy: 38,
    maxLevel: 12,
    baseCost: 45,
    costStep: 30,
    descPerLevel: '+42 HP Máximo',
    color: '#56c473',
  },
  {
    id: 'shield',
    name: 'Égide Elemental',
    shortName: 'Escudo',
    icon: '🛡️',
    branch: 'bastion',
    requires: { id: 'vitality', minLevel: 2 },
    gx: 82,
    gy: 63,
    maxLevel: 10,
    baseCost: 60,
    costStep: 40,
    descPerLevel: '+24 Escudo Inicial',
    color: '#56c473',
  },
  {
    id: 'greed',
    name: 'Fortuna do Farm',
    shortName: 'Fortuna',
    icon: '🪙',
    branch: 'bastion',
    requires: { id: 'shield', minLevel: 2 },
    gx: 82,
    gy: 87,
    maxLevel: 10,
    baseCost: 80,
    costStep: 50,
    descPerLevel: '+18% Ouro & XP no Farm',
    color: '#dfbe82',
  },
];

export function getSkillNode(id: SkillId): SkillNodeConfig {
  return SKILL_TREE.find((n) => n.id === id) ?? SKILL_TREE[0];
}

export function getSkillCost(node: SkillNodeConfig, currentLevel: number): number {
  return Math.round(node.baseCost + currentLevel * node.costStep);
}

// === UPGRADES ATÉ +12 ===

export function getEffectiveItemStats(item: OwnedItem): ItemStatBonuses {
  const rMult = RARITY_META[item.rarity].mult;
  const milestone = item.upgrade >= 12 ? 0.35 : item.upgrade >= 9 ? 0.2 : item.upgrade >= 6 ? 0.1 : 0;
  const total = rMult * (1 + item.upgrade * 0.14 + milestone);
  const s = item.baseStats;

  return {
    bonusHp: Math.round(s.bonusHp * total),
    bonusShield: Math.round(s.bonusShield * total),
    damageMult: Number((s.damageMult * total).toFixed(2)),
    castSpeedMult: Number(Math.min(0.85, s.castSpeedMult * total).toFixed(2)),
    moveSpeedMult: Number(Math.min(0.5, s.moveSpeedMult * total).toFixed(2)),
    ultChargeMult: Number(Math.min(1.0, s.ultChargeMult * total).toFixed(2)),
    lifesteal: Number(Math.min(0.35, s.lifesteal * total).toFixed(2)),
    extraProjectiles: s.extraProjectiles + (item.slot === 'weapon' && item.upgrade >= 12 ? 1 : 0),
    critChance: Number(Math.min(0.45, s.critChance * total + (item.upgrade >= 9 ? 0.05 : 0)).toFixed(2)),
  };
}

export function getUpgradeCost(item: OwnedItem): number {
  const rFactor = item.rarity === 'lendario' ? 1.75 : item.rarity === 'epico' ? 1.4 : item.rarity === 'raro' ? 1.18 : 1.0;
  return Math.round((35 + (item.upgrade + 1) * 32 + item.upgrade * item.upgrade * 6) * rFactor);
}

export function getSellValue(item: OwnedItem): number {
  return Math.round(RARITY_META[item.rarity].sellBase * (1 + item.upgrade * 0.28));
}

export function generateWeaponShopOffers(floor: number): ShopOffer[] {
  const shuffled = [...WEAPON_TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 4);
  return shuffled.map((tpl, idx) => {
    const roll = Math.random();
    let rarity: Rarity = 'comum';
    if (idx === 3 && floor >= 4 && roll < 0.28) rarity = 'lendario';
    else if (idx >= 2 && roll < 0.55) rarity = 'epico';
    else if (idx >= 1 || roll < 0.55) rarity = 'raro';
    return { id: `off_${Date.now().toString(36)}_${idx}`, templateId: tpl.id, rarity, price: RARITY_META[rarity].shopPrice, purchased: false };
  });
}

export function rollMobDropItem(floor: number): OwnedItem {
  const roll = Math.random();
  const leg = Math.min(0.12, Math.max(0, (floor - 5) * 0.015));
  const epic = Math.min(0.28, 0.06 + floor * 0.018);
  const rare = Math.min(0.55, 0.28 + floor * 0.025);
  const rarity: Rarity = roll < leg ? 'lendario' : roll < leg + epic ? 'epico' : roll < leg + epic + rare ? 'raro' : 'comum';
  const pool = Math.random() < 0.52 ? WEAPON_TEMPLATES : GEAR_TEMPLATES;
  return createOwnedItem(pool[Math.floor(Math.random() * pool.length)].id, rarity, 0);
}

export function rollRandomGem(floor: number): OwnedGem {
  const kind = GEM_KINDS[Math.floor(Math.random() * GEM_KINDS.length)];
  const r = Math.random();
  const tier: 1 | 2 | 3 = floor >= 6 && r < 0.14 ? 3 : floor >= 3 && r < 0.42 ? 2 : 1;
  return createGem(kind, tier);
}
