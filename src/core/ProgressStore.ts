import {
  ChestCategory,
  CombatLoadout,
  ElementId,
  EquipSlot,
  GemKind,
  OwnedGem,
  OwnedItem,
  PlayerSaveData,
  Rarity,
  SkillId,
} from './types';
import { ELEMENT_LIST } from './ElementData';
import {
  createColiseumSoul,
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
  rollChestCategoryFromDrop,
  rollChestItem,
  rollRandomGem,
} from './ItemDatabase';

const STORAGE_KEY = 'ball_x_elements_coliseum_v4';
export const GEM_CRAFT_COST = 35;
export const COLISEUM_ROUNDS = 5;

export function getXpForNextLevel(level: number): number {
  return Math.round(75 + (level - 1) * 50 + (level - 1) * (level - 1) * 12);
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
      gold: 140,
      gemDust: 25,
      skillPoints: 2,
      floor: 1,
      maxFloor: 1,
      totalKills: 0,
      autoCastSkills: false,
      tournament: {
        difficulty: 1,
        currentRound: 1,
        completions: 0,
        roundElements: rollTournamentBracket(),
      },
      inventory: [wFire, wWater, wWind, aTunic],
      gems: [starterGem],
      equipped: {
        weaponUid: wFire.uid,
        armorUid: aTunic.uid,
        ringUid: null,
        amuletUid: null,
        soulUid: null,
      },
      skills: {
        root_awaken: 1,
        power: 0,
        crit_mastery: 0,
        multishot: 0,
        attack_speed: 0,
        ult_fury: 0,
        arcane_surge: 0,
        vitality: 0,
        gold_harvest: 0, // Mobs NÃO dão ouro até investir aqui!
        chest_hunter: 0,
      },
      shopOffers: generateWeaponShopOffers(1),
    };
  }

  private load(): PlayerSaveData {
    try {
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

  public toggleAutoCast(): boolean {
    this.data.autoCastSkills = !this.data.autoCastSkills;
    this.emit();
    return this.data.autoCastSkills;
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
    [eq.weaponUid, eq.armorUid, eq.ringUid, eq.amuletUid, eq.soulUid].forEach((id) => {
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
    if (item.slot === 'weapon') this.data.equipped.weaponUid = item.uid;
    else if (item.slot === 'armor') this.data.equipped.armorUid = item.uid;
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

  // === GEMAS & FUSÃO (3 IGUAIS -> PRÓXIMO TIER!) ===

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
      destruction: ['power', 'crit_mastery', 'multishot'],
      arcane: ['attack_speed', 'ult_fury', 'arcane_surge'],
      bastion: ['vitality', 'gold_harvest', 'chest_hunter'],
    };
    return map[branch].reduce((acc, id) => acc + (this.data.skills[id] ?? 0), 0);
  }

  public resetSkillBranch(branch: 'destruction' | 'arcane' | 'bastion'): { ok: boolean; refundedPts: number; msg: string } {
    const map: Record<'destruction' | 'arcane' | 'bastion', SkillId[]> = {
      destruction: ['power', 'crit_mastery', 'multishot'],
      arcane: ['attack_speed', 'ult_fury', 'arcane_surge'],
      bastion: ['vitality', 'gold_harvest', 'chest_hunter'],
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

  // === ECONOMIA PVE: SEM XP E OURO/BAÚS CONTROLADOS PELA ÁRVORE DE HABILIDADES ===

  public recordPveMobKill(
    goldBase: number,
    isBoss: boolean
  ): { goldEarned: number; chestDropped: { category: ChestCategory; item: OwnedItem } | null } {
    this.data.totalKills += 1;

    // 1. Ouro: mobs NÃO dão ouro se 'gold_harvest' === 0!
    const goldLvl = this.data.skills.gold_harvest ?? 0;
    let goldEarned = 0;
    if (goldLvl > 0) {
      // Escala progressiva controlada pela árvore
      goldEarned = Math.max(1, Math.round(goldBase * (0.35 + goldLvl * 0.25)));
      this.data.gold += goldEarned;
    }

    // 2. Drop de Baús (Chefes têm chance pequena base; Mobs só dropam baú se upar 'chest_hunter'!)
    const hunterLvl = this.data.skills.chest_hunter ?? 0;
    const chestChance = isBoss
      ? Math.min(0.85, 0.25 + hunterLvl * 0.09)
      : hunterLvl > 0
      ? Math.min(0.18, 0.025 + hunterLvl * 0.02)
      : 0;

    let chestDropped: { category: ChestCategory; item: OwnedItem } | null = null;
    if (Math.random() < chestChance) {
      const category = rollChestCategoryFromDrop(this.data.floor, hunterLvl, isBoss);
      const item = rollChestItem(category);
      this.data.inventory.unshift(item);
      chestDropped = { category, item };
    }

    this.save();
    if (chestDropped) this.emit();
    return { goldEarned, chestDropped };
  }

  public addGemDust(amount: number): void {
    this.data.gemDust += amount;
    this.save();
  }

  public grantRandomGem(): OwnedGem {
    const g = rollRandomGem(this.data.floor);
    this.data.gems.unshift(g);
    this.emit();
    return g;
  }

  public advanceInfiniteFloor(): { newFloor: number; droppedGem: OwnedGem | null } {
    this.data.floor += 1;
    if (this.data.floor > this.data.maxFloor) {
      this.data.maxFloor = this.data.floor;
    }
    const droppedGem = Math.random() < 0.45 ? rollRandomGem(this.data.floor) : null;
    if (droppedGem) this.data.gems.unshift(droppedGem);
    this.emit();
    return { newFloor: this.data.floor, droppedGem };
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
    while (this.data.heroXp >= getXpForNextLevel(this.data.heroLevel)) {
      this.data.heroXp -= getXpForNextLevel(this.data.heroLevel);
      this.data.heroLevel += 1;
      this.data.skillPoints += 1;
      leveledUp = true;
    }

    let tournamentCompleted = false;
    let soulAwarded: OwnedItem | null = null;

    if (isBoss) {
      tournamentCompleted = true;
      soulAwarded = createColiseumSoul(diff);
      this.data.inventory.unshift(soulAwarded);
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

    // Fator de desafio adaptativo: Rodada 1 começa ~0.78x do poder da build e sobe até ~1.18x no Boss + bônus de dificuldade!
    const roundMult = (0.76 + (round - 1) * 0.1 + (isBoss ? 0.08 : 0)) * (1 + (diff - 1) * 0.16);
    const archetypes: ('cajado' | 'grimorio' | 'cetro' | 'reliquia')[] = [
      'cajado',
      'grimorio',
      'cetro',
      'reliquia',
    ];

    return {
      name,
      isBoss,
      loadout: {
        elementId: elem,
        archetype: archetypes[(round + diff) % archetypes.length],
        weaponName: isBoss ? `Relíquia do Lorde ${roman}` : `Arma de Torneio ${roman}`,
        weaponRarity: isBoss ? 'lendario' : round >= 3 ? 'epico' : 'raro',
        weaponUpgrade: Math.min(12, diff + round - 1),
        bonusHp: Math.round(Math.max(10, p.bonusHp * roundMult) + (isBoss ? 55 * diff : 0)),
        bonusShield: Math.round(Math.max(8, p.bonusShield * roundMult) + (isBoss ? 25 * diff : 0)),
        damageMult: Number(Math.max(0.8, p.damageMult * (roundMult * 0.92)).toFixed(2)),
        castSpeedMult: Number(Math.min(2.1, Math.max(0.85, p.castSpeedMult * (0.82 + round * 0.05))).toFixed(2)),
        moveSpeedMult: Number(Math.min(1.4, 0.96 + round * 0.03).toFixed(2)),
        ultChargeMult: Number(Math.min(1.9, 0.92 + round * 0.08).toFixed(2)),
        lifesteal: isBoss ? 0.08 : 0,
        extraProjectiles: isBoss && diff >= 2 ? 1 : 0,
        critChance: Math.min(0.3, 0.04 + round * 0.02 + diff * 0.02),
        mobGoldLevel: 0,
        chestHunterLevel: 0,
      },
    };
  }

  // === CÁLCULO COMPLETO DA BUILD (ARMA +12 + GEMAS + ARMADURA + ANEL + AMULETO + ALMA + SKILLS) ===

  public computePlayerLoadout(): CombatLoadout {
    const weapon = this.getEquippedWeapon();
    const items = this.getEquippedItems();
    const sk = this.data.skills;
    const lvlBonus = this.data.heroLevel - 1;

    let bonusHp = lvlBonus * 16 + (sk.root_awaken ?? 0) * 20 + (sk.vitality ?? 0) * 42;
    let bonusShield = (sk.vitality ?? 0) * 12 + (sk.ult_fury ?? 0) * 16;
    let damageMult =
      1.0 +
      lvlBonus * 0.03 +
      (sk.root_awaken ?? 0) * 0.06 +
      (sk.power ?? 0) * 0.08 +
      (sk.crit_mastery ?? 0) * 0.04;
    let castSpeedMult = 1.0 + (sk.attack_speed ?? 0) * 0.06 + (sk.arcane_surge ?? 0) * 0.05;
    let moveSpeedMult = 1.0 + (sk.arcane_surge ?? 0) * 0.05;
    let ultChargeMult = 1.0 + (sk.ult_fury ?? 0) * 0.1;
    let lifesteal = (sk.arcane_surge ?? 0) * 0.04;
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
      archetype: weapon.archetype ?? 'cajado',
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
      mobGoldLevel: sk.gold_harvest ?? 0,
      chestHunterLevel: sk.chest_hunter ?? 0,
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
        const t = (b.soulTier ?? 0) - (a.soulTier ?? 0);
        if (t !== 0) return t;
        return b.upgrade - a.upgrade;
      });
  }
}
