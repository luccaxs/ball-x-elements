import {
  ChestCategory,
  CombatLoadout,
  ElementId,
  EquipSlot,
  GemKind,
  HeroAscensionId,
  HeroClassId,
  HeroSkinId,
  OffhandKind,
  OwnedGem,
  OwnedItem,
  PlayerSaveData,
  Rarity,
  SkillId,
  WeaponArchetype,
} from './types';
import {
  getHeroAscension,
  getHeroClass,
  getHeroSkin,
  isSkillSlotUnlocked as checkSkillSlotUnlocked,
  MAX_LEVEL_FOR_REBORN,
} from './ClassSkinData';
import {
  DUNGEON_MAPS,
  DungeonMapDef,
  DungeonMapId,
  getDungeonMap,
  getRecommendedMapForFloor,
} from './DungeonMapData';
import { ELEMENT_LIST, getElement } from './ElementData';
import { ElementSynergyDef, resolveClassSynergy, resolveElementSynergy } from './ElementSynergy';
import {
  buildColiseumSkillUpgrades,
  ComputedSkillModifiers,
  computeSkillModifiers,
  getMaxSkillUpgradeBudget,
  getSkillPointsSpent,
  getSkillUpgradeNode,
  isSkillUpgradeNodeUnlocked,
  SkillUpgradeAllocation,
  SkillUpgradeNodeId,
} from './SkillUpgradeTree';
import { getWeaponActiveSkills } from './WeaponSkills';
import {
  CHEST_CATALOG,
  createColiseumSoul,
  createGem,
  createOwnedItem,
  GEM_CATALOG,
  GEM_KINDS,
  generateWeaponShopOffers,
  getEffectiveItemStats,
  getGemBattlePower,
  getGemStats,
  getItemBattlePower,
  getMaxUpgradeForHeroLevel,
  getRequiredHeroLevelForUpgrade,
  getSellValue,
  getSkillCost,
  getSkillNode,
  getUpgradeCost,
  MAX_WEAPON_UPGRADE,
  rollChestCategoryFromDrop,
  rollChestItem,
  rollRandomGem,
} from './ItemDatabase';

const STORAGE_KEY = 'ball_x_elements_v5';
const LEGACY_KEYS = ['ball_x_elements_coliseum_v4'];
export const GEM_CRAFT_COST = 50;
export const COLISEUM_ROUNDS = 5;

export function getXpForNextLevel(level: number): number {
  return Math.round(115 + (level - 1) * 75 + (level - 1) * (level - 1) * 24);
}

function rollTournamentBracket(): ElementId[] {
  const pool = [...ELEMENT_LIST.map((e) => e.id)].sort(() => Math.random() - 0.5);
  return pool.slice(0, COLISEUM_ROUNDS);
}

export interface ColiseumRoundRewards {
  xpEarned: number;
  goldEarned: number;
  gemDustEarned: number;
  leveledUp: boolean;
  newLevel: number;
  tournamentCompleted: boolean;
  soulAwarded: OwnedItem | null;
  nextDifficulty: number;
}

export interface HudBadgeState {
  status: number;
  build: number;
  buildSlots: Record<EquipSlot, number>;
  gems: number;
  gemsCanCraft: boolean;
  gemsCanFuse: boolean;
  gemsEmptySocketWithFreeGem: boolean;
  skills: number;
  shop: number;
  coliseum: number;
}

export class ProgressStore {
  public data: PlayerSaveData;
  public unseenItemUids = new Set<string>();
  public unseenGemUids = new Set<string>();
  private shopNotifiedTier = 0;
  private coliseumVisited = false;
  private listeners: (() => void)[] = [];

  constructor() {
    this.data = this.load();
  }

  public onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  private emit(): void {
    this.save();
    for (const fn of this.listeners) fn();
  }

  private createDefaultSave(): PlayerSaveData {
    const wFire = createOwnedItem('w_fogo_cajado', 'comum', 0);
    const wWater = createOwnedItem('w_agua_grimorio', 'comum', 0);
    const wWind = createOwnedItem('w_vento_cetro', 'comum', 0);
    const gWater = createOwnedItem('g_agua', 'comum', 0);
    const gLightning = createOwnedItem('g_raio', 'comum', 0);
    const aTunic = createOwnedItem('a_tunica_aprendiz', 'comum', 0);
    const bBoots = createOwnedItem('b_botas_viajante', 'comum', 0);
    const starterGem = createGem('rubi', 1);

    return {
      playerName: 'Conjurador',
      heroClass: 'conjurador',
      ascension: null,
      rebornCount: 0,
      activeSkin: 'padrao',
      unlockedSkins: ['padrao'],
      heroLevel: 1,
      heroXp: 0,
      gold: 140,
      gemDust: 25,
      skillPoints: 2,
      floor: 1,
      maxFloor: 1,
      activeMapId: 'floresta_sombria',
      totalKills: 0,
      autoCastSkills: false,
      tournament: {
        difficulty: 1,
        currentRound: 1,
        completions: 0,
        roundElements: rollTournamentBracket(),
      },
      inventory: [wFire, wWater, wWind, gWater, gLightning, aTunic, bBoots],
      gems: [starterGem],
      equipped: {
        weaponUid: wFire.uid,
        grimoireUid: gWater.uid,
        helmetUid: null,
        armorUid: aTunic.uid,
        bootsUid: null,
        ringUid: null,
        amuletUid: null,
        soulUid: null,
      },
      skills: {
        root_awaken: 1,
        power: 0,
        weapon_reach: 0,
        crit_mastery: 0,
        multishot: 0,
        attack_speed: 0,
        cdr_mastery: 0,
        skill_power: 0,
        ult_fury: 0,
        arcane_surge: 0,
        vitality: 0,
        parry_guard: 0,
        gold_harvest: 0, // Mobs NÃO dão ouro até investir aqui!
        chest_hunter: 0,
      },
      skillUpgrades: {},
      shopOffers: generateWeaponShopOffers(1),
    };
  }

  private load(): PlayerSaveData {
    try {
      for (const oldKey of LEGACY_KEYS) {
        window.localStorage.removeItem(oldKey);
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.createDefaultSave();
      const parsed = JSON.parse(raw) as PlayerSaveData;
      if (!parsed || !Array.isArray(parsed.inventory) || !parsed.equipped?.weaponUid || !parsed.tournament) {
        return this.createDefaultSave();
      }
      if (!parsed.inventory.some((i) => i.uid === parsed.equipped.weaponUid)) {
        const w = parsed.inventory.find((i) => i.slot === 'weapon');
        if (!w) return this.createDefaultSave();
        parsed.equipped.weaponUid = w.uid;
      }
      if (!parsed.shopOffers || parsed.shopOffers.length === 0) {
        parsed.shopOffers = generateWeaponShopOffers(parsed.floor ?? 1);
      }
      if (!parsed.playerName) {
        parsed.playerName = 'Conjurador';
      }
      if (!parsed.activeMapId) {
        parsed.activeMapId = 'floresta_sombria';
      }
      parsed.skills = {
        root_awaken: 1,
        power: 0,
        weapon_reach: 0,
        crit_mastery: 0,
        multishot: 0,
        attack_speed: 0,
        cdr_mastery: 0,
        skill_power: 0,
        ult_fury: 0,
        arcane_surge: 0,
        vitality: 0,
        parry_guard: 0,
        gold_harvest: 0,
        chest_hunter: 0,
        ...((parsed.skills as Partial<Record<SkillId, number>>) ?? {}),
      };
      if (!parsed.skillUpgrades || typeof parsed.skillUpgrades !== 'object') {
        parsed.skillUpgrades = {};
      }
      if (!Array.isArray(parsed.autoSellRarities)) {
        parsed.autoSellRarities = [];
      }
      if (!parsed.heroClass) {
        parsed.heroClass = 'conjurador';
      }
      if (parsed.ascension === undefined) {
        parsed.ascension = null;
      }
      if (typeof parsed.rebornCount !== 'number') {
        parsed.rebornCount = 0;
      }
      if (!parsed.activeSkin) {
        parsed.activeSkin = 'padrao';
      }
      if (!Array.isArray(parsed.unlockedSkins) || parsed.unlockedSkins.length === 0) {
        parsed.unlockedSkins = ['padrao'];
      }
      if (parsed.tournament.completions >= 1 && !parsed.unlockedSkins.includes('soberano_dragao')) {
        parsed.unlockedSkins.push('soberano_dragao');
      }
      if (parsed.equipped.grimoireUid === undefined) {
        const g1 = createOwnedItem('g_agua', 'comum', 0);
        const g2 = createOwnedItem('g_raio', 'comum', 0);
        parsed.inventory.unshift(g1, g2);
        parsed.equipped.grimoireUid = g1.uid;
      }
      // Garante heroClass nos itens antigos de Conjurador
      for (const it of parsed.inventory) {
        if ((it.slot === 'weapon' || it.slot === 'grimoire') && !it.heroClass) {
          it.heroClass = 'conjurador';
          if (it.slot === 'grimoire' && !it.offhandKind) it.offhandKind = 'grimorio';
        }
      }
      if (!parsed.classGear) parsed.classGear = {};
      if (parsed.equipped.helmetUid === undefined) parsed.equipped.helmetUid = null;
      if (parsed.equipped.bootsUid === undefined) parsed.equipped.bootsUid = null;
      if (!parsed.inventory.some((i) => i.slot === 'boots')) {
        parsed.inventory.push(createOwnedItem('b_botas_viajante', 'comum', 0));
      }
      return parsed;
    } catch {
      return this.createDefaultSave();
    }
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // ignore
    }
  }

  public resetAllProgress(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    this.unseenItemUids.clear();
    this.unseenGemUids.clear();
    this.shopNotifiedTier = 0;
    this.coliseumVisited = false;
    this.data = this.createDefaultSave();
    this.emit();
  }

  public toggleAutoCast(): boolean {
    this.data.autoCastSkills = !this.data.autoCastSkills;
    this.emit();
    return this.data.autoCastSkills;
  }

  public setPlayerName(name: string): void {
    const clean = name.trim().slice(0, 18) || 'Conjurador';
    if (clean !== this.data.playerName) {
      this.data.playerName = clean;
      this.emit();
    }
  }

  public setHeroClass(cls: HeroClassId): void {
    if (this.data.heroClass === cls) return;
    if (!this.data.classGear) this.data.classGear = {};
    this.data.classGear[this.data.heroClass] = {
      weaponUid: this.data.equipped.weaponUid,
      grimoireUid: this.data.equipped.grimoireUid,
    };

    this.data.heroClass = cls;
    this.ensureClassStarterGear(cls);

    const saved = this.data.classGear[cls];
    const clsWeapons = this.data.inventory.filter(
      (i) => i.slot === 'weapon' && (i.heroClass ?? 'conjurador') === cls
    );
    const clsOffhands = this.data.inventory.filter(
      (i) => i.slot === 'grimoire' && (i.heroClass ?? 'conjurador') === cls
    );

    const nextW =
      (saved && clsWeapons.find((w) => w.uid === saved.weaponUid)) ?? clsWeapons[0];
    const nextO =
      (saved && clsOffhands.find((o) => o.uid === saved.grimoireUid)) ?? clsOffhands[0] ?? null;

    if (nextW) this.data.equipped.weaponUid = nextW.uid;
    this.data.equipped.grimoireUid = nextO ? nextO.uid : null;
    this.data.shopOffers = generateWeaponShopOffers(this.data.maxFloor, cls, this.data.heroLevel);
    this.emit();
  }

  private ensureClassStarterGear(cls: HeroClassId): void {
    const hasW = this.data.inventory.some(
      (i) => i.slot === 'weapon' && (i.heroClass ?? 'conjurador') === cls
    );
    const hasO = this.data.inventory.some(
      (i) => i.slot === 'grimoire' && (i.heroClass ?? 'conjurador') === cls
    );
    if (cls === 'guerreiro') {
      if (!hasW) {
        this.data.inventory.unshift(
          createOwnedItem('w_war_espada_ferro', 'comum', 0),
          createOwnedItem('w_war_machado_trovao', 'raro', 0)
        );
      }
      if (!hasO) {
        this.data.inventory.unshift(
          createOwnedItem('o_war_escudo_aco', 'comum', 0),
          createOwnedItem('o_war_espada_dupla', 'comum', 0)
        );
      }
    } else if (cls === 'atirador') {
      if (!hasW) {
        this.data.inventory.unshift(
          createOwnedItem('w_rng_arco_cacador', 'comum', 0),
          createOwnedItem('w_rng_besta_voltaica', 'raro', 0)
        );
      }
      if (!hasO) {
        this.data.inventory.unshift(
          createOwnedItem('o_rng_aljava_vento', 'comum', 0),
          createOwnedItem('o_rng_luneta_precisao', 'comum', 0)
        );
      }
    } else if (cls === 'assassino') {
      if (!hasW) {
        this.data.inventory.unshift(
          createOwnedItem('w_asn_adaga_sombras', 'comum', 0),
          createOwnedItem('w_asn_garra_carmesim', 'raro', 0)
        );
      }
      if (!hasO) {
        this.data.inventory.unshift(
          createOwnedItem('o_asn_adaga_gemea', 'comum', 0),
          createOwnedItem('o_asn_frasco_praga', 'comum', 0)
        );
      }
    }
  }

  public isSkinUnlocked(skinId: HeroSkinId): boolean {
    if (skinId === 'padrao') return true;
    if (skinId === 'soberano_dragao' && this.data.tournament.completions >= 1) return true;
    return this.data.unlockedSkins.includes(skinId);
  }

  public buyOrEquipSkin(skinId: HeroSkinId): { ok: boolean; msg: string } {
    const def = getHeroSkin(skinId);
    if (this.isSkinUnlocked(skinId)) {
      if (!this.data.unlockedSkins.includes(skinId)) this.data.unlockedSkins.push(skinId);
      this.data.activeSkin = skinId;
      this.emit();
      return { ok: true, msg: `Skin equipada: ${def.name}!` };
    }
    if (this.data.gold < def.costGold) {
      return { ok: false, msg: `Precisa de ${def.costGold} Ouro!` };
    }
    this.data.gold -= def.costGold;
    this.data.unlockedSkins.push(skinId);
    this.data.activeSkin = skinId;
    this.emit();
    return { ok: true, msg: `Skin desbloqueada e equipada: ${def.name}!` };
  }

  public getItem(uid: string | null): OwnedItem | null {
    if (!uid) return null;
    return this.data.inventory.find((i) => i.uid === uid) ?? null;
  }

  public getGem(uid: string): OwnedGem | null {
    return this.data.gems.find((g) => g.uid === uid) ?? null;
  }

  public getEquippedWeapon(): OwnedItem {
    return (
      this.getItem(this.data.equipped.weaponUid) ??
      this.data.inventory.find((i) => i.slot === 'weapon')!
    );
  }

  public getEquippedItems(): OwnedItem[] {
    const out: OwnedItem[] = [];
    const eq = this.data.equipped;
    [
      eq.weaponUid,
      eq.grimoireUid,
      eq.helmetUid,
      eq.armorUid,
      eq.bootsUid,
      eq.ringUid,
      eq.amuletUid,
      eq.soulUid,
    ].forEach((id) => {
      const it = this.getItem(id);
      if (it) out.push(it);
    });
    return out;
  }

  public isEquipped(uid: string): boolean {
    const eq = this.data.equipped;
    return (
      eq.weaponUid === uid ||
      eq.grimoireUid === uid ||
      eq.helmetUid === uid ||
      eq.armorUid === uid ||
      eq.bootsUid === uid ||
      eq.ringUid === uid ||
      eq.amuletUid === uid ||
      eq.soulUid === uid
    );
  }

  public isGemSocketedAnywhere(gemUid: string): OwnedItem | null {
    return (
      this.data.inventory.find(
        (it) => it.slot === 'weapon' && it.socketedGemUids.includes(gemUid)
      ) ?? null
    );
  }

  // === EQUIPAR / UPGRADE +12 / VENDER ===

  public equipItem(uid: string): boolean {
    const item = this.getItem(uid);
    if (!item) return false;
    if ((item.slot === 'weapon' || item.slot === 'grimoire') && (item.heroClass ?? 'conjurador') !== this.data.heroClass) {
      return false;
    }
    this.unseenItemUids.delete(uid);
    if (item.slot === 'weapon') this.data.equipped.weaponUid = item.uid;
    else if (item.slot === 'grimoire') this.data.equipped.grimoireUid = item.uid;
    else if (item.slot === 'helmet') this.data.equipped.helmetUid = item.uid;
    else if (item.slot === 'armor') this.data.equipped.armorUid = item.uid;
    else if (item.slot === 'boots') this.data.equipped.bootsUid = item.uid;
    else if (item.slot === 'ring') this.data.equipped.ringUid = item.uid;
    else if (item.slot === 'amulet') this.data.equipped.amuletUid = item.uid;
    else if (item.slot === 'soul') this.data.equipped.soulUid = item.uid;
    this.emit();
    return true;
  }

  public upgradeItem(uid: string): { ok: boolean; msg: string } {
    const item = this.getItem(uid);
    if (!item) return { ok: false, msg: 'Item não encontrado.' };
    if (item.upgrade >= MAX_WEAPON_UPGRADE) {
      return { ok: false, msg: `Já está no máximo (+${MAX_WEAPON_UPGRADE})!` };
    }
    const maxCap = getMaxUpgradeForHeroLevel(this.data.heroLevel, this.data.rebornCount ?? 0);
    if (item.upgrade >= maxCap) {
      const reqLvl = getRequiredHeroLevelForUpgrade(item.upgrade + 1);
      return {
        ok: false,
        msg: `Forja +${item.upgrade + 1} requer Herói Nv. ${reqLvl} (ganhe XP no Coliseu)!`,
      };
    }
    const cost = getUpgradeCost(item);
    if (this.data.gold < cost) return { ok: false, msg: `Precisa de ${cost} Ouro!` };
    this.data.gold -= cost;
    item.upgrade += 1;
    this.emit();
    return { ok: true, msg: `${item.name} forjado para +${item.upgrade}!` };
  }

  public sellItem(uid: string): { ok: boolean; gold?: number } {
    if (this.isEquipped(uid)) return { ok: false };
    const idx = this.data.inventory.findIndex((i) => i.uid === uid);
    if (idx === -1) return { ok: false };
    const value = getSellValue(this.data.inventory[idx]);
    this.data.inventory.splice(idx, 1);
    this.data.gold += value;
    this.emit();
    return { ok: true, gold: value };
  }

  public isAutoSellRarity(r: Rarity): boolean {
    return (this.data.autoSellRarities ?? []).includes(r);
  }

  public toggleAutoSellRarity(r: Rarity): boolean {
    if (!this.data.autoSellRarities) this.data.autoSellRarities = [];
    const idx = this.data.autoSellRarities.indexOf(r);
    let active = false;
    if (idx >= 0) {
      this.data.autoSellRarities.splice(idx, 1);
      active = false;
    } else {
      this.data.autoSellRarities.push(r);
      active = true;
    }
    this.emit();
    return active;
  }

  private isBulkSellable(it: OwnedItem, rarity: Rarity): boolean {
    if (it.rarity !== rarity) return false;
    if (it.slot === 'soul') return false;
    if (this.isEquipped(it.uid)) return false;
    if (it.socketedGemUids.length > 0) return false;
    return true;
  }

  public getBulkSellPreview(rarity: Rarity): { count: number; gold: number } {
    let count = 0;
    let gold = 0;
    for (const it of this.data.inventory) {
      if (this.isBulkSellable(it, rarity)) {
        count += 1;
        gold += getSellValue(it);
      }
    }
    return { count, gold };
  }

  public sellItemsByRarity(rarity: Rarity): { count: number; gold: number } {
    let count = 0;
    let gold = 0;
    const kept: OwnedItem[] = [];
    for (const it of this.data.inventory) {
      if (this.isBulkSellable(it, rarity)) {
        count += 1;
        gold += getSellValue(it);
        this.unseenItemUids.delete(it.uid);
      } else {
        kept.push(it);
      }
    }
    if (count > 0) {
      this.data.inventory = kept;
      this.data.gold += gold;
      this.emit();
    }
    return { count, gold };
  }

  // === GEMAS & FUSÃO (3 IGUAIS -> PRÓXIMO TIER!) ===

  public socketGemIntoEquippedWeapon(gemUid: string): { ok: boolean; msg: string } {
    const weapon = this.getEquippedWeapon();
    const gem = this.getGem(gemUid);
    if (!gem) return { ok: false, msg: 'Gema não encontrada.' };
    this.unseenGemUids.delete(gemUid);
    const prevHost = this.isGemSocketedAnywhere(gemUid);
    if (prevHost) {
      prevHost.socketedGemUids = prevHost.socketedGemUids.filter((id) => id !== gemUid);
    }
    if (weapon.socketedGemUids.length >= weapon.gemSlots) {
      weapon.socketedGemUids.pop();
    }
    weapon.socketedGemUids.push(gemUid);
    this.emit();
    return { ok: true, msg: `Gema encaixada em ${weapon.name}!` };
  }

  public unsocketGemFromEquippedWeapon(slotIdx: number): void {
    const weapon = this.getEquippedWeapon();
    if (slotIdx >= 0 && slotIdx < weapon.socketedGemUids.length) {
      weapon.socketedGemUids.splice(slotIdx, 1);
      this.emit();
    }
  }

  public craftGem(): { ok: boolean; gem?: OwnedGem; msg: string } {
    if (this.data.gemDust < GEM_CRAFT_COST) {
      return { ok: false, msg: `Precisa de ${GEM_CRAFT_COST} fragmentos para lapidar!` };
    }
    this.data.gemDust -= GEM_CRAFT_COST;
    // Lapidação sempre cria Gema Bruta (T1) — funda 3 iguais para Lapidada (T2) e Radiante (T3)!
    const kind = GEM_KINDS[Math.floor(Math.random() * GEM_KINDS.length)];
    const gem = createGem(kind, 1);
    this.data.gems.unshift(gem);
    this.unseenGemUids.add(gem.uid);
    this.emit();
    return { ok: true, gem, msg: `Lapidou ${GEM_CATALOG[kind].name} Bruta (T1)! Funda 3 p/ T2.` };
  }

  /** Retorna grupos fundíveis (3+ gemas não-radiantes do mesmo tipo e tier) */
  public getFusibleGemGroups(): { kind: GemKind; tier: 1 | 2; count: number }[] {
    const map = new Map<string, { kind: GemKind; tier: 1 | 2; count: number }>();
    for (const g of this.data.gems) {
      if (g.tier >= 3) continue;
      const key = `${g.kind}_${g.tier}`;
      const cur = map.get(key) ?? { kind: g.kind, tier: g.tier as 1 | 2, count: 0 };
      cur.count += 1;
      map.set(key, cur);
    }
    return [...map.values()].filter((v) => v.count >= 3);
  }

  public fuseGems(kind: GemKind, tier: 1 | 2): { ok: boolean; newGem?: OwnedGem; msg: string } {
    const matching = this.data.gems.filter((g) => g.kind === kind && g.tier === tier);
    if (matching.length < 3) return { ok: false, msg: 'Precisa de 3 gemas iguais!' };

    // Prioriza consumir gemas não encaixadas primeiro
    matching.sort(
      (a, b) =>
        Number(!!this.isGemSocketedAnywhere(a.uid)) -
        Number(!!this.isGemSocketedAnywhere(b.uid))
    );
    const consumed = matching.slice(0, 3);
    const consumedIds = new Set(consumed.map((g) => g.uid));

    // Remove de qualquer arma se alguma consumida estava encaixada
    for (const it of this.data.inventory) {
      if (it.slot === 'weapon' && it.socketedGemUids.some((id) => consumedIds.has(id))) {
        it.socketedGemUids = it.socketedGemUids.filter((id) => !consumedIds.has(id));
      }
    }
    this.data.gems = this.data.gems.filter((g) => !consumedIds.has(g.uid));

    const nextTier = (tier + 1) as 2 | 3;
    const fused = createGem(kind, nextTier);
    this.data.gems.unshift(fused);
    this.unseenGemUids.add(fused.uid);
    this.emit();
    return { ok: true, newGem: fused, msg: `Fusão concluída! Gema T${nextTier} criada!` };
  }

  // === ÁRVORE DE HABILIDADES ===

  public isSkillUnlocked(skillId: SkillId): boolean {
    const node = getSkillNode(skillId);
    if (!node.requires) return true;
    return (this.data.skills[node.requires.id] ?? 0) >= node.requires.minLevel;
  }

  public upgradeSkill(skillId: SkillId): { ok: boolean; msg: string } {
    const node = getSkillNode(skillId);
    if (!this.isSkillUnlocked(skillId)) {
      const req = getSkillNode(node.requires!.id);
      return { ok: false, msg: `Requer ${req.shortName} Nv.${node.requires!.minLevel}!` };
    }
    const cur = this.data.skills[skillId] ?? 0;
    if (cur >= node.maxLevel) return { ok: false, msg: 'Nível máximo atingido!' };

    if (this.data.skillPoints > 0 && skillId !== 'multishot') {
      this.data.skillPoints -= 1;
      this.data.skills[skillId] = cur + 1;
      this.emit();
      return { ok: true, msg: `${node.name} Nv.${cur + 1}!` };
    }

    const cost = getSkillCost(node, cur);
    if (this.data.gold < cost) return { ok: false, msg: `Precisa de ${cost} Ouro!` };
    this.data.gold -= cost;
    this.data.skills[skillId] = cur + 1;
    this.emit();
    return { ok: true, msg: `${node.name} Nv.${cur + 1}!` };
  }

  public getBranchPointsSpent(branch: 'destruction' | 'arcane' | 'bastion'): number {
    const map: Record<'destruction' | 'arcane' | 'bastion', SkillId[]> = {
      destruction: ['power', 'weapon_reach', 'crit_mastery', 'multishot'],
      arcane: ['attack_speed', 'cdr_mastery', 'skill_power', 'ult_fury', 'arcane_surge'],
      bastion: ['vitality', 'parry_guard', 'gold_harvest', 'chest_hunter'],
    };
    return map[branch].reduce((acc, id) => acc + (this.data.skills[id] ?? 0), 0);
  }

  public resetSkillBranch(branch: 'destruction' | 'arcane' | 'bastion'): { ok: boolean; refundedPts: number; msg: string } {
    const map: Record<'destruction' | 'arcane' | 'bastion', SkillId[]> = {
      destruction: ['power', 'weapon_reach', 'crit_mastery', 'multishot'],
      arcane: ['attack_speed', 'cdr_mastery', 'skill_power', 'ult_fury', 'arcane_surge'],
      bastion: ['vitality', 'parry_guard', 'gold_harvest', 'chest_hunter'],
    };
    let refundedPts = 0;
    let refundedGold = 0;
    for (const id of map[branch]) {
      const lvl = this.data.skills[id] ?? 0;
      if (lvl <= 0) continue;
      if (id === 'multishot') {
        const node = getSkillNode(id);
        for (let i = 0; i < lvl; i++) refundedGold += getSkillCost(node, i);
      } else {
        refundedPts += lvl;
      }
      this.data.skills[id] = 0;
    }
    if (refundedPts === 0 && refundedGold === 0) {
      return { ok: false, refundedPts: 0, msg: 'Nenhum ponto investido neste ramo.' };
    }
    this.data.skillPoints += refundedPts;
    this.data.gold += refundedGold;
    this.emit();
    const extras = refundedGold > 0 ? ` e +${refundedGold} Ouro` : '';
    return { ok: true, refundedPts, msg: `Ramo resetado: +${refundedPts} Ponto(s)${extras}!` };
  }

  // === ÁRVORE DE ESPECIALIZAÇÃO POR SKILL ATIVA ===

  public getSkillUpgradeBudget(): number {
    return getMaxSkillUpgradeBudget(this.data.heroLevel, this.data.skills.skill_power ?? 0);
  }

  public getSkillUpgradeAlloc(skillId: string): SkillUpgradeAllocation {
    return (this.data.skillUpgrades?.[skillId] as SkillUpgradeAllocation | undefined) ?? {};
  }

  public getSkillModifiers(skillId: string): ComputedSkillModifiers {
    return computeSkillModifiers(this.getSkillUpgradeAlloc(skillId));
  }

  public upgradeActiveSkillNode(skillId: string, nodeId: SkillUpgradeNodeId): { ok: boolean; msg: string } {
    if (!this.data.skillUpgrades) this.data.skillUpgrades = {};
    const alloc: SkillUpgradeAllocation = { ...this.getSkillUpgradeAlloc(skillId) };
    const def = getSkillUpgradeNode(nodeId);
    const budget = this.getSkillUpgradeBudget();
    const spent = getSkillPointsSpent(alloc);

    if (spent >= budget) {
      return { ok: false, msg: `Limite atingido (${spent}/${budget} pts nesta skill)! Suba de Nível ou resete.` };
    }
    if (!isSkillUpgradeNodeUnlocked(nodeId, alloc)) {
      const req = getSkillUpgradeNode(def.requires!.id);
      return { ok: false, msg: `Requer ${req.shortName} Nv.${def.requires!.minRank}!` };
    }
    const cur = alloc[nodeId] ?? 0;
    if (cur >= def.maxRank) {
      return { ok: false, msg: `${def.name} já está no nível máximo!` };
    }

    alloc[nodeId] = cur + 1;
    this.data.skillUpgrades[skillId] = alloc;
    this.emit();
    return { ok: true, msg: `${def.name} Nv.${cur + 1}/${def.maxRank}!` };
  }

  public resetActiveSkillTree(skillId: string): { ok: boolean; msg: string } {
    const spent = getSkillPointsSpent(this.getSkillUpgradeAlloc(skillId));
    if (spent <= 0) return { ok: false, msg: 'Nenhum ponto investido nesta skill.' };
    if (!this.data.skillUpgrades) this.data.skillUpgrades = {};
    this.data.skillUpgrades[skillId] = {};
    this.emit();
    return { ok: true, msg: `Árvore da skill resetada (+${spent} pts liberados)!` };
  }

  public isSkillSlotUnlocked(slot: 0 | 1 | 2): boolean {
    return checkSkillSlotUnlocked(slot, this.data.heroLevel, this.data.rebornCount ?? 0);
  }

  public canReborn(): boolean {
    return this.data.heroLevel >= MAX_LEVEL_FOR_REBORN;
  }

  public performReborn(ascensionId: HeroAscensionId): { ok: boolean; msg: string; relicItem?: OwnedItem } {
    const asc = getHeroAscension(ascensionId);
    if (!asc) return { ok: false, msg: 'Ascensão inválida.' };
    if (asc.baseClass !== this.data.heroClass) {
      return { ok: false, msg: `Mude para ${getHeroClass(asc.baseClass).name} antes de ascender para ${asc.name}!` };
    }
    if (this.data.heroLevel < MAX_LEVEL_FOR_REBORN) {
      return { ok: false, msg: `Alcance o Nível ${MAX_LEVEL_FOR_REBORN} no Coliseu para fazer Reborn!` };
    }

    const nextReborn = (this.data.rebornCount ?? 0) + 1;
    this.data.rebornCount = nextReborn;
    this.data.ascension = ascensionId;
    this.data.heroLevel = 1;
    this.data.heroXp = 0;
    this.data.skillPoints += 4;

    const relicRarity: Rarity = nextReborn >= 2 ? 'lendario' : 'epico';
    const relic = createOwnedItem(asc.starterWeaponTemplateId, relicRarity, 3);
    this.data.inventory.unshift(relic);
    this.data.equipped.weaponUid = relic.uid;
    this.unseenItemUids.add(relic.uid);
    this.emit();
    return {
      ok: true,
      relicItem: relic,
      msg: `${nextReborn}º REBORN CONCLUÍDO! Ascendeu para ${asc.name.toUpperCase()} (+4 pts & ${relic.name} +3)!`,
    };
  }

  public getUnspentActiveSkillSpecCount(): number {
    const l = this.computePlayerLoadout();
    const active = getWeaponActiveSkills(
      l.elementId,
      l.archetype,
      l.grimoireElement,
      l.heroClass ?? this.data.heroClass,
      l.offhandKind,
      l.skillCooldownMult ?? 1,
      l.skillUpgrades as Record<string, SkillUpgradeAllocation> | undefined,
      l.ascension
    );
    const budget = this.getSkillUpgradeBudget();
    let count = 0;
    for (const sk of active) {
      if (!this.isSkillSlotUnlocked(sk.slot)) continue;
      if (getSkillPointsSpent(this.getSkillUpgradeAlloc(sk.id)) < budget) {
        count += 1;
      }
    }
    return count;
  }

  // === LOJA & BAÚS ===

  public buyShopOffer(offerId: string): { ok: boolean; item?: OwnedItem; msg: string } {
    const offer = this.data.shopOffers.find((o) => o.id === offerId);
    if (!offer || offer.purchased) return { ok: false, msg: 'Indisponível.' };
    if (this.data.gold < offer.price) return { ok: false, msg: `Precisa de ${offer.price} Ouro!` };
    this.data.gold -= offer.price;
    offer.purchased = true;
    const item = createOwnedItem(offer.templateId, offer.rarity, 0);
    this.data.inventory.unshift(item);
    this.unseenItemUids.add(item.uid);
    this.emit();
    return { ok: true, item, msg: `${item.name} adquirido!` };
  }

  public refreshShop(): { ok: boolean; msg: string } {
    const cost = 45;
    if (this.data.gold < cost) return { ok: false, msg: `Precisa de ${cost} Ouro.` };
    this.data.gold -= cost;
    this.data.shopOffers = generateWeaponShopOffers(this.data.maxFloor, this.data.heroClass, this.data.heroLevel);
    this.emit();
    return { ok: true, msg: 'Mercador reabastecido!' };
  }

  public openChest(category: ChestCategory, cost: number): { ok: boolean; item?: OwnedItem; msg: string } {
    const cfg = CHEST_CATALOG.find((c) => c.id === category);
    if (cfg && this.data.heroLevel < cfg.minHeroLevel) {
      return { ok: false, msg: `Desbloqueia no Nível ${cfg.minHeroLevel}! Veja BUILD → TIERS.` };
    }
    if (this.data.gold < cost) return { ok: false, msg: `Precisa de ${cost} Ouro!` };
    this.data.gold -= cost;
    const item = rollChestItem(category, this.data.heroClass, this.data.heroLevel);
    this.data.inventory.unshift(item);
    this.unseenItemUids.add(item.uid);
    this.emit();
    return { ok: true, item, msg: `Baú aberto: ${item.name}!` };
  }

  // === SISTEMA DE MAPAS & MASMORRAS PVE ===

  public getActiveMap(): DungeonMapDef {
    return getDungeonMap(this.data.activeMapId as DungeonMapId | undefined);
  }

  public isMapUnlocked(id: DungeonMapId): boolean {
    const m = getDungeonMap(id);
    return this.data.maxFloor >= m.unlockFloor;
  }

  public setActiveMap(id: DungeonMapId): { ok: boolean; msg: string } {
    const m = getDungeonMap(id);
    if (!this.isMapUnlocked(id)) {
      return { ok: false, msg: `Desbloqueia no Andar ${m.unlockFloor}!` };
    }
    this.data.activeMapId = id;
    if (this.data.floor < m.unlockFloor) {
      this.data.floor = m.unlockFloor;
    }
    this.emit();
    return { ok: true, msg: `Viajou para ${m.name}!` };
  }

  // === ECONOMIA PVE: SEM XP E OURO/BAÚS CONTROLADOS PELA ÁRVORE DE HABILIDADES + BÔNUS DO MAPA ===

  public recordPveMobKill(
    goldBase: number,
    isBoss: boolean
  ): {
    goldEarned: number;
    chestDropped: { category: ChestCategory; item: OwnedItem } | null;
    autoSold: { itemName: string; rarity: Rarity; gold: number } | null;
  } {
    this.data.totalKills += 1;
    const activeMap = this.getActiveMap();

    // 1. Ouro: mobs NÃO dão ouro se 'gold_harvest' === 0!
    const goldLvl = this.data.skills.gold_harvest ?? 0;
    let goldEarned = 0;
    if (goldLvl > 0) {
      goldEarned = Math.max(1, Math.round(goldBase * (0.35 + goldLvl * 0.25) * activeMap.goldMult));
      this.data.gold += goldEarned;
    }

    // 2. Drop de Baús e Itens escalados pelo NÍVEL DO HERÓI + Caçador de Baús!
    const hunterLvl = this.data.skills.chest_hunter ?? 0;
    const lvl = this.data.heroLevel;
    const chestChance = isBoss
      ? Math.min(0.76, 0.18 + lvl * 0.014 + hunterLvl * 0.05 + activeMap.chestBonus * 0.65)
      : Math.min(0.18, 0.012 + lvl * 0.004 + hunterLvl * 0.015 + activeMap.chestBonus * 0.18);

    let chestDropped: { category: ChestCategory; item: OwnedItem } | null = null;
    let autoSold: { itemName: string; rarity: Rarity; gold: number } | null = null;
    if (Math.random() < chestChance) {
      const category = rollChestCategoryFromDrop(this.data.floor, hunterLvl, isBoss, lvl);
      const item = rollChestItem(category, this.data.heroClass, lvl);
      if (this.isAutoSellRarity(item.rarity)) {
        const val = getSellValue(item);
        this.data.gold += val;
        autoSold = { itemName: item.name, rarity: item.rarity, gold: val };
      } else {
        this.data.inventory.unshift(item);
        this.unseenItemUids.add(item.uid);
        chestDropped = { category, item };
      }
    }

    this.save();
    if (chestDropped || autoSold) this.emit();
    return { goldEarned, chestDropped, autoSold };
  }

  public addGemDust(amount: number): void {
    this.data.gemDust += amount;
    this.save();
  }

  public grantRandomGem(): OwnedGem {
    const g = rollRandomGem(this.data.floor, this.data.heroLevel);
    this.data.gems.unshift(g);
    this.unseenGemUids.add(g.uid);
    this.emit();
    return g;
  }

  public advanceInfiniteFloor(): {
    newFloor: number;
    droppedGem: OwnedGem | null;
    unlockedMap: DungeonMapDef | null;
  } {
    this.data.floor += 1;
    if (this.data.floor > this.data.maxFloor) {
      this.data.maxFloor = this.data.floor;
    }

    // Avança automaticamente para o próximo bioma/masmorra ao atingir seu andar de desbloqueio!
    let unlockedMap: DungeonMapDef | null = null;
    const nextBiome = DUNGEON_MAPS.find((m) => m.unlockFloor === this.data.floor);
    if (nextBiome && this.data.activeMapId !== nextBiome.id) {
      this.data.activeMapId = nextBiome.id;
      unlockedMap = nextBiome;
    }

    // Ao vencer o andar, concede Fragmentos de Gema para incentivar a Lapidação + Fusão 3→1!
    const dustBonus = 8 + this.data.floor * 2;
    this.data.gemDust += dustBonus;
    const droppedGem: OwnedGem | null = null;
    this.emit();
    return { newFloor: this.data.floor, droppedGem, unlockedMap };
  }

  public stepBackFloorOnDefeat(): { newFloor: number; steppedBack: boolean } {
    if (this.data.floor <= 1) return { newFloor: 1, steppedBack: false };
    this.data.floor -= 1;
    const curMap = this.getActiveMap();
    if (this.data.floor < curMap.unlockFloor) {
      this.data.activeMapId = getRecommendedMapForFloor(this.data.floor).id;
    }
    this.emit();
    return { newFloor: this.data.floor, steppedBack: true };
  }

  public setFloor(targetFloor: number): void {
    const clamped = Math.max(1, Math.min(this.data.maxFloor, targetFloor));
    if (clamped !== this.data.floor) {
      this.data.floor = clamped;
      this.emit();
    }
  }

  // === TORNEIO DO COLISEU (ÚNICA FONTE DE XP + ALMA LENDÁRIA AO CONCLUIR!) ===

  public getCurrentColiseumOpponentElement(): ElementId {
    const t = this.data.tournament;
    if (!t.roundElements || t.roundElements.length < COLISEUM_ROUNDS) {
      t.roundElements = rollTournamentBracket();
    }
    return t.roundElements[(t.currentRound - 1) % COLISEUM_ROUNDS];
  }

  public recordColiseumRoundVictory(): ColiseumRoundRewards {
    const t = this.data.tournament;
    const isBoss = t.currentRound >= COLISEUM_ROUNDS;
    const diff = t.difficulty;

    // XP exclusivo do Coliseu! (Escala por rodada e dificuldade)
    const xpEarned = Math.round((42 + t.currentRound * 22) * (1 + (diff - 1) * 0.45) * (isBoss ? 1.8 : 1));
    const goldEarned = Math.round((45 + t.currentRound * 24) * (1 + (diff - 1) * 0.5) * (isBoss ? 2.0 : 1));
    const gemDustEarned = Math.round((8 + t.currentRound * 3) * (1 + (diff - 1) * 0.35));

    this.data.gold += goldEarned;
    this.data.gemDust += gemDustEarned;
    this.data.heroXp += xpEarned;

    let leveledUp = false;
    while (
      this.data.heroLevel < MAX_LEVEL_FOR_REBORN &&
      this.data.heroXp >= getXpForNextLevel(this.data.heroLevel)
    ) {
      this.data.heroXp -= getXpForNextLevel(this.data.heroLevel);
      this.data.heroLevel += 1;
      this.data.skillPoints += 1;
      leveledUp = true;
    }
    if (this.data.heroLevel >= MAX_LEVEL_FOR_REBORN) {
      this.data.heroXp = getXpForNextLevel(MAX_LEVEL_FOR_REBORN);
    }

    let tournamentCompleted = false;
    let soulAwarded: OwnedItem | null = null;

    if (isBoss) {
      tournamentCompleted = true;
      soulAwarded = createColiseumSoul(diff);
      this.data.inventory.unshift(soulAwarded);
      this.unseenItemUids.add(soulAwarded.uid);
      if (!this.data.unlockedSkins.includes('soberano_dragao')) {
        this.data.unlockedSkins.push('soberano_dragao');
      }
      // Reseta torneio com dificuldade +1 e nova chave!
      t.completions += 1;
      t.difficulty += 1;
      t.currentRound = 1;
      t.roundElements = rollTournamentBracket();
    } else {
      t.currentRound += 1;
    }

    this.emit();
    return {
      xpEarned,
      goldEarned,
      gemDustEarned,
      leveledUp,
      newLevel: this.data.heroLevel,
      tournamentCompleted,
      soulAwarded,
      nextDifficulty: t.difficulty,
    };
  }

  public resetTournamentRound(): void {
    this.data.tournament.currentRound = 1;
    this.data.tournament.roundElements = rollTournamentBracket();
    this.emit();
  }

  /**
   * Gera o oponente do Torneio do Coliseu escalado de acordo com:
   * 1) A Build e Habilidades atuais do jogador (desafio sempre dinâmico!)
   * 2) A Rodada atual (1..5, com Boss Final na Rodada 5)
   * 3) A Dificuldade do Torneio (I, II, III...)
   */
  public buildTournamentOpponent(): { name: string; isBoss: boolean; loadout: CombatLoadout } {
    const t = this.data.tournament;
    const p = this.computePlayerLoadout();
    const elem = this.getCurrentColiseumOpponentElement();
    const round = t.currentRound;
    const diff = t.difficulty;
    const isBoss = round >= COLISEUM_ROUNDS;

    const roundNames = [
      'Iniciado da Arena',
      'Duelista Rúnico',
      'Campeão Veterano',
      'Guardião Semifinal',
      'Lorde do Coliseu',
    ];
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][diff - 1] ?? `${diff}`;
    const name = `${roundNames[round - 1]} ${roman}`;

    // Fator de desafio mais rigoroso no Coliseu (progressão tática real!)
    const roundMult = (0.82 + (round - 1) * 0.09 + (isBoss ? 0.12 : 0)) * (1 + (diff - 1) * 0.18);
    const coliseumKits: {
      heroClass: HeroClassId;
      archetype: WeaponArchetype;
      offhandKind: OffhandKind;
    }[] = [
      { heroClass: 'guerreiro', archetype: 'espada', offhandKind: 'escudo' },
      { heroClass: 'assassino', archetype: 'adaga', offhandKind: 'adaga_sec' },
      { heroClass: 'conjurador', archetype: 'cajado', offhandKind: 'grimorio' },
      { heroClass: 'guerreiro', archetype: 'machado', offhandKind: 'espada_sec' },
      { heroClass: 'atirador', archetype: 'arco', offhandKind: 'aljava' },
    ];
    const kit = isBoss
      ? diff % 2 === 1
        ? { heroClass: 'guerreiro' as HeroClassId, archetype: 'espada' as WeaponArchetype, offhandKind: 'espada_sec' as OffhandKind }
        : { heroClass: 'conjurador' as HeroClassId, archetype: 'cetro' as WeaponArchetype, offhandKind: 'grimorio' as OffhandKind }
      : coliseumKits[(round + diff - 2) % coliseumKits.length];
    // Segundo elemento (Grimório) para sinergias reais no Coliseu!
    const allEls = ELEMENT_LIST.map((e) => e.id);
    const grimEl = allEls[(allEls.indexOf(elem) + round + diff) % allEls.length];
    const conjSyn = kit.heroClass === 'conjurador' ? resolveElementSynergy(elem, grimEl) : null;
    const synNameMap: Record<OffhandKind, string> = {
      grimorio: conjSyn?.name ?? 'Ressonância Arcana',
      escudo: 'Guardião da Égide',
      espada_sec: 'Fúria das Duas Lâminas',
      aljava: 'Rajada Infinita',
      luneta: 'Atirador de Elite',
      adaga_sec: 'Lâminas Gêmeas',
      veneno: 'Ceifador Tóxico',
    };
    // Armas dos oponentes do Coliseu crescem conforme a dificuldade e a rodada!
    const weaponScale = Number(
      Math.min(1.58, 1.0 + (diff - 1) * 0.1 + (round - 1) * 0.05 + (isBoss ? 0.12 : 0)).toFixed(2)
    );
    const elPal = getElement(elem).palette;
    const offPal = getElement(grimEl).palette;

    const oppBaseSkills = getWeaponActiveSkills(
      elem,
      kit.archetype,
      grimEl,
      kit.heroClass,
      kit.offhandKind,
      1.0
    );
    const oppSkillUpgrades: Record<string, SkillUpgradeAllocation> = {};
    oppBaseSkills.forEach((sk, idx) => {
      oppSkillUpgrades[sk.id] = buildColiseumSkillUpgrades(diff, round + idx);
    });

    return {
      name,
      isBoss,
      loadout: {
        heroClass: kit.heroClass,
        elementId: elem,
        grimoireElement: grimEl,
        offhandKind: kit.offhandKind,
        weaponColor: elPal.light,
        offhandColor: offPal.light,
        synergyId: conjSyn?.id,
        synergyName: synNameMap[kit.offhandKind],
        synergyColor: conjSyn?.color ?? elPal.light,
        synergySecondaryColor: conjSyn?.secondaryColor ?? offPal.light,
        archetype: kit.archetype,
        weaponName: isBoss ? `Relíquia do Lorde ${roman}` : `Arma de Torneio ${roman}`,
        weaponRarity: isBoss ? 'lendario' : round >= 3 ? 'epico' : 'raro',
        weaponUpgrade: Math.min(12, diff + round - 1),
        weaponScale,
        skillCooldownMult: Number(Math.max(0.78, 1.04 - (diff - 1) * 0.04 - (isBoss ? 0.05 : 0)).toFixed(2)),
        skillPowerMult: Number((0.88 + (round - 1) * 0.04 + (diff - 1) * 0.05).toFixed(2)),
        parryGuardLevel: isBoss ? Math.min(3, diff) : 0,
        skillUpgrades: oppSkillUpgrades,
        bonusHp: Math.round(Math.max(15, p.bonusHp * roundMult) + (isBoss ? 64 * diff : 12 * round)),
        bonusShield: Math.round(Math.max(10, p.bonusShield * roundMult) + (isBoss ? 28 * diff : 0)),
        damageMult: Number(Math.max(0.86, p.damageMult * (roundMult * 0.96)).toFixed(2)),
        castSpeedMult: Number(Math.min(2.05, Math.max(0.85, p.castSpeedMult * (0.82 + round * 0.045))).toFixed(2)),
        moveSpeedMult: Number(Math.min(1.38, 0.96 + round * 0.03).toFixed(2)),
        ultChargeMult: Number(Math.min(1.85, 0.92 + round * 0.07).toFixed(2)),
        lifesteal: isBoss ? 0.06 : 0,
        extraProjectiles: isBoss && diff >= 2 ? 1 : 0,
        critChance: Math.min(0.28, 0.04 + round * 0.02 + diff * 0.02),
        critDamageMult: Number((1.6 + diff * 0.05).toFixed(2)),
        mobGoldLevel: 0,
        chestHunterLevel: 0,
      },
    };
  }

  // === CÁLCULO COMPLETO DA BUILD (ARMA +12 + GEMAS + ARMADURA + ANEL + AMULETO + ALMA + SKILLS) ===

  public getActiveSynergy(): ElementSynergyDef | null {
    const weapon = this.getEquippedWeapon();
    const offhand = this.getItem(this.data.equipped.grimoireUid);
    return resolveClassSynergy(this.data.heroClass, weapon, offhand);
  }

  public computePlayerLoadout(): CombatLoadout {
    const weapon = this.getEquippedWeapon();
    const grim = this.getItem(this.data.equipped.grimoireUid);
    const synergy = resolveClassSynergy(this.data.heroClass, weapon, grim);
    const cls = getHeroClass(this.data.heroClass);
    const rawAsc = getHeroAscension(this.data.ascension);
    const asc = rawAsc && rawAsc.baseClass === this.data.heroClass ? rawAsc : null;
    const reborn = this.data.rebornCount ?? 0;
    const items = this.getEquippedItems();
    const sk = this.data.skills;
    const lvlBonus = this.data.heroLevel - 1;

    let bonusHp =
      lvlBonus * 16 +
      reborn * 55 +
      (sk.root_awaken ?? 0) * 20 +
      (sk.vitality ?? 0) * 42;
    let bonusShield =
      cls.bonusShield +
      (asc?.bonusShield ?? 0) +
      reborn * 16 +
      (synergy?.bonusShield ?? 0) +
      (sk.vitality ?? 0) * 12 +
      (sk.ult_fury ?? 0) * 16;
    let damageMult =
      1.0 +
      cls.damageMultBonus +
      (asc?.damageMultBonus ?? 0) +
      reborn * 0.16 +
      lvlBonus * 0.03 +
      (sk.root_awaken ?? 0) * 0.06 +
      (sk.power ?? 0) * 0.08 +
      (sk.crit_mastery ?? 0) * 0.04 +
      (cls.id !== 'conjurador' ? (sk.multishot ?? 0) * 0.12 : 0) +
      (synergy?.bonusDamageMult ?? 0);
    let castSpeedMult =
      1.0 +
      cls.castSpeedBonus +
      (asc?.castSpeedBonus ?? 0) +
      reborn * 0.08 +
      (sk.attack_speed ?? 0) * 0.06 +
      (sk.arcane_surge ?? 0) * 0.05 +
      (synergy?.bonusCastSpeed ?? 0);
    let moveSpeedMult = 1.0 + cls.moveSpeedBonus + (sk.arcane_surge ?? 0) * 0.05;
    let ultChargeMult = 1.0 + (cls.id === 'conjurador' ? 0.15 : 0) + (sk.ult_fury ?? 0) * 0.1;
    let lifesteal =
      cls.lifestealBonus +
      (asc?.lifestealBonus ?? 0) +
      (synergy?.bonusLifesteal ?? 0) +
      (sk.arcane_surge ?? 0) * 0.04;
    let extraProjectiles = (sk.multishot ?? 0) + (synergy?.bonusExtraProjectiles ?? 0);
    let critChance =
      0.05 +
      cls.critBonus +
      (asc?.critBonus ?? 0) +
      (sk.crit_mastery ?? 0) * 0.04 +
      (synergy?.bonusCrit ?? 0);

    for (const it of items) {
      const st = getEffectiveItemStats(it);
      bonusHp += st.bonusHp;
      bonusShield += st.bonusShield;
      damageMult += st.damageMult;
      castSpeedMult += st.castSpeedMult;
      moveSpeedMult += st.moveSpeedMult;
      ultChargeMult += st.ultChargeMult;
      lifesteal += st.lifesteal;
      extraProjectiles += st.extraProjectiles;
      critChance += st.critChance;
    }

    for (const gUid of weapon.socketedGemUids) {
      const gem = this.getGem(gUid);
      if (!gem) continue;
      const gs = getGemStats(gem);
      bonusHp += gs.bonusHp;
      bonusShield += gs.bonusShield;
      damageMult += gs.damageMult;
      castSpeedMult += gs.castSpeedMult;
      moveSpeedMult += gs.moveSpeedMult;
      ultChargeMult += gs.ultChargeMult;
      lifesteal += gs.lifesteal;
      critChance += gs.critChance;
    }

    const totalHpMult = cls.hpMult + (asc?.hpMultBonus ?? 0) + reborn * 0.18;
    bonusHp = Math.round(bonusHp * totalHpMult + (totalHpMult - 1) * 180);

    const ascCritDmg =
      asc?.id === 'renegado'
        ? 0.28
        : asc?.id === 'corsario'
        ? 0.22
        : asc?.id === 'trojan' || asc?.id === 'ninja'
        ? 0.18
        : asc
        ? 0.1
        : 0;
    const clsCritDmg = cls.id === 'assassino' ? 0.18 : cls.id === 'atirador' ? 0.1 : 0;
    const critDamageMult = Number(
      (1.65 + clsCritDmg + ascCritDmg + (sk.crit_mastery ?? 0) * 0.1 + reborn * 0.06).toFixed(2)
    );

    return {
      heroClass: this.data.heroClass,
      ascension: asc?.id ?? null,
      rebornCount: reborn,
      skinId: this.data.activeSkin,
      elementId: weapon.element ?? 'fogo',
      grimoireElement: grim?.element,
      offhandKind: grim?.offhandKind,
      weaponColor: getElement(weapon.element ?? 'fogo').palette.light,
      offhandColor: grim?.element ? getElement(grim.element).palette.light : '#dfbe82',
      synergyId: synergy?.id,
      synergyName: synergy?.name,
      synergyColor: synergy?.color,
      synergySecondaryColor: synergy?.secondaryColor,
      synergySubAbilityName: synergy?.subAbilityName,
      synergySubAbilityDesc: synergy?.subAbilityDesc,
      archetype: weapon.archetype ?? 'cajado',
      weaponName: weapon.name,
      weaponRarity: weapon.rarity,
      weaponUpgrade: weapon.upgrade,
      weaponScale: Number((1.0 + (sk.weapon_reach ?? 0) * 0.05).toFixed(2)),
      skillCooldownMult: Number(Math.max(0.65, 1.0 - (sk.cdr_mastery ?? 0) * 0.06).toFixed(2)),
      skillPowerMult: Number((1.0 + (sk.skill_power ?? 0) * 0.1).toFixed(2)),
      parryGuardLevel: sk.parry_guard ?? 0,
      skillUpgrades: this.data.skillUpgrades ?? {},
      bonusHp,
      bonusShield,
      damageMult: Number(damageMult.toFixed(2)),
      castSpeedMult: Number(Math.min(2.6, castSpeedMult).toFixed(2)),
      moveSpeedMult: Number(Math.min(1.65, moveSpeedMult).toFixed(2)),
      ultChargeMult: Number(Math.min(2.5, ultChargeMult).toFixed(2)),
      lifesteal: Number(Math.min(0.45, lifesteal).toFixed(2)),
      extraProjectiles: Math.min(3, extraProjectiles),
      critChance: Number(Math.min(0.75, critChance).toFixed(2)),
      critDamageMult,
      mobGoldLevel: sk.gold_harvest ?? 0,
      chestHunterLevel: sk.chest_hunter ?? 0,
    };
  }

  /**
   * Poder de Batalha (BP) = SOMA EXATA do BP de todos os itens equipados + gemas encaixadas!
   */
  public getBattlePowerBreakdown(): {
    rows: { slot: EquipSlot | 'gems'; label: string; itemName: string; bp: number; item: OwnedItem | null }[];
    total: number;
  } {
    const eq = this.data.equipped;
    const slotDefs: { slot: EquipSlot; label: string; uid: string | null }[] = [
      { slot: 'weapon', label: 'Arma', uid: eq.weaponUid },
      { slot: 'grimoire', label: 'Grimório', uid: eq.grimoireUid },
      { slot: 'helmet', label: 'Elmo', uid: eq.helmetUid },
      { slot: 'armor', label: 'Armadura', uid: eq.armorUid },
      { slot: 'boots', label: 'Botas', uid: eq.bootsUid },
      { slot: 'ring', label: 'Anel', uid: eq.ringUid },
      { slot: 'amulet', label: 'Amuleto', uid: eq.amuletUid },
      { slot: 'soul', label: 'Alma', uid: eq.soulUid },
    ];

    const rows: { slot: EquipSlot | 'gems'; label: string; itemName: string; bp: number; item: OwnedItem | null }[] = [];
    let total = 0;

    for (const def of slotDefs) {
      const it = this.getItem(def.uid);
      const bp = it ? getItemBattlePower(it) : 0;
      total += bp;
      rows.push({
        slot: def.slot,
        label: def.label,
        itemName: it ? `${it.name} +${it.upgrade}` : 'Vazio',
        bp,
        item: it,
      });
    }

    const weapon = this.getEquippedWeapon();
    let gemsBp = 0;
    let gemCount = 0;
    for (const gUid of weapon.socketedGemUids) {
      const g = this.getGem(gUid);
      if (g) {
        gemsBp += getGemBattlePower(g);
        gemCount += 1;
      }
    }
    total += gemsBp;
    rows.push({
      slot: 'gems',
      label: 'Gemas',
      itemName: gemCount > 0 ? `${gemCount} encaixada(s)` : 'Nenhuma',
      bp: gemsBp,
      item: null,
    });

    return { rows, total };
  }

  public getBuildPower(): number {
    return this.getBattlePowerBreakdown().total;
  }

  // === SISTEMA DE NOTIFICAÇÕES (BOLINHAS VERMELHAS) ===

  public markItemSeen(uid: string): void {
    if (this.unseenItemUids.delete(uid)) {
      this.emit();
    }
  }

  public markAllGemsSeen(): void {
    if (this.unseenGemUids.size > 0) {
      this.unseenGemUids.clear();
      this.emit();
    }
  }

  public markShopVisited(): void {
    const g = this.data.gold;
    this.shopNotifiedTier = g >= 960 ? 4 : g >= 440 ? 3 : g >= 195 ? 2 : g >= 85 ? 1 : 0;
  }

  public markColiseumVisited(): void {
    this.coliseumVisited = true;
  }

  public getBadgeState(): HudBadgeState {
    const d = this.data;
    const eq = d.equipped;
    const weapon = this.getEquippedWeapon();

    // 1. BUILD: itens novos + slots vazios que possuem item disponível na mochila
    const buildSlots: Record<EquipSlot, number> = {
      weapon: 0,
      grimoire: 0,
      helmet: 0,
      armor: 0,
      boots: 0,
      ring: 0,
      amulet: 0,
      soul: 0,
    };

    for (const it of d.inventory) {
      if ((it.slot === 'weapon' || it.slot === 'grimoire') && (it.heroClass ?? 'conjurador') !== d.heroClass) {
        continue;
      }
      if (this.unseenItemUids.has(it.uid)) {
        buildSlots[it.slot] += 1;
      }
    }

    const eqMap: Record<EquipSlot, string | null> = {
      weapon: eq.weaponUid,
      grimoire: eq.grimoireUid,
      helmet: eq.helmetUid,
      armor: eq.armorUid,
      boots: eq.bootsUid,
      ring: eq.ringUid,
      amulet: eq.amuletUid,
      soul: eq.soulUid,
    };
    let emptyEquipableCount = 0;
    (['weapon', 'grimoire', 'helmet', 'armor', 'boots', 'ring', 'amulet', 'soul'] as EquipSlot[]).forEach((sl) => {
      if (!eqMap[sl] && d.inventory.some((i) => i.slot === sl && ((sl !== 'weapon' && sl !== 'grimoire') || (i.heroClass ?? 'conjurador') === d.heroClass))) {
        emptyEquipableCount += 1;
        if (buildSlots[sl] === 0) buildSlots[sl] = 1;
      }
    });

    const buildTotal =
      buildSlots.weapon +
      buildSlots.grimoire +
      buildSlots.helmet +
      buildSlots.armor +
      buildSlots.boots +
      buildSlots.ring +
      buildSlots.amulet +
      buildSlots.soul;

    // 2. GEMAS: gema nova + fusão pronta + lapidar disponível + slot vazio com gema solta
    const freeGems = d.gems.filter((g) => !this.isGemSocketedAnywhere(g.uid));
    const gemsEmptySocketWithFreeGem =
      weapon.socketedGemUids.length < weapon.gemSlots && freeGems.length > 0;
    const gemsCanFuse = this.getFusibleGemGroups().length > 0;
    const gemsCanCraft = d.gemDust >= GEM_CRAFT_COST;
    const gemsTotal =
      this.unseenGemUids.size +
      (gemsEmptySocketWithFreeGem ? 1 : 0) +
      (gemsCanFuse ? 1 : 0) +
      (gemsCanCraft ? 1 : 0);

    // 3. SKILLS: pontos disponíveis vindos do Coliseu
    const skillsTotal = d.skillPoints;

    // 4. LOJA: ouro cruzou novo patamar de baú desde a última visita
    const curShopTier = d.gold >= 960 ? 4 : d.gold >= 440 ? 3 : d.gold >= 195 ? 2 : d.gold >= 85 ? 1 : 0;
    if (curShopTier < this.shopNotifiedTier) {
      this.shopNotifiedTier = curShopTier;
    }
    const shopTotal = curShopTier > this.shopNotifiedTier ? 1 : 0;

    // 5. COLISEU: ainda não visitou ou chegou no Boss Final (R5)
    const coliseumTotal =
      !this.coliseumVisited || d.tournament.currentRound >= COLISEUM_ROUNDS ? 1 : 0;

    // 6. STATUS: resumo se houver slot vazio equipável ou gema livre para slot vazio
    const statusTotal = emptyEquipableCount + (gemsEmptySocketWithFreeGem ? 1 : 0);

    return {
      status: statusTotal,
      build: buildTotal,
      buildSlots,
      gems: gemsTotal,
      gemsCanCraft,
      gemsCanFuse,
      gemsEmptySocketWithFreeGem,
      skills: skillsTotal,
      shop: shopTotal,
      coliseum: coliseumTotal,
    };
  }

  public getItemsBySlot(slot: EquipSlot): OwnedItem[] {
    const rank: Record<Rarity, number> = { mitico: 5, lendario: 4, epico: 3, raro: 2, comum: 1 };
    const activeCls = this.data.heroClass;
    return this.data.inventory
      .filter((i) => {
        if (i.slot !== slot) return false;
        if (slot === 'weapon' || slot === 'grimoire') {
          return (i.heroClass ?? 'conjurador') === activeCls;
        }
        return true;
      })
      .sort((a, b) => {
        const eq = Number(this.isEquipped(b.uid)) - Number(this.isEquipped(a.uid));
        if (eq !== 0) return eq;
        const r = rank[b.rarity] - rank[a.rarity];
        if (r !== 0) return r;
        const t = (b.soulTier ?? 0) - (a.soulTier ?? 0);
        if (t !== 0) return t;
        return b.upgrade - a.upgrade;
      });
  }

  public getFilteredInventory(
    category: 'all' | 'weapons' | 'armor' | 'boots' | 'accessories'
  ): OwnedItem[] {
    const rank: Record<Rarity, number> = { mitico: 5, lendario: 4, epico: 3, raro: 2, comum: 1 };
    const activeCls = this.data.heroClass;
    return this.data.inventory
      .filter((i) => {
        if ((i.slot === 'weapon' || i.slot === 'grimoire') && (i.heroClass ?? 'conjurador') !== activeCls) {
          return false;
        }
        if (category === 'all') return true;
        if (category === 'weapons') return i.slot === 'weapon' || i.slot === 'grimoire';
        if (category === 'armor') return i.slot === 'helmet' || i.slot === 'armor';
        if (category === 'boots') return i.slot === 'boots';
        return i.slot === 'ring' || i.slot === 'amulet' || i.slot === 'soul';
      })
      .sort((a, b) => {
        const eq = Number(this.isEquipped(b.uid)) - Number(this.isEquipped(a.uid));
        if (eq !== 0) return eq;
        const r = rank[b.rarity] - rank[a.rarity];
        if (r !== 0) return r;
        return b.upgrade - a.upgrade;
      });
  }
}
