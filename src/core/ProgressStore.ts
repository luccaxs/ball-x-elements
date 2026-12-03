import {
  ChestCategory,
  CombatLoadout,
  ElementId,
  EquipSlot,
  OwnedGem,
  OwnedItem,
  PlayerSaveData,
  Rarity,
  SkillId,
} from './types';
import {
  createGem,
  createOwnedItem,
  generateWeaponShopOffers,
  getEffectiveItemStats,
  getGemStats,
  getSellValue,
  getSkillCost,
  getSkillNode,
  getUpgradeCost,
  MAX_WEAPON_UPGRADE,
  rollChestItem,
  rollMobDropItem,
  rollRandomGem,
} from './ItemDatabase';

const STORAGE_KEY = 'ball_x_elements_darkfantasy_v3';
export const GEM_CRAFT_COST = 35;

export function getXpForNextLevel(level: number): number {
  return Math.round(70 + (level - 1) * 45 + (level - 1) * (level - 1) * 10);
}

export class ProgressStore {
  public data: PlayerSaveData;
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
    const aTunic = createOwnedItem('a_tunica_aprendiz', 'comum', 0);
    const starterGem = createGem('rubi', 1);

    return {
      heroLevel: 1,
      heroXp: 0,
      gold: 180,
      gemDust: 25,
      skillPoints: 2,
      floor: 1,
      maxFloor: 1,
      totalKills: 0,
      coliseumRank: 1,
      inventory: [wFire, wWater, wWind, aTunic],
      gems: [starterGem],
      equipped: {
        weaponUid: wFire.uid,
        armorUid: aTunic.uid,
        ringUid: null,
        amuletUid: null,
      },
      skills: {
        root_awaken: 1, // Raiz já desperta para abrir os 3 ramos imediatamente!
        power: 0,
        crit_mastery: 0,
        multishot: 0,
        attack_speed: 0,
        ult_fury: 0,
        arcane_surge: 0,
        vitality: 0,
        shield: 0,
        greed: 0,
      },
      shopOffers: generateWeaponShopOffers(1),
    };
  }

  private load(): PlayerSaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.createDefaultSave();
      const parsed = JSON.parse(raw) as PlayerSaveData;
      if (!parsed || !Array.isArray(parsed.inventory) || !parsed.equipped?.weaponUid) {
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
    [eq.weaponUid, eq.armorUid, eq.ringUid, eq.amuletUid].forEach((id) => {
      const it = this.getItem(id);
      if (it) out.push(it);
    });
    return out;
  }

  public isEquipped(uid: string): boolean {
    const eq = this.data.equipped;
    return (
      eq.weaponUid === uid ||
      eq.armorUid === uid ||
      eq.ringUid === uid ||
      eq.amuletUid === uid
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
    if (item.slot === 'weapon') this.data.equipped.weaponUid = item.uid;
    else if (item.slot === 'armor') this.data.equipped.armorUid = item.uid;
    else if (item.slot === 'ring') this.data.equipped.ringUid = item.uid;
    else if (item.slot === 'amulet') this.data.equipped.amuletUid = item.uid;
    this.emit();
    return true;
  }

  public upgradeItem(uid: string): { ok: boolean; msg: string } {
    const item = this.getItem(uid);
    if (!item) return { ok: false, msg: 'Item não encontrado.' };
    if (item.upgrade >= MAX_WEAPON_UPGRADE) {
      return { ok: false, msg: `Já está no máximo (+${MAX_WEAPON_UPGRADE})!` };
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

  // === GEMAS ===

  public socketGemIntoEquippedWeapon(gemUid: string): { ok: boolean; msg: string } {
    const weapon = this.getEquippedWeapon();
    const gem = this.getGem(gemUid);
    if (!gem) return { ok: false, msg: 'Gema não encontrada.' };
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
      return { ok: false, msg: `Precisa de ${GEM_CRAFT_COST} fragmentos!` };
    }
    this.data.gemDust -= GEM_CRAFT_COST;
    const gem = rollRandomGem(this.data.maxFloor + 1);
    this.data.gems.unshift(gem);
    this.emit();
    return { ok: true, gem, msg: 'Nova Gema lapidada!' };
  }

  // === ÁRVORE DE HABILIDADES DINÂMICA ===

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

  // === LOJA & BAÚS ===

  public buyShopOffer(offerId: string): { ok: boolean; item?: OwnedItem; msg: string } {
    const offer = this.data.shopOffers.find((o) => o.id === offerId);
    if (!offer || offer.purchased) return { ok: false, msg: 'Indisponível.' };
    if (this.data.gold < offer.price) return { ok: false, msg: `Precisa de ${offer.price} Ouro!` };
    this.data.gold -= offer.price;
    offer.purchased = true;
    const item = createOwnedItem(offer.templateId, offer.rarity, 0);
    this.data.inventory.unshift(item);
    this.emit();
    return { ok: true, item, msg: `${item.name} adquirido!` };
  }

  public refreshShop(): { ok: boolean; msg: string } {
    const cost = 40;
    if (this.data.gold < cost) return { ok: false, msg: `Precisa de ${cost} Ouro.` };
    this.data.gold -= cost;
    this.data.shopOffers = generateWeaponShopOffers(this.data.maxFloor);
    this.emit();
    return { ok: true, msg: 'Mercador reabastecido!' };
  }

  public openChest(category: ChestCategory, cost: number): { ok: boolean; item?: OwnedItem; msg: string } {
    if (this.data.gold < cost) return { ok: false, msg: `Precisa de ${cost} Ouro!` };
    this.data.gold -= cost;
    const item = rollChestItem(category);
    this.data.inventory.unshift(item);
    this.emit();
    return { ok: true, item, msg: `Baú aberto: ${item.name}!` };
  }

  // === PROGRESSÃO: OURO, XP, LEVEL UP & ANDARES ===

  public addFarmReward(baseGold: number, baseXp: number): { gold: number; leveledUp: boolean; newLevel: number } {
    const greedMult = 1 + (this.data.skills.greed ?? 0) * 0.18;
    const gold = Math.max(1, Math.round(baseGold * greedMult));
    const xp = Math.max(2, Math.round(baseXp * greedMult));

    this.data.gold += gold;
    this.data.heroXp += xp;
    this.data.totalKills += 1;

    let leveledUp = false;
    while (this.data.heroXp >= getXpForNextLevel(this.data.heroLevel)) {
      this.data.heroXp -= getXpForNextLevel(this.data.heroLevel);
      this.data.heroLevel += 1;
      this.data.skillPoints += 1;
      leveledUp = true;
    }

    this.save();
    return { gold, leveledUp, newLevel: this.data.heroLevel };
  }

  public addGemDust(amount: number): void {
    this.data.gemDust += amount;
    this.save();
  }

  public grantRandomMobDrop(): OwnedItem {
    const it = rollMobDropItem(this.data.floor);
    this.data.inventory.unshift(it);
    this.emit();
    return it;
  }

  public grantRandomGem(): OwnedGem {
    const g = rollRandomGem(this.data.floor);
    this.data.gems.unshift(g);
    this.emit();
    return g;
  }

  public advanceInfiniteFloor(): { newFloor: number; droppedItem: OwnedItem | null; droppedGem: OwnedGem | null } {
    this.data.floor += 1;
    if (this.data.floor > this.data.maxFloor) {
      this.data.maxFloor = this.data.floor;
      this.data.skillPoints += 1;
    }
    const droppedItem = Math.random() < 0.72 ? rollMobDropItem(this.data.floor) : null;
    if (droppedItem) this.data.inventory.unshift(droppedItem);
    const droppedGem = Math.random() < 0.45 ? rollRandomGem(this.data.floor) : null;
    if (droppedGem) this.data.gems.unshift(droppedGem);
    this.emit();
    return { newFloor: this.data.floor, droppedItem, droppedGem };
  }

  public setFloor(targetFloor: number): void {
    const clamped = Math.max(1, Math.min(this.data.maxFloor, targetFloor));
    if (clamped !== this.data.floor) {
      this.data.floor = clamped;
      this.emit();
    }
  }

  public recordColiseumVictory(ranked: boolean): { gold: number; gemDust: number; newRank: number } {
    const gold = 85 + this.data.coliseumRank * 35;
    const gemDust = 15 + this.data.coliseumRank * 4;
    this.data.gold += gold;
    this.data.gemDust += gemDust;
    if (ranked) this.data.coliseumRank += 1;
    this.emit();
    return { gold, gemDust, newRank: this.data.coliseumRank };
  }

  // === CÁLCULO COMPLETO DA BUILD ===

  public computePlayerLoadout(): CombatLoadout {
    const weapon = this.getEquippedWeapon();
    const items = this.getEquippedItems();
    const sk = this.data.skills;
    const lvlBonus = this.data.heroLevel - 1;

    let bonusHp = lvlBonus * 14 + (sk.root_awaken ?? 0) * 20 + (sk.vitality ?? 0) * 42;
    let bonusShield = (sk.shield ?? 0) * 24;
    let damageMult =
      1.0 +
      lvlBonus * 0.03 +
      (sk.root_awaken ?? 0) * 0.06 +
      (sk.power ?? 0) * 0.09 +
      (sk.crit_mastery ?? 0) * 0.04;
    let castSpeedMult = 1.0 + (sk.attack_speed ?? 0) * 0.07 + (sk.arcane_surge ?? 0) * 0.05;
    let moveSpeedMult = 1.0 + (sk.arcane_surge ?? 0) * 0.05;
    let ultChargeMult = 1.0 + (sk.ult_fury ?? 0) * 0.11;
    let lifesteal = (sk.arcane_surge ?? 0) * 0.05;
    let extraProjectiles = sk.multishot ?? 0;
    let critChance = 0.05 + (sk.crit_mastery ?? 0) * 0.04;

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

    return {
      elementId: weapon.element ?? 'fogo',
      weaponName: weapon.name,
      weaponRarity: weapon.rarity,
      weaponUpgrade: weapon.upgrade,
      bonusHp,
      bonusShield,
      damageMult: Number(damageMult.toFixed(2)),
      castSpeedMult: Number(Math.min(2.6, castSpeedMult).toFixed(2)),
      moveSpeedMult: Number(Math.min(1.65, moveSpeedMult).toFixed(2)),
      ultChargeMult: Number(Math.min(2.5, ultChargeMult).toFixed(2)),
      lifesteal: Number(Math.min(0.45, lifesteal).toFixed(2)),
      extraProjectiles: Math.min(3, extraProjectiles),
      critChance: Number(Math.min(0.7, critChance).toFixed(2)),
      goldMult: Number((1 + (sk.greed ?? 0) * 0.18).toFixed(2)),
    };
  }

  public getBuildPower(): number {
    const l = this.computePlayerLoadout();
    return Math.round(
      l.bonusHp * 0.5 +
        l.bonusShield * 0.8 +
        (l.damageMult - 1) * 240 +
        (l.castSpeedMult - 1) * 200 +
        (l.ultChargeMult - 1) * 140 +
        l.lifesteal * 260 +
        l.critChance * 180 +
        l.extraProjectiles * 75 +
        80
    );
  }

  public getItemsBySlot(slot: EquipSlot): OwnedItem[] {
    const rank: Record<Rarity, number> = { lendario: 4, epico: 3, raro: 2, comum: 1 };
    return this.data.inventory
      .filter((i) => i.slot === slot)
      .sort((a, b) => {
        const eq = Number(this.isEquipped(b.uid)) - Number(this.isEquipped(a.uid));
        if (eq !== 0) return eq;
        const r = rank[b.rarity] - rank[a.rarity];
        if (r !== 0) return r;
        return b.upgrade - a.upgrade;
      });
  }

  public buildColiseumGladiator(elementId: ElementId, ranked: boolean): CombatLoadout {
    const p = this.computePlayerLoadout();
    const rank = this.data.coliseumRank;
    if (!ranked) {
      return {
        elementId,
        weaponName: 'Gladiador Livre',
        weaponRarity: p.weaponRarity,
        weaponUpgrade: p.weaponUpgrade,
        bonusHp: Math.round(p.bonusHp * 0.95),
        bonusShield: Math.round(p.bonusShield * 0.9),
        damageMult: Number(Math.max(0.95, p.damageMult * 0.95).toFixed(2)),
        castSpeedMult: Number(Math.max(0.95, p.castSpeedMult * 0.95).toFixed(2)),
        moveSpeedMult: 1.02,
        ultChargeMult: 1.0,
        lifesteal: p.lifesteal * 0.4,
        extraProjectiles: p.extraProjectiles > 0 ? 1 : 0,
        critChance: 0.08,
        goldMult: 1,
      };
    }

    const scale = 1 + (rank - 1) * 0.22;
    return {
      elementId,
      weaponName: `Campeão Rank ${rank}`,
      weaponRarity: rank >= 6 ? 'lendario' : rank >= 4 ? 'epico' : rank >= 2 ? 'raro' : 'comum',
      weaponUpgrade: Math.min(12, rank),
      bonusHp: Math.round(20 + (rank - 1) * 58),
      bonusShield: Math.round(10 + (rank - 1) * 20),
      damageMult: Number((0.92 * scale).toFixed(2)),
      castSpeedMult: Number(Math.min(1.85, 0.95 + (rank - 1) * 0.08).toFixed(2)),
      moveSpeedMult: Number(Math.min(1.3, 0.98 + (rank - 1) * 0.03).toFixed(2)),
      ultChargeMult: Number(Math.min(1.7, 1.0 + (rank - 1) * 0.07).toFixed(2)),
      lifesteal: rank >= 4 ? 0.08 : 0,
      extraProjectiles: rank >= 5 ? 1 : 0,
      critChance: Math.min(0.25, 0.05 + rank * 0.02),
      goldMult: 1,
    };
  }
}
