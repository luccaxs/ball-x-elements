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

export type Rarity = 'comum' | 'raro' | 'epico' | 'lendario' | 'mitico';

export type HeroClassId = 'conjurador' | 'guerreiro' | 'atirador' | 'assassino';

export type HeroAscensionId =
  | 'necromante'
  | 'feiticeiro'
  | 'trojan'
  | 'paladino'
  | 'arqueiro_celeste'
  | 'corsario'
  | 'ninja'
  | 'renegado';

export type HeroSkinId =
  | 'padrao'
  | 'paladino'
  | 'cavaleiro_cinzas'
  | 'ceifador'
  | 'valquiria'
  | 'soberano_dragao';

export type EquipSlot = 'weapon' | 'grimoire' | 'helmet' | 'armor' | 'boots' | 'ring' | 'amulet' | 'soul';

export type WeaponArchetype =
  | 'cajado'
  | 'grimorio'
  | 'cetro'
  | 'reliquia'
  | 'espada'
  | 'espada_grande'
  | 'sabre'
  | 'machado'
  | 'clava'
  | 'alabarda'
  | 'arco'
  | 'besta'
  | 'pistola'
  | 'adaga'
  | 'katana'
  | 'garra';

export type OffhandKind =
  | 'grimorio'
  | 'escudo'
  | 'espada_sec'
  | 'aljava'
  | 'luneta'
  | 'adaga_sec'
  | 'veneno';

export type ChestCategory = 'padrao' | 'raro' | 'epico' | 'lendario';

export type GemKind = 'rubi' | 'safira' | 'esmeralda' | 'topazio' | 'ametista' | 'diamante';

export type SkillId =
  | 'root_awaken'
  | 'power'
  | 'weapon_reach'
  | 'crit_mastery'
  | 'multishot'
  | 'attack_speed'
  | 'cdr_mastery'
  | 'skill_power'
  | 'ult_fury'
  | 'arcane_surge'
  | 'vitality'
  | 'parry_guard'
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
  heroClass?: HeroClassId; // Classe exclusiva (undefined = universal: armadura/anel/amuleto/alma)
  element?: ElementId;
  archetype?: WeaponArchetype;
  offhandKind?: OffhandKind;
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
  grimoireUid: string | null;
  helmetUid: string | null;
  armorUid: string | null;
  bootsUid: string | null;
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
  playerName: string;
  heroClass: HeroClassId;
  ascension?: HeroAscensionId | null;
  rebornCount?: number;
  activeSkin: HeroSkinId;
  unlockedSkins: HeroSkinId[];
  heroLevel: number;
  heroXp: number;
  gold: number;
  gemDust: number;
  skillPoints: number;
  floor: number;
  maxFloor: number;
  activeMapId?: string;
  totalKills: number;
  autoCastSkills: boolean;
  tournament: ColiseumTournamentState;
  inventory: OwnedItem[];
  gems: OwnedGem[];
  equipped: EquippedBuildIds;
  classGear?: Partial<Record<HeroClassId, { weaponUid: string; grimoireUid: string | null }>>;
  skills: Record<SkillId, number>;
  skillUpgrades?: Record<string, Partial<Record<string, number>>>;
  autoSellRarities?: Rarity[];
  shopOffers: ShopOffer[];
}

export interface CombatLoadout {
  heroClass?: HeroClassId;
  ascension?: HeroAscensionId | null;
  rebornCount?: number;
  skinId?: HeroSkinId;
  elementId: ElementId;
  grimoireElement?: ElementId;
  offhandKind?: OffhandKind;
  weaponColor?: string;
  offhandColor?: string;
  synergyId?: string;
  synergyName?: string;
  synergyColor?: string;
  synergySecondaryColor?: string;
  synergySubAbilityName?: string;
  synergySubAbilityDesc?: string;
  archetype: WeaponArchetype;
  weaponName: string;
  weaponRarity: Rarity;
  weaponUpgrade: number;
  weaponScale?: number; // Escala visual e de alcance da arma (cresce com talento ou dificuldade!)
  skillCooldownMult?: number; // Redutor de cooldown das 3 skills (1.0 = padrão, 0.70 = -30% CDR!)
  skillPowerMult?: number; // Multiplicador de dano/cura das 3 skills ativas
  parryGuardLevel?: number; // Nível de Reflexo de Aparar (escudo + redução de CD ao aparar arma x arma!)
  skillUpgrades?: Record<string, Partial<Record<string, number>>>; // Árvore de especialização de cada skill ativa!
  bonusHp: number;
  bonusShield: number;
  damageMult: number;
  castSpeedMult: number;
  moveSpeedMult: number;
  ultChargeMult: number;
  lifesteal: number;
  extraProjectiles: number;
  critChance: number;
  critDamageMult?: number;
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
  secondaryColor?: string;
  isSynergy?: boolean;
  unlockLevel?: number;
  kind: 'offensive' | 'utility' | 'signature';
}

export interface SpellPalette {
  outline: string;
  dark: string;
  mid: string;
  light: string;
  highlight: string;
}

export type MobKind =
  | 'slime'
  | 'goblin'
  | 'skeleton'
  | 'orc'
  | 'wolf'
  | 'cultist'
  | 'golem'
  | 'demon'
  | 'geode'
  | 'boss';

export type BossArchetype = 'orc_king' | 'lich' | 'demon_lord' | 'dragon';

export type MobWeaponKind =
  | 'dagger'
  | 'axe'
  | 'claws'
  | 'hammer'
  | 'spike'
  | 'bow'
  | 'staff'
  | 'trident'
  | 'crystal'
  | 'scythe'
  | 'greatsword';

export interface MobEntity {
  id: string;
  kind: MobKind;
  raceLabel: string;
  bossArchetype?: BossArchetype;
  weaponKind: MobWeaponKind;
  weaponScale: number;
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
  aimAngle: number;
  spinSpeed: number;
  spinDir: 1 | -1;
  spinRecoil?: number;
  castFlash?: number;
  hitFlash: number;
  scaleX: number;
  scaleY: number;
  statuses: StatusEffect[];
  goldBase: number;
  isGemMob?: boolean;
}

export interface MagicCircleFX {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
  rotation: number;
}

export interface SlashArcFX {
  x: number;
  y: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  thickness: number;
}

export interface SkyStrikeFX {
  x: number;
  y: number;
  color: string;
  secondaryColor: string;
  kind: 'meteor' | 'arrow' | 'pillar' | 'ice';
  life: number;
  maxLife: number;
  radius: number;
}

export interface AfterimageFX {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface OrbitBladeFX {
  owner: Side;
  angle: number;
  radius: number;
  speed: number;
  damage: number;
  element: ElementId;
  color: string;
  secondaryColor: string;
  life: number;
  maxLife: number;
  hitCooldown: number;
  style: 'sword' | 'dagger' | 'rune';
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

export interface ImpactFX {
  x: number;
  y: number;
  kind: 'hit' | 'crit' | 'clash' | 'burst' | 'block';
  color: string;
  color2: string;
  life: number;
  maxLife: number;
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
