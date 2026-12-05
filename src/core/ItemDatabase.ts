import {
  ChestCategory,
  ElementId,
  EquipSlot,
  GemKind,
  HeroClassId,
  ItemStatBonuses,
  OffhandKind,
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
  heroClass?: HeroClassId;
  element?: ElementId;
  archetype?: WeaponArchetype;
  offhandKind?: OffhandKind;
  icon: string;
  description: string;
  baseStats: ItemStatBonuses;
}

export const RARITY_META: Record<
  Rarity,
  { label: string; color: string; mult: number; sellBase: number; gemSlots: number; shopPrice: number }
> = {
  comum: { label: 'Comum', color: '#a89f95', mult: 1.0, sellBase: 28, gemSlots: 1, shopPrice: 130 },
  raro: { label: 'Raro', color: '#4d94e0', mult: 1.36, sellBase: 72, gemSlots: 2, shopPrice: 310 },
  epico: { label: 'Épico', color: '#b567d4', mult: 1.82, sellBase: 165, gemSlots: 2, shopPrice: 720 },
  lendario: { label: 'Lendário', color: '#dfbe82', mult: 2.42, sellBase: 360, gemSlots: 3, shopPrice: 1550 },
  mitico: { label: 'Mítico', color: '#ff5e4d', mult: 3.15, sellBase: 780, gemSlots: 3, shopPrice: 2950 },
};

export interface LootUnlockTierDef {
  id: number;
  title: string;
  minLevel: number;
  maxLevel: number | null;
  color: string;
  unlockedRarities: Rarity[];
  weights: Record<Rarity, number>;
  unlockedSlots: EquipSlot[];
  unlockedChests: ChestCategory[];
  maxGemTier: 1 | 2 | 3;
  summary: string;
}

export const LOOT_UNLOCK_TIERS: LootUnlockTierDef[] = [
  {
    id: 1,
    title: 'Iniciado',
    minLevel: 1,
    maxLevel: 5,
    color: '#a89f95',
    unlockedRarities: ['comum', 'raro'],
    weights: { comum: 82, raro: 18, epico: 0, lendario: 0, mitico: 0 },
    unlockedSlots: ['weapon', 'grimoire', 'armor', 'boots'],
    unlockedChests: ['padrao'],
    maxGemTier: 1,
    summary: 'Comuns e Raros · Baú Padrão · Arma, Armadura e Botas.',
  },
  {
    id: 2,
    title: 'Veterano',
    minLevel: 6,
    maxLevel: 10,
    color: '#4d94e0',
    unlockedRarities: ['comum', 'raro', 'epico'],
    weights: { comum: 50, raro: 38, epico: 12, lendario: 0, mitico: 0 },
    unlockedSlots: ['weapon', 'grimoire', 'helmet', 'armor', 'boots', 'ring', 'amulet'],
    unlockedChests: ['padrao', 'raro'],
    maxGemTier: 2,
    summary: 'Libera Épicos, Baú Raro, Elmos, Acessórios e Gemas T2.',
  },
  {
    id: 3,
    title: 'Campeão',
    minLevel: 11,
    maxLevel: 15,
    color: '#b567d4',
    unlockedRarities: ['raro', 'epico', 'lendario'],
    weights: { comum: 0, raro: 46, epico: 42, lendario: 12, mitico: 0 },
    unlockedSlots: ['weapon', 'grimoire', 'helmet', 'armor', 'boots', 'ring', 'amulet', 'soul'],
    unlockedChests: ['padrao', 'raro', 'epico'],
    maxGemTier: 2,
    summary: 'Libera Lendários (3 slots) e Baú Épico.',
  },
  {
    id: 4,
    title: 'Grão-Mestre',
    minLevel: 16,
    maxLevel: 20,
    color: '#dfbe82',
    unlockedRarities: ['raro', 'epico', 'lendario', 'mitico'],
    weights: { comum: 0, raro: 20, epico: 48, lendario: 27, mitico: 5 },
    unlockedSlots: ['weapon', 'grimoire', 'helmet', 'armor', 'boots', 'ring', 'amulet', 'soul'],
    unlockedChests: ['padrao', 'raro', 'epico', 'lendario'],
    maxGemTier: 3,
    summary: 'Libera Míticos, Baú Lendário e Gemas T3.',
  },
  {
    id: 5,
    title: 'Soberano',
    minLevel: 21,
    maxLevel: null,
    color: '#ff5e4d',
    unlockedRarities: ['epico', 'lendario', 'mitico'],
    weights: { comum: 0, raro: 0, epico: 34, lendario: 48, mitico: 18 },
    unlockedSlots: ['weapon', 'grimoire', 'helmet', 'armor', 'boots', 'ring', 'amulet', 'soul'],
    unlockedChests: ['padrao', 'raro', 'epico', 'lendario'],
    maxGemTier: 3,
    summary: 'Auge do Arsenal: apenas Épicos, Lendários e alta chance de Relíquias Míticas.',
  },
];

export function getLootUnlockTier(heroLevel: number): LootUnlockTierDef {
  let active = LOOT_UNLOCK_TIERS[0];
  for (const t of LOOT_UNLOCK_TIERS) {
    if (heroLevel >= t.minLevel) active = t;
  }
  return active;
}

export function getNextLootUnlockTier(heroLevel: number): LootUnlockTierDef | null {
  return LOOT_UNLOCK_TIERS.find((t) => t.minLevel > heroLevel) ?? null;
}

export function isChestUnlockedForLevel(cat: ChestCategory, heroLevel: number): boolean {
  const cfg = CHEST_CATALOG.find((c) => c.id === cat);
  return heroLevel >= (cfg?.minHeroLevel ?? 1);
}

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
  // === CONJURADOR ===
  { id: 'w_fogo_cajado', name: 'Cajado das Brasas', slot: 'weapon', heroClass: 'conjurador', element: 'fogo', archetype: 'cajado', icon: 'w_fogo', description: 'Bolas de Fogo explosivas + Barreira Rúnica.', baseStats: stats({ damageMult: 0.16, critChance: 0.05 }) },
  { id: 'w_fogo_cetro', name: 'Cetro de Magma', slot: 'weapon', heroClass: 'conjurador', element: 'fogo', archetype: 'cetro', icon: 'w_fogo', description: 'Disparo flamejante extra + Impulso Cinético.', baseStats: stats({ damageMult: 0.08, extraProjectiles: 1 }) },
  { id: 'w_agua_grimorio', name: 'Grimório da Maré', slot: 'weapon', heroClass: 'conjurador', element: 'agua', archetype: 'grimorio', icon: 'w_agua', description: 'Conjuração acelerada + Ritmo Arcano.', baseStats: stats({ castSpeedMult: 0.16, ultChargeMult: 0.14, bonusShield: 12 }) },
  { id: 'w_agua_cajado', name: 'Cajado Glacial', slot: 'weapon', heroClass: 'conjurador', element: 'agua', archetype: 'cajado', icon: 'w_agua', description: 'Ondas reforçadas + Barreira Rúnica.', baseStats: stats({ damageMult: 0.13, bonusShield: 22 }) },
  { id: 'w_terra_cajado', name: 'Martelo Rúnico', slot: 'weapon', heroClass: 'conjurador', element: 'terra', archetype: 'cajado', icon: 'w_terra', description: 'Rochas massivas, muita vida e escudo.', baseStats: stats({ damageMult: 0.14, bonusHp: 35, bonusShield: 26 }) },
  { id: 'w_terra_reliquia', name: 'Orbe de Cristal', slot: 'weapon', heroClass: 'conjurador', element: 'terra', archetype: 'reliquia', icon: 'w_terra', description: 'Fragmentos extras de cristal + Sifão Vital.', baseStats: stats({ bonusShield: 24, extraProjectiles: 1 }) },
  { id: 'w_vento_cetro', name: 'Cetro do Vendaval', slot: 'weapon', heroClass: 'conjurador', element: 'vento', archetype: 'cetro', icon: 'w_vento', description: 'Lâminas Sônicas rápidas + Impulso Cinético.', baseStats: stats({ castSpeedMult: 0.18, moveSpeedMult: 0.14 }) },
  { id: 'w_vento_reliquia', name: 'Lira Sônica', slot: 'weapon', heroClass: 'conjurador', element: 'vento', archetype: 'reliquia', icon: 'w_vento', description: 'Lâminas duplas ricocheteantes + Sifão Vital.', baseStats: stats({ moveSpeedMult: 0.1, extraProjectiles: 1 }) },
  { id: 'w_raio_cajado', name: 'Vara Voltaica', slot: 'weapon', heroClass: 'conjurador', element: 'raio', archetype: 'cajado', icon: 'w_raio', description: 'Relâmpagos instantâneos com alto crítico.', baseStats: stats({ damageMult: 0.18, critChance: 0.12 }) },
  { id: 'w_raio_grimorio', name: 'Códice da Tempestade', slot: 'weapon', heroClass: 'conjurador', element: 'raio', archetype: 'grimorio', icon: 'w_raio', description: 'Carrega Tempestade Elétrica + Ritmo Arcano.', baseStats: stats({ castSpeedMult: 0.16, ultChargeMult: 0.24 }) },
  { id: 'w_luz_cetro', name: 'Cetro Solar', slot: 'weapon', heroClass: 'conjurador', element: 'luz', archetype: 'cetro', icon: 'w_luz', description: 'Feixes solares ágeis + Impulso Cinético.', baseStats: stats({ damageMult: 0.15, castSpeedMult: 0.14, bonusShield: 14 }) },
  { id: 'w_luz_reliquia', name: 'Prisma Celestial', slot: 'weapon', heroClass: 'conjurador', element: 'luz', archetype: 'reliquia', icon: 'w_luz', description: 'Multiplica feixes solares + Sifão Vital.', baseStats: stats({ ultChargeMult: 0.22, extraProjectiles: 1 }) },
  { id: 'w_sombra_grimorio', name: 'Grimório do Vácuo', slot: 'weapon', heroClass: 'conjurador', element: 'sombra', archetype: 'grimorio', icon: 'w_sombra', description: 'Orbes teleguiados com drenagem + Ritmo Arcano.', baseStats: stats({ damageMult: 0.12, lifesteal: 0.12, ultChargeMult: 0.14 }) },
  { id: 'w_sombra_reliquia', name: 'Foice Abissal', slot: 'weapon', heroClass: 'conjurador', element: 'sombra', archetype: 'reliquia', icon: 'w_sombra', description: 'Orbes duplos sombrios + Sifão Vital.', baseStats: stats({ lifesteal: 0.08, extraProjectiles: 1 }) },
  { id: 'w_veneno_cajado', name: 'Cajado Corrosivo', slot: 'weapon', heroClass: 'conjurador', element: 'veneno', archetype: 'cajado', icon: 'w_veneno', description: 'Ácido que derrete armaduras + Barreira Rúnica.', baseStats: stats({ damageMult: 0.15, bonusHp: 24 }) },
  { id: 'w_veneno_grimorio', name: 'Herbário de Esporos', slot: 'weapon', heroClass: 'conjurador', element: 'veneno', archetype: 'grimorio', icon: 'w_veneno', description: 'Nuvens tóxicas + Ritmo Arcano.', baseStats: stats({ castSpeedMult: 0.14, ultChargeMult: 0.22, bonusHp: 20 }) },
  // Armas especiais de Conjurador
  { id: 'w_con_backsword_taoista', name: 'Backsword Arcana', slot: 'weapon', heroClass: 'conjurador', element: 'luz', archetype: 'espada', icon: 'w_luz', description: 'Lâmina mística de alta cadência.', baseStats: stats({ damageMult: 0.2, castSpeedMult: 0.16, critChance: 0.1 }) },
  { id: 'w_con_cajado_necromante', name: 'Cajado do Necromante', slot: 'weapon', heroClass: 'conjurador', element: 'sombra', archetype: 'reliquia', icon: 'w_sombra', description: 'Dreno vital e poder sombrio.', baseStats: stats({ damageMult: 0.22, lifesteal: 0.14, bonusShield: 18 }) },
  { id: 'w_con_cajado_fenix', name: 'Cajado da Fênix', slot: 'weapon', heroClass: 'conjurador', element: 'fogo', archetype: 'cajado', icon: 'w_fogo', description: 'Chamas imortais de alto dano.', baseStats: stats({ damageMult: 0.24, critChance: 0.1, ultChargeMult: 0.16 }) },
  { id: 'w_con_reliquia_dragao', name: 'Relíquia do Dragão', slot: 'weapon', heroClass: 'conjurador', element: 'raio', archetype: 'reliquia', icon: 'w_raio', description: 'Projétil extra e alto crítico.', baseStats: stats({ damageMult: 0.16, extraProjectiles: 1, critChance: 0.12 }) },

  // === GUERREIRO (ESPADAS, ESPADAS GRANDES, SABRES, MACHADOS, CLAVAS & ALABARDAS) ===
  { id: 'w_war_espada_ferro', name: 'Espada Rúnica', slot: 'weapon', heroClass: 'guerreiro', element: 'fogo', archetype: 'espada', icon: 'w_war', description: 'Lâmina temperada de aço e brasa para cortes colossais.', baseStats: stats({ damageMult: 0.18, bonusHp: 40, critChance: 0.06 }) },
  { id: 'w_war_espada_grande_dragao', name: 'Espada Grande do Dragão', slot: 'weapon', heroClass: 'guerreiro', element: 'fogo', archetype: 'espada_grande', icon: 'w_war', description: 'Montante colossal de alcance extremo e impacto devastador.', baseStats: stats({ damageMult: 0.28, bonusHp: 58, critChance: 0.1 }) },
  { id: 'w_war_montante_solar', name: 'Montante do Paladino', slot: 'weapon', heroClass: 'guerreiro', element: 'luz', archetype: 'espada_grande', icon: 'w_war', description: 'Espada grande consagrada com escudo divino reforçado.', baseStats: stats({ damageMult: 0.24, bonusHp: 52, bonusShield: 36 }) },
  { id: 'w_war_sabre_tigre', name: 'Sabre do Tigre Branco', slot: 'weapon', heroClass: 'guerreiro', element: 'vento', archetype: 'sabre', icon: 'w_war', description: 'Lâmina curva lendária de Trojan com giro ultrarrápido.', baseStats: stats({ damageMult: 0.22, castSpeedMult: 0.2, critChance: 0.12 }) },
  { id: 'w_war_clava_hercules', name: 'Clava de Hércules', slot: 'weapon', heroClass: 'guerreiro', element: 'terra', archetype: 'clava', icon: 'w_war', description: 'Maça brutal de Trojan com empurrão massivo e vida alta.', baseStats: stats({ damageMult: 0.26, bonusHp: 68, bonusShield: 24 }) },
  { id: 'w_war_machado_trovao', name: 'Machado do Trovão', slot: 'weapon', heroClass: 'guerreiro', element: 'raio', archetype: 'machado', icon: 'w_war', description: 'Machado brutal que amplifica críticos e fúria.', baseStats: stats({ damageMult: 0.24, critChance: 0.12, bonusHp: 28 }) },
  { id: 'w_war_machado_executor', name: 'Machado do Executor', slot: 'weapon', heroClass: 'guerreiro', element: 'sombra', archetype: 'machado', icon: 'w_war', description: 'Lâmina pesada sombria que ceifa vida em cada golpe.', baseStats: stats({ damageMult: 0.25, lifesteal: 0.12, critChance: 0.1 }) },
  { id: 'w_war_alabarda_imperial', name: 'Alabarda Imperial', slot: 'weapon', heroClass: 'guerreiro', element: 'agua', archetype: 'alabarda', icon: 'w_war', description: 'Lança longa de haste pesada com o maior alcance da arena.', baseStats: stats({ damageMult: 0.22, bonusHp: 54, bonusShield: 30 }) },
  { id: 'w_war_lamina_gelo', name: 'Lâmina Glacial', slot: 'weapon', heroClass: 'guerreiro', element: 'agua', archetype: 'espada', icon: 'w_war', description: 'Espada congelante de aço azul e defesa sólida.', baseStats: stats({ damageMult: 0.16, bonusHp: 45, bonusShield: 26 }) },
  { id: 'w_war_espada_abissal', name: 'Espada do Eclipse', slot: 'weapon', heroClass: 'guerreiro', element: 'sombra', archetype: 'espada', icon: 'w_war', description: 'Espada maldita que drena vida a cada golpe.', baseStats: stats({ damageMult: 0.2, lifesteal: 0.1, critChance: 0.08 }) },

  // === ATIRADOR (ARCOS, BESTAS & PISTOLAS RÚNICAS) ===
  { id: 'w_rng_arco_cacador', name: 'Arco do Caçador', slot: 'weapon', heroClass: 'atirador', element: 'vento', archetype: 'arco', icon: 'w_rng', description: 'Disparos velozes e precisos.', baseStats: stats({ castSpeedMult: 0.2, critChance: 0.08, moveSpeedMult: 0.1 }) },
  { id: 'w_rng_arco_fenix', name: 'Arco da Fênix', slot: 'weapon', heroClass: 'atirador', element: 'fogo', archetype: 'arco', icon: 'w_rng', description: 'Rajadas flamejantes de alto crítico.', baseStats: stats({ damageMult: 0.22, castSpeedMult: 0.22, critChance: 0.12 }) },
  { id: 'w_rng_arco_solar', name: 'Arco Solar', slot: 'weapon', heroClass: 'atirador', element: 'luz', archetype: 'arco', icon: 'w_rng', description: 'Flechas radiantes com dano perfurante elevado.', baseStats: stats({ damageMult: 0.18, castSpeedMult: 0.14, critChance: 0.1 }) },
  { id: 'w_rng_besta_voltaica', name: 'Besta Voltaica', slot: 'weapon', heroClass: 'atirador', element: 'raio', archetype: 'besta', icon: 'w_rng', description: 'Besta mecânica de alto impacto crítico e rajada.', baseStats: stats({ damageMult: 0.22, critChance: 0.15 }) },
  { id: 'w_rng_besta_dragao', name: 'Besta do Dragão Azul', slot: 'weapon', heroClass: 'atirador', element: 'agua', archetype: 'besta', icon: 'w_rng', description: 'Dispara virotes glaciais duplos de altíssima cadência.', baseStats: stats({ damageMult: 0.18, extraProjectiles: 1, bonusShield: 22 }) },
  { id: 'w_rng_pistola_corsario', name: 'Pistola do Corsário', slot: 'weapon', heroClass: 'atirador', element: 'raio', archetype: 'pistola', icon: 'w_rng', description: 'Arma de fogo rúnica do Corsário com crítico explosivo.', baseStats: stats({ damageMult: 0.26, critChance: 0.18, moveSpeedMult: 0.08 }) },
  { id: 'w_rng_canhao_solar', name: 'Canhão Rúnico Solar', slot: 'weapon', heroClass: 'atirador', element: 'luz', archetype: 'pistola', icon: 'w_rng', description: 'Disparos pesados solares que rasgam escudos e hordas.', baseStats: stats({ damageMult: 0.28, critChance: 0.14, ultChargeMult: 0.18 }) },
  { id: 'w_rng_arco_glacial', name: 'Arco de Geada', slot: 'weapon', heroClass: 'atirador', element: 'agua', archetype: 'arco', icon: 'w_rng', description: 'Dispara flechas de gelo que desaceleram hordas.', baseStats: stats({ damageMult: 0.15, castSpeedMult: 0.16, bonusShield: 16 }) },
  { id: 'w_rng_besta_veneno', name: 'Besta Peçonhenta', slot: 'weapon', heroClass: 'atirador', element: 'veneno', archetype: 'besta', icon: 'w_rng', description: 'Virotes tóxicos com disparo extra.', baseStats: stats({ damageMult: 0.12, extraProjectiles: 1, lifesteal: 0.05 }) },

  // === ASSASSINO (ADAGAS, KATANAS & GARRAS) ===
  { id: 'w_asn_adaga_sombras', name: 'Adaga das Sombras', slot: 'weapon', heroClass: 'assassino', element: 'sombra', archetype: 'adaga', icon: 'w_asn', description: 'Lâmina silenciosa de alto crítico e vampirismo.', baseStats: stats({ damageMult: 0.15, critChance: 0.14, lifesteal: 0.08 }) },
  { id: 'w_asn_katana_lua', name: 'Katana da Lua Sangrenta', slot: 'weapon', heroClass: 'assassino', element: 'sombra', archetype: 'katana', icon: 'w_asn', description: 'Katana longa do Ninja com alcance superior e crítico letal.', baseStats: stats({ damageMult: 0.22, castSpeedMult: 0.2, critChance: 0.18 }) },
  { id: 'w_asn_katana_vento', name: 'Katana do Vento Cortante', slot: 'weapon', heroClass: 'assassino', element: 'vento', archetype: 'katana', icon: 'w_asn', description: 'Lâmina japonesa veloz que multiplica a velocidade de giro.', baseStats: stats({ damageMult: 0.18, castSpeedMult: 0.24, moveSpeedMult: 0.14 }) },
  { id: 'w_asn_adaga_vibora', name: 'Adaga da Víbora Real', slot: 'weapon', heroClass: 'assassino', element: 'veneno', archetype: 'adaga', icon: 'w_asn', description: 'Adaga lendária do Renegado com veneno letal e dreno.', baseStats: stats({ damageMult: 0.22, critChance: 0.16, lifesteal: 0.12 }) },
  { id: 'w_asn_presa_veneno', name: 'Presa Venenosa', slot: 'weapon', heroClass: 'assassino', element: 'veneno', archetype: 'adaga', icon: 'w_asn', description: 'Adaga curva banhada em ácido mortal.', baseStats: stats({ damageMult: 0.16, castSpeedMult: 0.16, lifesteal: 0.06 }) },
  { id: 'w_asn_garra_carmesim', name: 'Garra Carmesim', slot: 'weapon', heroClass: 'assassino', element: 'fogo', archetype: 'garra', icon: 'w_asn', description: 'Garras incandescentes de cortes ultrarrápidos.', baseStats: stats({ damageMult: 0.18, critChance: 0.16, moveSpeedMult: 0.12 }) },
  { id: 'w_asn_lamina_relampago', name: 'Katar Voltaica', slot: 'weapon', heroClass: 'assassino', element: 'raio', archetype: 'garra', icon: 'w_asn', description: 'Katar elétrica que multiplica golpes críticos.', baseStats: stats({ castSpeedMult: 0.2, critChance: 0.18 }) },
];

export const GEAR_TEMPLATES: ItemTemplate[] = [
  // Elmos (Cabeça)
  { id: 'h_capuz_novico', name: 'Capuz do Noviço', slot: 'helmet', icon: 'h_capuz', description: 'Proteção leve que acelera a recarga mental.', baseStats: stats({ bonusHp: 22, castSpeedMult: 0.08 }) },
  { id: 'h_elmo_ferro', name: 'Elmo de Ferro Rúnico', slot: 'helmet', icon: 'h_elmo', description: 'Elmo fechado de aço pesado com vida e escudo.', baseStats: stats({ bonusHp: 44, bonusShield: 22 }) },
  { id: 'h_coroa_arcana', name: 'Coroa Arcana', slot: 'helmet', icon: 'h_coroa', description: 'Amplifica dano mágico e crítico.', baseStats: stats({ damageMult: 0.14, critChance: 0.08, bonusHp: 24 }) },
  { id: 'h_diadema_eclipse', name: 'Diadema do Eclipse', slot: 'helmet', icon: 'h_diadema', description: 'Drena vitalidade e acelera o Supremo.', baseStats: stats({ damageMult: 0.12, lifesteal: 0.08, ultChargeMult: 0.18 }) },
  // Armaduras (Peito)
  { id: 'a_tunica_aprendiz', name: 'Túnica do Aprendiz', slot: 'armor', icon: 'a_tunica', description: 'Proteção mágica básica com vida extra.', baseStats: stats({ bonusHp: 32, bonusShield: 12 }) },
  { id: 'a_couraca_pedra', name: 'Couraça de Obsidiana', slot: 'armor', icon: 'a_couraca', description: 'Armadura pesada com escudo reforçado.', baseStats: stats({ bonusHp: 56, bonusShield: 28 }) },
  { id: 'a_manto_arcano', name: 'Manto Astral', slot: 'armor', icon: 'a_manto', description: 'Defesa equilibrada com velocidade de conjuração.', baseStats: stats({ bonusHp: 34, bonusShield: 20, castSpeedMult: 0.1 }) },
  { id: 'a_veste_cristal', name: 'Veste de Cristal', slot: 'armor', icon: 'a_veste', description: 'Escudo rúnico massivo.', baseStats: stats({ bonusHp: 28, bonusShield: 46 }) },
  // Botas (Pés)
  { id: 'b_botas_viajante', name: 'Botas do Viajante', slot: 'boots', icon: 'b_viajante', description: 'Aumenta mobilidade e estabilidade na arena.', baseStats: stats({ moveSpeedMult: 0.14, bonusHp: 20 }) },
  { id: 'b_grevas_aco', name: 'Grevas de Aço', slot: 'boots', icon: 'b_grevas', description: 'Botas blindadas com defesa e impacto firme.', baseStats: stats({ moveSpeedMult: 0.08, bonusHp: 40, bonusShield: 18 }) },
  { id: 'b_botas_vento', name: 'Botas do Vendaval', slot: 'boots', icon: 'b_vento', description: 'Alta velocidade de movimento e giro da arma.', baseStats: stats({ moveSpeedMult: 0.2, castSpeedMult: 0.12 }) },
  { id: 'b_passos_sombrios', name: 'Passos Sombrios', slot: 'boots', icon: 'b_sombrio', description: 'Agilidade letal com crítico e roubo de vida.', baseStats: stats({ moveSpeedMult: 0.16, critChance: 0.1, lifesteal: 0.06 }) },
  // Acessórios (Anéis & Amuletos)
  { id: 'r_anel_impeto', name: 'Anel do Ímpeto', slot: 'ring', icon: 'r_impeto', description: 'Acelera velocidade de ataque mágico.', baseStats: stats({ castSpeedMult: 0.16 }) },
  { id: 'r_anel_brisa', name: 'Anel da Brisa', slot: 'ring', icon: 'r_brisa', description: 'Mais velocidade na arena e cadência.', baseStats: stats({ moveSpeedMult: 0.18, castSpeedMult: 0.08 }) },
  { id: 'r_anel_sanguineo', name: 'Anel Vampírico', slot: 'ring', icon: 'r_sangue', description: 'Drena vida dos inimigos ao causar dano.', baseStats: stats({ lifesteal: 0.14, bonusHp: 18 }) },
  { id: 'r_anel_supremo', name: 'Selo do Supremo', slot: 'ring', icon: 'r_supremo', description: 'Carrega Poder Supremo muito mais rápido.', baseStats: stats({ ultChargeMult: 0.28, critChance: 0.06 }) },
  { id: 'm_amuleto_rubi', name: 'Amuleto de Rubi', slot: 'amulet', icon: 'm_rubi', description: 'Eleva o dano de todos os poderes.', baseStats: stats({ damageMult: 0.18, critChance: 0.06 }) },
  { id: 'm_amuleto_safira', name: 'Talismã de Safira', slot: 'amulet', icon: 'm_safira', description: 'Dano mágico e escudo rúnico.', baseStats: stats({ damageMult: 0.1, bonusShield: 28 }) },
  { id: 'm_amuleto_vital', name: 'Coração da Floresta', slot: 'amulet', icon: 'm_vital', description: 'Vida máxima elevada e sustento.', baseStats: stats({ bonusHp: 60, lifesteal: 0.07 }) },
  { id: 'm_amuleto_eco', name: 'Pêndulo do Eco', slot: 'amulet', icon: 'm_eco', description: 'Poder e velocidade de conjuração.', baseStats: stats({ damageMult: 0.12, castSpeedMult: 0.12 }) },
];

export const GRIMOIRE_TEMPLATES: ItemTemplate[] = [
  // === MÃO SECUNDÁRIA: CONJURADOR (GRIMÓRIOS ELEMENTAIS) ===
  { id: 'g_fogo', name: 'Grimório das Brasas', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'fogo', icon: 'g_fogo', description: 'Funde Fogo à sua Arma criando Sinergias Ígneas!', baseStats: stats({ damageMult: 0.12, critChance: 0.05 }) },
  { id: 'g_agua', name: 'Grimório das Marés', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'agua', icon: 'g_agua', description: 'Funde Água à sua Arma (ex: Fogo+Água = Vapor!).', baseStats: stats({ castSpeedMult: 0.12, bonusShield: 16 }) },
  { id: 'g_terra', name: 'Grimório Tectônico', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'terra', icon: 'g_terra', description: 'Funde Terra à sua Arma (ex: Fogo+Terra = Magma!).', baseStats: stats({ bonusHp: 42, bonusShield: 22 }) },
  { id: 'g_vento', name: 'Grimório dos Zéfiros', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'vento', icon: 'g_vento', description: 'Funde Vento à sua Arma (ex: Água+Vento = Nevasca!).', baseStats: stats({ castSpeedMult: 0.14, moveSpeedMult: 0.12 }) },
  { id: 'g_raio', name: 'Grimório da Tormenta', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'raio', icon: 'g_raio', description: 'Funde Raio à sua Arma (ex: Fogo+Raio = Plasma!).', baseStats: stats({ damageMult: 0.1, critChance: 0.09, ultChargeMult: 0.14 }) },
  { id: 'g_luz', name: 'Grimório Solar', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'luz', icon: 'g_luz', description: 'Funde Luz à sua Arma (ex: Luz+Sombra = Eclipse!).', baseStats: stats({ bonusHp: 28, ultChargeMult: 0.18, damageMult: 0.08 }) },
  { id: 'g_sombra', name: 'Grimório do Abismo', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'sombra', icon: 'g_sombra', description: 'Funde Sombra à sua Arma (Chamas Negras / Eclipse!).', baseStats: stats({ damageMult: 0.11, lifesteal: 0.09 }) },
  { id: 'g_veneno', name: 'Grimório Pestilento', slot: 'grimoire', heroClass: 'conjurador', offhandKind: 'grimorio', element: 'veneno', icon: 'g_veneno', description: 'Funde Veneno à sua Arma (ex: Sombra+Veneno = Praga!).', baseStats: stats({ damageMult: 0.1, bonusHp: 26, lifesteal: 0.05 }) },

  // === MÃO SECUNDÁRIA: GUERREIRO (ESCUDOS & ESPADAS SECUNDÁRIAS) ===
  { id: 'o_war_escudo_aco', name: 'Escudo de Aço', slot: 'grimoire', heroClass: 'guerreiro', offhandKind: 'escudo', element: 'terra', icon: 'o_war_sh', description: 'Ativa Sinergia Guardião da Égide (Escudo + Contra-Golpe).', baseStats: stats({ bonusHp: 52, bonusShield: 36 }) },
  { id: 'o_war_escudo_egide', name: 'Égide Dourada', slot: 'grimoire', heroClass: 'guerreiro', offhandKind: 'escudo', element: 'luz', icon: 'o_war_sh', description: 'Escudo consagrado de altíssima defesa e contra-ataque.', baseStats: stats({ bonusHp: 64, bonusShield: 46, ultChargeMult: 0.12 }) },
  { id: 'o_war_espada_dupla', name: 'Espada Gêmea Rubra', slot: 'grimoire', heroClass: 'guerreiro', offhandKind: 'espada_sec', element: 'fogo', icon: 'o_war_dw', description: 'Ativa Sinergia Fúria das Duas Lâminas (Dual Wield!).', baseStats: stats({ damageMult: 0.16, castSpeedMult: 0.14, critChance: 0.08 }) },
  { id: 'o_war_lamina_tempestade', name: 'Lâmina Gêmea Voltaica', slot: 'grimoire', heroClass: 'guerreiro', offhandKind: 'espada_sec', element: 'raio', icon: 'o_war_dw', description: 'Segunda espada elétrica para ataques duplos frenéticos.', baseStats: stats({ damageMult: 0.14, castSpeedMult: 0.18, critChance: 0.1 }) },

  // === MÃO SECUNDÁRIA: ATIRADOR (ALJAVAS & LUNETAS) ===
  { id: 'o_rng_aljava_vento', name: 'Aljava dos Zéfiros', slot: 'grimoire', heroClass: 'atirador', offhandKind: 'aljava', element: 'vento', icon: 'o_rng_qv', description: 'Ativa Sinergia Rajada Infinita (+1 Flecha Extra + Chuva!).', baseStats: stats({ castSpeedMult: 0.16, moveSpeedMult: 0.1, damageMult: 0.08 }) },
  { id: 'o_rng_aljava_fogo', name: 'Aljava Incendiária', slot: 'grimoire', heroClass: 'atirador', offhandKind: 'aljava', element: 'fogo', icon: 'o_rng_qv', description: 'Flechas flamejantes em rajada contínua.', baseStats: stats({ damageMult: 0.14, castSpeedMult: 0.14, critChance: 0.06 }) },
  { id: 'o_rng_luneta_precisao', name: 'Luneta do Falcão', slot: 'grimoire', heroClass: 'atirador', offhandKind: 'luneta', element: 'luz', icon: 'o_rng_sc', description: 'Ativa Sinergia Atirador de Elite (Sniper Crítico + Laser!).', baseStats: stats({ damageMult: 0.18, critChance: 0.16 }) },
  { id: 'o_rng_luneta_astral', name: 'Mira Astral', slot: 'grimoire', heroClass: 'atirador', offhandKind: 'luneta', element: 'raio', icon: 'o_rng_sc', description: 'Luneta rúnica de precisão extrema e carga suprema.', baseStats: stats({ damageMult: 0.16, critChance: 0.18, ultChargeMult: 0.16 }) },

  // === MÃO SECUNDÁRIA: ASSASSINO (ADAGAS SECUNDÁRIAS & FRASCOS DE VENENO) ===
  { id: 'o_asn_adaga_gemea', name: 'Adaga Gêmea do Vácuo', slot: 'grimoire', heroClass: 'assassino', offhandKind: 'adaga_sec', element: 'sombra', icon: 'o_asn_dw', description: 'Ativa Sinergia Lâminas Gêmeas (Crítico + Execução!).', baseStats: stats({ damageMult: 0.14, critChance: 0.15, castSpeedMult: 0.12 }) },
  { id: 'o_asn_adaga_sangue', name: 'Punhal Sanguíneo', slot: 'grimoire', heroClass: 'assassino', offhandKind: 'adaga_sec', element: 'fogo', icon: 'o_asn_dw', description: 'Segunda adaga carmesim com alto crítico e vampirismo.', baseStats: stats({ damageMult: 0.15, critChance: 0.12, lifesteal: 0.09 }) },
  { id: 'o_asn_frasco_praga', name: 'Frasco da Praga', slot: 'grimoire', heroClass: 'assassino', offhandKind: 'veneno', element: 'veneno', icon: 'o_asn_ps', description: 'Ativa Sinergia Ceifador Tóxico (Poças Ácidas + Dreno!).', baseStats: stats({ damageMult: 0.12, lifesteal: 0.12, bonusHp: 28 }) },
  { id: 'o_asn_ampola_abismo', name: 'Ampola do Abismo', slot: 'grimoire', heroClass: 'assassino', offhandKind: 'veneno', element: 'sombra', icon: 'o_asn_ps', description: 'Elixir sombrio que corrói inimigos e sustenta o assassino.', baseStats: stats({ damageMult: 0.14, lifesteal: 0.14, ultChargeMult: 0.14 }) },
  { id: 'o_asn_katana_curta', name: 'Katana Curta Gêmea', slot: 'grimoire', heroClass: 'assassino', offhandKind: 'adaga_sec', element: 'vento', icon: 'o_asn_dw', description: 'Segunda lâmina ninja de vento para combos ultrarrápidos.', baseStats: stats({ damageMult: 0.15, castSpeedMult: 0.18, critChance: 0.14 }) },
  { id: 'o_war_sabre_dragao', name: 'Sabre Gêmeo do Dragão', slot: 'grimoire', heroClass: 'guerreiro', offhandKind: 'espada_sec', element: 'fogo', icon: 'o_war_dw', description: 'Sabre secundário de Trojan forjado em fogo dracônico.', baseStats: stats({ damageMult: 0.18, castSpeedMult: 0.16, critChance: 0.1 }) },
  { id: 'o_rng_aljava_dragao', name: 'Aljava do Dragão', slot: 'grimoire', heroClass: 'atirador', offhandKind: 'aljava', element: 'raio', icon: 'o_rng_qv', description: 'Flechas voltaicas em rajada.', baseStats: stats({ damageMult: 0.14, castSpeedMult: 0.18, critChance: 0.1 }) },
  { id: 'o_rng_luneta_corsario', name: 'Luneta do Corsário', slot: 'grimoire', heroClass: 'atirador', offhandKind: 'luneta', element: 'sombra', icon: 'o_rng_sc', description: 'Mira sombria de Corsário com alto crítico e dreno.', baseStats: stats({ damageMult: 0.18, critChance: 0.18, lifesteal: 0.06 }) },
];

export const ALL_TEMPLATES: ItemTemplate[] = [...WEAPON_TEMPLATES, ...GRIMOIRE_TEMPLATES, ...GEAR_TEMPLATES];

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
    heroClass: tpl.heroClass,
    element: tpl.element,
    archetype: tpl.archetype,
    offhandKind: tpl.offhandKind,
    icon: tpl.icon,
    description: tpl.description,
    baseStats: { ...tpl.baseStats },
    gemSlots: tpl.slot === 'weapon' ? RARITY_META[rarity].gemSlots : 0,
    socketedGemUids: [],
  };
}

// === ALMAS LENDÁRIAS (EXCLUSIVAS DA CONCLUSÃO DO COLISEU!) ===

const SOUL_ARCHETYPES: { name: string; icon: string; desc: string; focus: Partial<ItemStatBonuses> }[] = [
  {
    name: 'Alma das Cinzas',
    icon: '👻',
    desc: 'Forjada no 1º Coliseu. Eleva poder ofensivo e vitalidade.',
    focus: { bonusHp: 45, damageMult: 0.12, critChance: 0.05 },
  },
  {
    name: 'Alma da Maré Eterna',
    icon: '💠',
    desc: 'Essência do 2º Coliseu. Acelera conjuração e escudo arcano.',
    focus: { bonusShield: 36, castSpeedMult: 0.12, ultChargeMult: 0.14 },
  },
  {
    name: 'Alma do Colosso',
    icon: '🗿',
    desc: 'Relíquia do 3º Coliseu. Bastião lendário de vida e dano.',
    focus: { bonusHp: 85, bonusShield: 45, damageMult: 0.15 },
  },
  {
    name: 'Alma da Tempestade',
    icon: '⚡',
    desc: 'Núcleo do 4º Coliseu. Cadência, crítico e carga suprema.',
    focus: { damageMult: 0.16, castSpeedMult: 0.14, critChance: 0.09 },
  },
  {
    name: 'Alma do Eclipse',
    icon: '🌑',
    desc: 'Essência sombria do 5º Coliseu. Dreno vital e poder absoluto.',
    focus: { bonusHp: 75, damageMult: 0.2, lifesteal: 0.09, ultChargeMult: 0.18 },
  },
  {
    name: 'Alma Primordial',
    icon: '👑',
    desc: 'Alma suprema das dificuldades lendárias do Coliseu.',
    focus: { bonusHp: 100, bonusShield: 55, damageMult: 0.22, castSpeedMult: 0.15, critChance: 0.1 },
  },
];

export function createColiseumSoul(difficulty: number): OwnedItem {
  const arch = SOUL_ARCHETYPES[Math.min(SOUL_ARCHETYPES.length - 1, difficulty - 1)];
  // Escala progressivamente conforme a Dificuldade do Coliseu!
  const tierScale = 1 + (difficulty - 1) * 0.28;
  const f = arch.focus;
  const baseStats = stats({
    bonusHp: Math.round((f.bonusHp ?? 30) * tierScale),
    bonusShield: Math.round((f.bonusShield ?? 18) * tierScale),
    damageMult: Number(((f.damageMult ?? 0.1) * tierScale).toFixed(2)),
    castSpeedMult: Number(Math.min(0.45, (f.castSpeedMult ?? 0.06) * tierScale).toFixed(2)),
    ultChargeMult: Number(Math.min(0.55, (f.ultChargeMult ?? 0.08) * tierScale).toFixed(2)),
    lifesteal: Number(Math.min(0.22, (f.lifesteal ?? 0.03) * tierScale).toFixed(2)),
    critChance: Number(Math.min(0.28, (f.critChance ?? 0.04) * tierScale).toFixed(2)),
  });

  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][difficulty - 1] ?? `${difficulty}`;

  return {
    uid: `soul_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    templateId: `soul_d${difficulty}`,
    name: `${arch.name} ${roman}`,
    slot: 'soul',
    rarity: 'lendario',
    upgrade: 0,
    soulTier: difficulty,
    icon: arch.icon,
    description: `${arch.desc} (Coliseu Dificuldade ${roman})`,
    baseStats,
    gemSlots: 0,
    socketedGemUids: [],
  };
}

// === GEMAS + FUSÃO (3 IGUAIS -> PRÓXIMO TIER!) ===

export interface GemMeta {
  kind: GemKind;
  name: string;
  icon: string;
  color: string;
  statLabel: string;
  perTier: Partial<ItemStatBonuses>;
}

export const GEM_CATALOG: Record<GemKind, GemMeta> = {
  rubi: { kind: 'rubi', name: 'Rubi', icon: 'rubi', color: '#df4b4b', statLabel: '+Dano', perTier: { damageMult: 0.05 } },
  safira: { kind: 'safira', name: 'Safira', icon: 'safira', color: '#4990e2', statLabel: '+Vel. Cast', perTier: { castSpeedMult: 0.05 } },
  esmeralda: { kind: 'esmeralda', name: 'Esmeralda', icon: 'esmeralda', color: '#56c473', statLabel: '+HP', perTier: { bonusHp: 20 } },
  topazio: { kind: 'topazio', name: 'Topázio', icon: 'topazio', color: '#dfbe82', statLabel: '+Crítico', perTier: { critChance: 0.04, moveSpeedMult: 0.03 } },
  ametista: { kind: 'ametista', name: 'Ametista', icon: 'ametista', color: '#b567d4', statLabel: '+Dreno', perTier: { lifesteal: 0.03 } },
  diamante: { kind: 'diamante', name: 'Diamante', icon: 'diamante', color: '#73eff7', statLabel: '+Ult & Esc.', perTier: { ultChargeMult: 0.07, bonusShield: 10 } },
};

export const GEM_KINDS: GemKind[] = ['rubi', 'safira', 'esmeralda', 'topazio', 'ametista', 'diamante'];
export const GEM_TIER_NAMES: Record<1 | 2 | 3, string> = { 1: 'Bruta', 2: 'Lapidada', 3: 'Radiante' };

export function createGem(kind: GemKind, tier: 1 | 2 | 3 = 1): OwnedGem {
  return { uid: `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, kind, tier };
}

export function getGemStats(gem: OwnedGem): ItemStatBonuses {
  const meta = GEM_CATALOG[gem.kind];
  const mult = gem.tier === 3 ? 3.0 : gem.tier === 2 ? 1.8 : 1.0;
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
  if (s.critChance) parts.push(`+${Math.round(s.critChance * 100)}% Ch. Crít.`);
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
  minHeroLevel: number;
  color: string;
  oddsText: string;
  weaponsOnly: boolean;
  weights: Record<Rarity, number>;
}

export const CHEST_CATALOG: ChestConfig[] = [
  { id: 'padrao', name: 'Baú Padrão', icon: 'padrao', cost: 120, minHeroLevel: 1, color: '#a89f95', oddsText: 'Comum 78% • Raro 22% (Nv. 1+)', weaponsOnly: false, weights: { comum: 78, raro: 22, epico: 0, lendario: 0, mitico: 0 } },
  { id: 'raro', name: 'Baú Raro', icon: 'raro', cost: 320, minHeroLevel: 6, color: '#4d94e0', oddsText: 'Raro 74% • Épico 26% (Nv. 6+)', weaponsOnly: false, weights: { comum: 0, raro: 74, epico: 26, lendario: 0, mitico: 0 } },
  { id: 'epico', name: 'Baú Épico', icon: 'epico', cost: 720, minHeroLevel: 11, color: '#b567d4', oddsText: 'Épico 76% • Lendário 24% (Nv. 11+)', weaponsOnly: true, weights: { comum: 0, raro: 0, epico: 76, lendario: 24, mitico: 0 } },
  { id: 'lendario', name: 'Baú Lendário', icon: 'lendario', cost: 1600, minHeroLevel: 16, color: '#dfbe82', oddsText: 'Lendário 82% • Mítico 18% (Nv. 16+)', weaponsOnly: true, weights: { comum: 0, raro: 0, epico: 0, lendario: 82, mitico: 18 } },
];

function rollWeightedRarity(
  weights: Record<Rarity, number>,
  allowed: Rarity[],
  heroLevel = 1
): Rarity {
  const allowedSet = new Set(allowed);
  const rankBoost: Record<Rarity, number> = {
    comum: 1.0,
    raro: 1.0 + Math.min(0.65, (heroLevel - 1) * 0.04),
    epico: 1.0 + Math.min(0.85, Math.max(0, heroLevel - 5) * 0.05),
    lendario: 1.0 + Math.min(1.0, Math.max(0, heroLevel - 10) * 0.06),
    mitico: 1.0 + Math.min(1.1, Math.max(0, heroLevel - 15) * 0.07),
  };
  const filtered: [Rarity, number][] = (['comum', 'raro', 'epico', 'lendario', 'mitico'] as Rarity[])
    .filter((r) => allowedSet.has(r) && weights[r] > 0)
    .map((r) => [r, weights[r] * rankBoost[r]]);
  if (filtered.length === 0) return allowed[allowed.length - 1] ?? 'comum';
  const total = filtered.reduce((acc, [, w]) => acc + w, 0);
  let roll = Math.random() * total;
  for (const [r, w] of filtered) {
    roll -= w;
    if (roll <= 0) return r;
  }
  return filtered[filtered.length - 1][0];
}

export function rollChestItem(
  category: ChestCategory,
  heroClass: HeroClassId = 'conjurador',
  heroLevel = 1
): OwnedItem {
  const cfg = CHEST_CATALOG.find((c) => c.id === category) ?? CHEST_CATALOG[0];
  const tier = getLootUnlockTier(heroLevel);
  // Combina os pesos do baú com o teto de raridade e sorte progressiva do Nível do Herói!
  const rarity = rollWeightedRarity(cfg.weights, tier.unlockedRarities, heroLevel);

  const clsWeapons = WEAPON_TEMPLATES.filter((w) => (w.heroClass ?? 'conjurador') === heroClass);
  const clsOffhands = GRIMOIRE_TEMPLATES.filter((g) => (g.heroClass ?? 'conjurador') === heroClass);
  const unlockedGear = GEAR_TEMPLATES.filter((g) => tier.unlockedSlots.includes(g.slot));
  const gearPool = unlockedGear.length > 0 ? unlockedGear : GEAR_TEMPLATES;

  const r = Math.random();
  const pool = cfg.weaponsOnly
    ? r < 0.65
      ? clsWeapons
      : clsOffhands
    : r < 0.36
    ? clsWeapons
    : r < 0.64
    ? clsOffhands
    : gearPool;
  return createOwnedItem(pool[Math.floor(Math.random() * pool.length)].id, rarity, 0);
}

// === ÁRVORE DE HABILIDADES (CONTROLANDO OURO DE MOBS E DROPS DE BAÚS!) ===

export interface SkillNodeConfig {
  id: SkillId;
  name: string;
  shortName: string;
  icon: string;
  branch: 'core' | 'destruction' | 'arcane' | 'bastion';
  requires?: { id: SkillId; minLevel: number };
  gx: number;
  gy: number;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  descPerLevel: string;
  color: string;
}

export const SKILL_TREE: SkillNodeConfig[] = [
  // Núcleo Raiz
  {
    id: 'root_awaken',
    name: 'Despertar Rúnico',
    shortName: 'Despertar',
    icon: '⚜️',
    branch: 'core',
    gx: 50,
    gy: 13,
    maxLevel: 5,
    baseCost: 45,
    costStep: 30,
    descPerLevel: '+6% Dano & +20 HP Máximo',
    color: '#dfbe82',
  },

  // Ramo 1: Destruição (Esquerda)
  {
    id: 'power',
    name: 'Poder Arcano',
    shortName: 'Poder',
    icon: '🔥',
    branch: 'destruction',
    requires: { id: 'root_awaken', minLevel: 1 },
    gx: 18,
    gy: 32,
    maxLevel: 12,
    baseCost: 55,
    costStep: 40,
    descPerLevel: '+8% Dano Base de Armas e Magias',
    color: '#df4b4b',
  },
  {
    id: 'weapon_reach',
    name: 'Lâmina Alongada',
    shortName: 'Alcance',
    icon: 'weapon_reach',
    branch: 'destruction',
    requires: { id: 'power', minLevel: 1 },
    gx: 18,
    gy: 50,
    maxLevel: 4,
    baseCost: 85,
    costStep: 65,
    descPerLevel: '+5% Tamanho e Alcance Real da Arma (até +20%)',
    color: '#e87d4b',
  },
  {
    id: 'crit_mastery',
    name: 'Chance Crítica',
    shortName: 'Ch. Crít.',
    icon: 'crit_mastery',
    branch: 'destruction',
    requires: { id: 'weapon_reach', minLevel: 1 },
    gx: 18,
    gy: 69,
    maxLevel: 10,
    baseCost: 90,
    costStep: 52,
    descPerLevel: '+4% Chance Crítica · +10% Dano Crítico · +4% Dano',
    color: '#df4b4b',
  },
  {
    id: 'multishot',
    name: 'Eco Múltiplo',
    shortName: 'Multicast',
    icon: 'multishot',
    branch: 'destruction',
    requires: { id: 'crit_mastery', minLevel: 2 },
    gx: 18,
    gy: 88,
    maxLevel: 2,
    baseCost: 300,
    costStep: 460,
    descPerLevel: '+1 Projétil (Conjurador) ou +12% Dano de Lâmina (Físico)',
    color: '#dfbe82',
  },

  // Ramo 2: Arcano & Tempo (Centro — VELOCIDADE, COOLDOWN E PODER DAS SKILLS!)
  {
    id: 'attack_speed',
    name: 'Velocidade & Giro',
    shortName: 'Vel. Giro',
    icon: 'attack_speed',
    branch: 'arcane',
    requires: { id: 'root_awaken', minLevel: 1 },
    gx: 50,
    gy: 32,
    maxLevel: 12,
    baseCost: 60,
    costStep: 42,
    descPerLevel: '+6% Velocidade de Ataque e Giro da Arma',
    color: '#4990e2',
  },
  {
    id: 'cdr_mastery',
    name: 'Maestria Temporal',
    shortName: 'Cooldown',
    icon: 'cdr_mastery',
    branch: 'arcane',
    requires: { id: 'attack_speed', minLevel: 1 },
    gx: 50,
    gy: 50,
    maxLevel: 5,
    baseCost: 85,
    costStep: 60,
    descPerLevel: '-6% Tempo de Recarga (Cooldown) das 3 Skills (até -30%)',
    color: '#73eff7',
  },
  {
    id: 'skill_power',
    name: 'Potência Arcana',
    shortName: 'Skills +',
    icon: 'skill_power',
    branch: 'arcane',
    requires: { id: 'cdr_mastery', minLevel: 1 },
    gx: 50,
    gy: 69,
    maxLevel: 5,
    baseCost: 95,
    costStep: 65,
    descPerLevel: '+10% Dano e Cura das 3 Habilidades Ativas (até +50%)',
    color: '#9e6bff',
  },
  {
    id: 'arcane_surge',
    name: 'Sobrecarga Astral',
    shortName: 'Astral',
    icon: 'arcane_surge',
    branch: 'arcane',
    requires: { id: 'skill_power', minLevel: 1 },
    gx: 50,
    gy: 88,
    maxLevel: 8,
    baseCost: 120,
    costStep: 70,
    descPerLevel: '+5% Vel. Mov, +5% Giro & +4% Roubo de Vida',
    color: '#73eff7',
  },

  // Ramo 3: Bastião & Fortuna (Direita — APARAR, OURO DOS MOBS E DROP DE BAÚS!)
  {
    id: 'vitality',
    name: 'Vitalidade',
    shortName: 'Vida HP',
    icon: 'vitality',
    branch: 'bastion',
    requires: { id: 'root_awaken', minLevel: 1 },
    gx: 82,
    gy: 32,
    maxLevel: 12,
    baseCost: 50,
    costStep: 35,
    descPerLevel: '+42 HP Máximo & +12 Escudo',
    color: '#56c473',
  },
  {
    id: 'parry_guard',
    name: 'Reflexo de Aparar',
    shortName: 'Aparar',
    icon: 'parry_guard',
    branch: 'bastion',
    requires: { id: 'vitality', minLevel: 1 },
    gx: 82,
    gy: 50,
    maxLevel: 4,
    baseCost: 75,
    costStep: 55,
    descPerLevel: 'Aparar Arma x Arma dá +8 Escudo e -0.45s Cooldown nas Skills',
    color: '#63d2ff',
  },
  {
    id: 'gold_harvest',
    name: 'Colheita de Ouro',
    shortName: 'Ouro PvE',
    icon: 'gold_harvest',
    branch: 'bastion',
    requires: { id: 'vitality', minLevel: 1 },
    gx: 82,
    gy: 69,
    maxLevel: 10,
    baseCost: 70,
    costStep: 50,
    descPerLevel: 'Habilita e aumenta Ouro dropado por Mobs/Chefes no PvE!',
    color: '#dfbe82',
  },
  {
    id: 'chest_hunter',
    name: 'Caçador de Baús',
    shortName: 'Baús PvE',
    icon: 'chest_hunter',
    branch: 'bastion',
    requires: { id: 'gold_harvest', minLevel: 1 },
    gx: 82,
    gy: 88,
    maxLevel: 8,
    baseCost: 95,
    costStep: 65,
    descPerLevel: 'Habilita drop de Baús em Mobs e melhora Baús de Chefes!',
    color: '#b567d4',
  },
  // Legado oculto da grade principal para compatibilidade de save
  {
    id: 'ult_fury',
    name: 'Fúria Suprema',
    shortName: 'Supremo',
    icon: 'ult_fury',
    branch: 'arcane',
    requires: { id: 'attack_speed', minLevel: 2 },
    gx: 50,
    gy: 63,
    maxLevel: 10,
    baseCost: 75,
    costStep: 48,
    descPerLevel: '+10% Carga Ult & +16 Escudo',
    color: '#4990e2',
  },
];

export function getSkillNode(id: SkillId): SkillNodeConfig {
  return SKILL_TREE.find((n) => n.id === id) ?? SKILL_TREE[0];
}

export function getSkillCost(node: SkillNodeConfig, currentLevel: number): number {
  return Math.round(node.baseCost + currentLevel * node.costStep);
}

// === UPGRADE +12 (COM REQUISITO EQUILIBRADO DE NÍVEL DO HERÓI) ===

export const UPGRADE_REQUIRED_HERO_LEVEL: readonly number[] = [
  0,  // +0
  1,  // +1
  1,  // +2
  3,  // +3
  5,  // +4
  7,  // +5
  9,  // +6
  11, // +7
  13, // +8
  15, // +9
  17, // +10
  19, // +11
  20, // +12
];

export function getRequiredHeroLevelForUpgrade(targetUpgrade: number): number {
  const idx = Math.max(1, Math.min(MAX_WEAPON_UPGRADE, targetUpgrade));
  return UPGRADE_REQUIRED_HERO_LEVEL[idx] ?? 20;
}

export function getMaxUpgradeForHeroLevel(heroLevel: number, rebornCount = 0): number {
  if (rebornCount > 0) return MAX_WEAPON_UPGRADE;
  let maxCap = 0;
  for (let u = 1; u <= MAX_WEAPON_UPGRADE; u++) {
    if (heroLevel >= UPGRADE_REQUIRED_HERO_LEVEL[u]) maxCap = u;
  }
  return maxCap;
}

export function getEffectiveItemStats(item: OwnedItem): ItemStatBonuses {
  // Almas lendárias já vêm escaladas pela Dificuldade do Coliseu (mas também podem ser reforçadas até +12!)
  const rMult = item.slot === 'soul' ? 1.0 : RARITY_META[item.rarity].mult;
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
  const rFactor =
    item.rarity === 'mitico'
      ? 2.2
      : item.rarity === 'lendario'
      ? 1.75
      : item.rarity === 'epico'
      ? 1.4
      : item.rarity === 'raro'
      ? 1.18
      : 1.0;
  return Math.round((45 + (item.upgrade + 1) * 38 + item.upgrade * item.upgrade * 7) * rFactor);
}

/**
 * Poder de Batalha (BP) individual de cada item equipado (baseado nos atributos efetivos + raridade + forja +12).
 * O Poder de Batalha total do jogador é a SOMA EXATA de todos os itens equipados + gemas encaixadas!
 */
export function getItemBattlePower(item: OwnedItem): number {
  const st = getEffectiveItemStats(item);
  const rarBase =
    item.slot === 'soul'
      ? 120 + (item.soulTier ?? 1) * 75
      : item.rarity === 'mitico'
      ? 210
      : item.rarity === 'lendario'
      ? 140
      : item.rarity === 'epico'
      ? 90
      : item.rarity === 'raro'
      ? 55
      : 30;
  const statScore =
    st.bonusHp * 0.65 +
    st.bonusShield * 0.95 +
    st.damageMult * 260 +
    st.castSpeedMult * 220 +
    st.moveSpeedMult * 120 +
    st.ultChargeMult * 150 +
    st.lifesteal * 280 +
    st.critChance * 210 +
    st.extraProjectiles * 85;
  return Math.round(rarBase + statScore + item.upgrade * 16);
}

export function getGemBattlePower(gem: OwnedGem): number {
  const st = getGemStats(gem);
  const tierBase = gem.tier === 3 ? 55 : gem.tier === 2 ? 32 : 16;
  const statScore =
    st.bonusHp * 0.65 +
    st.bonusShield * 0.95 +
    st.damageMult * 260 +
    st.castSpeedMult * 220 +
    st.moveSpeedMult * 120 +
    st.ultChargeMult * 150 +
    st.lifesteal * 280 +
    st.critChance * 210;
  return Math.round(tierBase + statScore);
}

export function getSellValue(item: OwnedItem): number {
  return Math.round(RARITY_META[item.rarity].sellBase * (1 + item.upgrade * 0.28));
}

export function generateWeaponShopOffers(
  _floor: number,
  heroClass: HeroClassId = 'conjurador',
  heroLevel = 1
): ShopOffer[] {
  const tier = getLootUnlockTier(heroLevel);
  const clsWeapons = WEAPON_TEMPLATES.filter((w) => (w.heroClass ?? 'conjurador') === heroClass);
  const clsOffhands = GRIMOIRE_TEMPLATES.filter((g) => (g.heroClass ?? 'conjurador') === heroClass);
  const gearPool = GEAR_TEMPLATES.filter((g) => tier.unlockedSlots.includes(g.slot));
  const wPicks = [...clsWeapons].sort(() => Math.random() - 0.5).slice(0, 2);
  const oPick = [...clsOffhands].sort(() => Math.random() - 0.5).slice(0, 1);
  const gPick = [...(gearPool.length ? gearPool : GEAR_TEMPLATES)].sort(() => Math.random() - 0.5).slice(0, 1);
  const picks = [...wPicks, ...oPick, ...gPick];
  return picks.map((tpl, idx) => {
    const rarity = rollWeightedRarity(tier.weights, tier.unlockedRarities);
    return {
      id: `off_${Date.now().toString(36)}_${idx}`,
      templateId: tpl.id,
      rarity,
      price: RARITY_META[rarity].shopPrice,
      purchased: false,
    };
  });
}

export function rollChestCategoryFromDrop(
  floor: number,
  chestHunterLvl: number,
  isBoss: boolean,
  heroLevel = 1
): ChestCategory {
  const tier = getLootUnlockTier(heroLevel);
  // Quanto maior o Nível do Herói + Andar, maiores as chances de baús de categorias superiores!
  const score = heroLevel * 3.8 + floor * 2.5 + chestHunterLvl * 8 + (isBoss ? 18 : 0) + Math.random() * 40;
  if (score >= 102 && tier.unlockedChests.includes('lendario')) return 'lendario';
  if (score >= 72 && tier.unlockedChests.includes('epico')) return 'epico';
  if (score >= 42 && tier.unlockedChests.includes('raro')) return 'raro';
  return 'padrao';
}

export function rollRandomGem(_floor: number, heroLevel = 1): OwnedGem {
  const kind = GEM_KINDS[Math.floor(Math.random() * GEM_KINDS.length)];
  // Gemas fortes são obtidas principalmente via Lapidação (T1 Bruta) + Fusão 3→1!
  const tier: 1 | 2 | 3 = heroLevel >= 12 && Math.random() < 0.14 ? 2 : 1;
  return createGem(kind, tier);
}
