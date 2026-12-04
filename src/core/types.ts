export type Side = 'p1' | 'p2';

export type ElementId =
  | 'fogo'
  | 'agua'
  | 'terra'
  | 'vento'
  | 'raio'
  | 'luz'
  | 'sombra'
  | 'veneno';

export type Rarity = 'comum' | 'raro' | 'epico' | 'lendario';

export type EquipSlot = 'weapon' | 'armor' | 'ring' | 'amulet' | 'soul';

export type WeaponArchetype = 'cajado' | 'grimorio' | 'cetro' | 'reliquia';

export type ChestCategory = 'padrao' | 'raro' | 'epico' | 'lendario';

export type GemKind = 'rubi' | 'safira' | 'esmeralda' | 'topazio' | 'ametista' | 'diamante';

export type SkillId =
  | 'root_awaken'
  | 'power'
  | 'crit_mastery'
  | 'multishot'
  | 'attack_speed'
  | 'ult_fury'
  | 'arcane_surge'
  | 'vitality'
  | 'gold_harvest'
  | 'chest_hunter';

export type LiveMode = 'farm' | 'gem_mine' | 'coliseum';

export type StatusKind =
  | 'burn'
  | 'wet'
  | 'freeze'
  | 'poison'
  | 'corrode'
  | 'corrupt'
  | 'haste';

export interface StatusEffect {
  kind: StatusKind;
  duration: number;
  tickTimer: number;
  stacks: number;
}

export interface ItemStatBonuses {
  bonusHp: number;
  bonusShield: number;
  damageMult: number;
  castSpeedMult: number;
  moveSpeedMult: number;
  ultChargeMult: number;
  lifesteal: number;
  extraProjectiles: number;
  critChance: number;
}

export interface OwnedGem {
  uid: string;
  kind: GemKind;
  tier: 1 | 2 | 3;
}

export interface OwnedItem {
  uid: string;
  templateId: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  upgrade: number; // 0..12
  element?: ElementId;
  archetype?: WeaponArchetype;
  soulTier?: number; // Dificuldade do Coliseu que gerou a Alma Lendária
  icon: string;
  description: string;
  baseStats: ItemStatBonuses;
  gemSlots: number;
  socketedGemUids: string[];
}

export interface ShopOffer {
  id: string;
  templateId: string;
  rarity: Rarity;
  price: number;
  purchased: boolean;
}

export interface EquippedBuildIds {
  weaponUid: string;
  armorUid: string | null;
  ringUid: string | null;
  amuletUid: string | null;
  soulUid: string | null;
}

export interface ColiseumTournamentState {
  difficulty: number; // 1, 2, 3... (aumenta após derrotar o Boss Final)
  currentRound: number; // 1..5 (5 = Boss Final)
  completions: number;
  roundElements: ElementId[]; // 5 elementos sorteados para esta chave do torneio
}

export interface PlayerSaveData {
  heroLevel: number;
  heroXp: number;
  gold: number;
  gemDust: number;
  skillPoints: number;
  floor: number;
  maxFloor: number;
  totalKills: number;
  autoCastSkills: boolean;
  tournament: ColiseumTournamentState;
  inventory: OwnedItem[];
  gems: OwnedGem[];
  equipped: EquippedBuildIds;
  skills: Record<SkillId, number>;
  shopOffers: ShopOffer[];
}

export interface CombatLoadout {
  elementId: ElementId;
  archetype: WeaponArchetype;
  weaponName: string;
  weaponRarity: Rarity;
  weaponUpgrade: number;
  bonusHp: number;
  bonusShield: number;
  damageMult: number;
  castSpeedMult: number;
  moveSpeedMult: number;
  ultChargeMult: number;
  lifesteal: number;
  extraProjectiles: number;
  critChance: number;
  mobGoldLevel: number; // Nível do nó Alquimia de Ouro (0 = mobs não dão ouro!)
  chestHunterLevel: number; // Nível do nó Caçador de Baús
}

export interface ActiveSkillDef {
  slot: 0 | 1 | 2;
  id: string;
  name: string;
  shortName: string;
  icon: string;
  cooldown: number; // seconds
  description: string;
  color: string;
  kind: 'offensive' | 'utility' | 'signature';
}

export interface SpellPalette {
  outline: string;
  dark: string;
  mid: string;
  light: string;
  highlight: string;
}

export type MobKind = 'slime' | 'wisp' | 'golem' | 'geode' | 'boss';

export interface MobEntity {
  id: string;
  kind: MobKind;
  element: ElementId;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  contactDamage: number;
  spellDamage: number;
  castTimer: number;
  castInterval: number;
  hitFlash: number;
  scaleX: number;
  scaleY: number;
  statuses: StatusEffect[];
  goldBase: number;
  isGemMob?: boolean;
}

export interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  shape?: 'square' | 'diamond';
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  secondaryColor?: string;
  life: number;
  maxLife: number;
}

export interface LightningBoltFX {
  points: { x: number; y: number }[];
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface BeamFX {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface FloatingNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

export interface GroundHazard {
  id: number;
  kind: 'fire' | 'water' | 'acid' | 'gravity' | 'spore' | 'void';
  owner: Side;
  element: ElementId;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  pulse: number;
}
