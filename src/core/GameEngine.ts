import {
  ActiveSkillDef,
  AfterimageFX,
  BeamFX,
  BossArchetype,
  ElementId,
  FloatingNumber,
  GroundHazard,
  HeroAscensionId,
  ImpactFX,
  LightningBoltFX,
  LiveMode,
  MagicCircleFX,
  MobEntity,
  MobKind,
  MobWeaponKind,
  OrbitBladeFX,
  PixelParticle,
  ShockwaveRing,
  Side,
  SkyStrikeFX,
  SlashArcFX,
} from './types';
import { CasterBall, getMobWeaponHitbox, SpinningWeaponHitbox } from './CasterBall';
import { getDungeonMapTier } from './DungeonMapData';
import { ELEMENT_LIST, getElement } from './ElementData';
import { evaluateCounter } from './ElementMatrix';
import { ElementSynergyDef, resolveElementSynergy } from './ElementSynergy';
import { SpellProjectile } from './SpellSystem';
import { ProgressStore } from './ProgressStore';
import { ComputedSkillModifiers, computeSkillModifiers, SkillUpgradeAllocation } from './SkillUpgradeTree';
import { getWeaponActiveSkills } from './WeaponSkills';
import { PixelAudio } from '../audio/PixelAudio';

export const ARENA_W = 256;
export const ARENA_H = 316;
export const BOUNDS = {
  left: 14,
  right: ARENA_W - 14,
  top: 16,
  bottom: ARENA_H - 16,
};

let nextHazardId = 1;
let nextMobId = 1;

interface DelayedAction {
  timer: number;
  run: () => void;
}

export interface EngineCallbacks {
  onColiseumFinish?: (winner: Side) => void;
  onGemMineFinish?: (dustEarned: number, gemsDropped: number) => void;
  onLootNotify?: (text: string) => void;
}

export class GameEngine {
  public mode: LiveMode = 'farm';
  public p1!: CasterBall;
  public p2: CasterBall | null = null;
  public mobs: MobEntity[] = [];

  public projectiles: SpellProjectile[] = [];
  public hazards: GroundHazard[] = [];
  public particles: PixelParticle[] = [];
  public impacts: ImpactFX[] = [];
  public shockwaves: ShockwaveRing[] = [];
  public magicCircles: MagicCircleFX[] = [];
  public slashes: SlashArcFX[] = [];
  public skyStrikes: SkyStrikeFX[] = [];
  public afterimages: AfterimageFX[] = [];
  public orbitBlades: OrbitBladeFX[] = [];
  public lightningBolts: LightningBoltFX[] = [];
  public beams: BeamFX[] = [];
  public floatingNumbers: FloatingNumber[] = [];

  private synergyHitCounter = 0;
  private autoCastGap = 0;
  private p2AutoCastGap = 1.6;
  private bladeHitCooldowns = new Map<string, number>();
  private skillCastCounts = new Map<string, number>();

  // 3 Habilidades Ativas com Cooldown (determinadas pela Arma atual) — para P1 e P2 no Coliseu!
  public skillCooldowns: [number, number, number] = [0, 0, 0];
  public p2SkillCooldowns: [number, number, number] = [2.6, 5.2, 8.5];

  public waveInFloor = 1; // 1..3 mobs, 4 = Chefe do Andar
  public waveTransitionTimer = 0;
  public respawnTimer = 0;
  public deathAnimTimer = 0;
  public deathAnimMax = 1.65;
  public deathX = 0;
  public deathY = 0;
  private deathNextWave = 1;

  // Mina de Gemas
  public gemMineTimer = 0;
  public gemMineSpawnTimer = 0;
  public gemMineDustEarned = 0;
  public gemMineGemsDropped = 0;

  // Torneio do Coliseu
  public coliseumOpponentName = '';
  public coliseumIsBoss = false;
  public coliseumWinner: Side | null = null;
  public coliseumElapsed = 0;

  public speedMultiplier = 1.0;
  public hitStopTimer = 0;
  public screenShake = 0;
  public koSlowMoTimer = 0;

  public bannerText = '';
  public bannerColor = '#dfbe82';
  public bannerTimer = 0;

  private delayedActions: DelayedAction[] = [];

  constructor(
    public readonly store: ProgressStore,
    public readonly audio: PixelAudio,
    private readonly callbacks: EngineCallbacks = {}
  ) {
    this.startInfiniteFarm();
  }

  public getSkillsForCaster(ball: CasterBall): [ActiveSkillDef, ActiveSkillDef, ActiveSkillDef] {
    const l = ball.loadout;
    return getWeaponActiveSkills(
      l.elementId,
      l.archetype,
      l.grimoireElement,
      l.heroClass ?? 'conjurador',
      l.offhandKind,
      l.skillCooldownMult ?? 1.0,
      l.skillUpgrades as Record<string, SkillUpgradeAllocation> | undefined,
      l.ascension
    );
  }

  public getActiveSkills(): [ActiveSkillDef, ActiveSkillDef, ActiveSkillDef] {
    if (this.p1) return this.getSkillsForCaster(this.p1);
    const l = this.store.computePlayerLoadout();
    return getWeaponActiveSkills(
      l.elementId,
      l.archetype,
      l.grimoireElement,
      l.heroClass ?? this.store.data.heroClass,
      l.offhandKind,
      l.skillCooldownMult ?? 1.0,
      l.skillUpgrades as Record<string, SkillUpgradeAllocation> | undefined,
      l.ascension
    );
  }

  public syncLiveBuild(): void {
    if (!this.p1) return;
    const loadout = this.store.computePlayerLoadout();
    const changedKit =
      this.p1.elementId !== loadout.elementId ||
      this.p1.loadout.archetype !== loadout.archetype ||
      this.p1.loadout.grimoireElement !== loadout.grimoireElement ||
      this.p1.loadout.offhandKind !== loadout.offhandKind ||
      this.p1.loadout.heroClass !== loadout.heroClass ||
      this.p1.loadout.ascension !== loadout.ascension;

    this.p1.applyLiveLoadout(loadout);
    if (changedKit) {
      this.skillCooldowns = [0, 0, 0];
    this.p2SkillCooldowns = [2.4, 4.8, 7.6];
    this.p2AutoCastGap = 1.5;
    }

    const pal = this.p1.element.palette;
    const c1 = loadout.synergyColor ?? pal.light;
    const c2 = loadout.synergySecondaryColor ?? '#ffffff';
    this.spawnMagicCircle(this.p1.x, this.p1.y, 38, c1, c2, 0.55);
    this.spawnShockwave(this.p1.x, this.p1.y, 38, c1, c2);
    this.spawnBurst(this.p1.x, this.p1.y, c1, c2, 16);
    if (changedKit) {
      this.spawnFloat(
        this.p1.x,
        this.p1.y - 20,
        loadout.synergyName ? loadout.synergyName.split(' ')[0].toUpperCase() + '!' : this.p1.element.shortName + '!',
        c1,
        true
      );
    }
  }

  // === DISPARO DAS 3 HABILIDADES ATIVAS DA ARMA (SIMÉTRICO PARA P1 E P2 NO COLISEU!) ===

  public triggerActiveSkill(slot: 0 | 1 | 2): boolean {
    if (!this.p1 || !this.p1.alive || this.respawnTimer > 0) return false;
    if (!this.store.isSkillSlotUnlocked(slot)) return false;
    return this.triggerActiveSkillFor(this.p1, slot);
  }

  private triggerActiveSkillFor(caster: CasterBall, slot: 0 | 1 | 2): boolean {
    if (!caster || !caster.alive) return false;
    if (this.mode === 'coliseum' && this.coliseumWinner) return false;

    const cds = caster.side === 'p1' ? this.skillCooldowns : this.p2SkillCooldowns;
    if (cds[slot] > 0) return false;

    const skills = this.getSkillsForCaster(caster);
    const def = skills[slot];

    // Precisa de ao menos um inimigo ativo na arena para skills ofensivas
    const hasEnemy = caster.side === 'p1' ? this.hasActiveEnemy() : !!(this.p1 && this.p1.alive);
    if (!hasEnemy && def.kind !== 'utility') return false;

    cds[slot] = def.cooldown;
    if (caster.side === 'p1') this.audio.unlock();

    const rawAlloc = caster.loadout.skillUpgrades?.[def.id] as SkillUpgradeAllocation | undefined;
    const mod = computeSkillModifiers(rawAlloc);

    this.runSkillCast(caster, slot, def, mod, false);

    // Keystone [Eco de Conjuração]: a cada 2º uso dispara um Eco Fantasma 0.34s depois (60% poder)!
    if (mod.hasEchoCast) {
      const ck = `${caster.side}_${def.id}`;
      const nextCount = (this.skillCastCounts.get(ck) ?? 0) + 1;
      this.skillCastCounts.set(ck, nextCount);
      if (nextCount % 2 === 0) {
        const echoMod: ComputedSkillModifiers = {
          ...mod,
          powerMult: Number((mod.powerMult * 0.6).toFixed(2)),
          hasEchoCast: false,
        };
        this.delayedActions.push({
          timer: 0.34,
          run: () => {
            if (!caster.alive) return;
            if (this.mode === 'coliseum' && this.coliseumWinner) return;
            this.runSkillCast(caster, slot, def, echoMod, true);
          },
        });
      }
    }

    return true;
  }

  private runSkillCast(
    caster: CasterBall,
    slot: 0 | 1 | 2,
    def: ActiveSkillDef,
    mod: ComputedSkillModifiers,
    isEcho: boolean
  ): void {
    caster.castFlash = isEcho ? 0.16 : 0.24;
    const pal = caster.element.palette;
    const angle = caster.aimAngle;
    const projPoint = this.projectPointInDirection(caster.x, caster.y, angle, Math.round(78 * (0.9 + mod.sizeMult * 0.1)));
    const tx = projPoint.x;
    const ty = projPoint.y;
    const sx = caster.x + Math.cos(angle) * (caster.radius + 6);
    const sy = caster.y + Math.sin(angle) * (caster.radius + 6);

    if (slot === 2 && !isEcho) {
      this.spawnMagicCircle(caster.x, caster.y, Math.round(34 * mod.sizeMult), def.color, def.secondaryColor ?? pal.highlight, 0.52);
    }
    this.spawnShockwave(caster.x, caster.y, Math.round((slot === 2 ? 28 : 19) * mod.sizeMult), def.color, def.secondaryColor ?? '#ffffff');
    if (mod.hasOvercharge) {
      this.spawnImpact(caster.x, caster.y, 'crit', def.color, '#ffffff', 0.22);
    }

    const asc = caster.loadout.ascension;
    const cls = caster.loadout.heroClass ?? 'conjurador';
    if (asc) {
      this.executeAscensionSkill(asc, slot, caster, def.color, def.secondaryColor ?? pal.highlight, angle, sx, sy, tx, ty, mod);
    } else if (cls !== 'conjurador') {
      this.executeClassActiveSkill(cls, slot, caster, def.color, def.secondaryColor ?? pal.highlight, angle, sx, sy, tx, ty, mod);
    } else {
      const syn = resolveElementSynergy(caster.elementId, caster.loadout.grimoireElement);
      const hasFusion = Boolean(syn && !syn.isPureResonance);
      if (slot === 0) {
        if (hasFusion && syn) {
          this.executeSynergySlot1(caster, syn, angle, sx, sy, tx, ty, mod);
        } else {
          this.executeSkill1Offensive(caster, angle, sx, sy, tx, ty, mod);
        }
      } else if (slot === 1) {
        if (hasFusion && syn) {
          this.executeSynergySlot2(caster, syn, mod);
        } else {
          this.executeSkill2Utility(caster, def.color, mod);
        }
      } else {
        if (hasFusion && syn) {
          this.executeSynergySkill(caster, syn, angle, sx, sy, tx, ty, mod);
        } else {
          this.executeSkill3Signature(caster, angle, sx, sy, tx, ty, mod);
        }
      }
    }
  }

  /** Alvo mais próximo — usado EXCLUSIVAMENTE por habilidades de teleporte/investida! */
  private findNearestTargetFor(caster: CasterBall): { x: number; y: number } | null {
    if (this.mode === 'coliseum') {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      return opp && opp.alive ? { x: opp.x, y: opp.y } : null;
    }
    if (caster.side === 'p2') {
      return this.p1 && this.p1.alive ? { x: this.p1.x, y: this.p1.y } : null;
    }
    let best: MobEntity | null = null;
    let bestD = Infinity;
    for (const m of this.mobs) {
      if (m.hp <= 0) continue;
      const d = Math.hypot(m.x - caster.x, m.y - caster.y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  private hasActiveEnemy(): boolean {
    if (this.mode === 'coliseum') return !!(this.p2 && this.p2.alive);
    return this.mobs.some((m) => m.hp > 0);
  }

  private projectPointInDirection(x: number, y: number, angle: number, dist: number): { x: number; y: number } {
    return {
      x: Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, x + Math.cos(angle) * dist)),
      y: Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 16, y + Math.sin(angle) * dist)),
    };
  }

  /**
   * Executa as 24 Skills exclusivas das 8 Ascensões (Reborn) — todas com efeitos verificados e direção firme à frente!
   */
  private executeAscensionSkill(
    asc: HeroAscensionId,
    slot: 0 | 1 | 2,
    caster: CasterBall,
    c1: string,
    c2: string,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    mod: ComputedSkillModifiers
  ): void {
    const el = caster.elementId;
    const el2 = caster.loadout.grimoireElement ?? el;
    const elSyn = resolveElementSynergy(el, caster.loadout.grimoireElement);
    const fx = elSyn?.fxStyle ?? 'eclipse_crescent';
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult * 1.18;
    const sz = mod.sizeMult * 1.08;
    const kbMult = mod.utilityMult;
    const baseDmg = Math.max(10, Math.round(caster.scaledPrimaryDamage * skMult));
    const overCrit = mod.hasOvercharge;

    // 1. NECROMANTE (Lança Cadavérica AoE + Pacto de Ossos + Exército do Abismo)
    if (asc === 'necromante') {
      if (slot === 0) {
        this.audio.playCast('sombra');
        for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: 'sombra', secondaryElement: el2, style: 'void_orb',
              synergyFx: 'toxic_vortex', synergyColor: c1, synergyColor2: c2,
              x: sx, y: sy, vx: Math.cos(a) * 215, vy: Math.sin(a) * 215,
              radius: Math.round(9 * sz), visualScale: sz * 1.12, bouncesLeft: 1 + mod.extraBounces,
              damage: Math.round(baseDmg * 1.25), life: 2.3,
              aoeBlastRadius: Math.round(44 * sz), forceCrit: overCrit,
            })
          );
        }
        const h = caster.heal(Math.max(4, Math.round(baseDmg * 0.2)));
        if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#7cf0a8');
      } else if (slot === 1) {
        this.audio.playHeal();
        const sh = caster.addShield(Math.round((28 + caster.maxHp * 0.14) * skMult));
        if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} OSSO`, c1);
        if (overCrit) {
          caster.clearStatus('freeze');
          caster.clearStatus('burn');
          caster.clearStatus('poison');
        }
        const cnt = 3 + mod.extraCount;
        const life = Number((4.8 * kbMult).toFixed(2));
        for (let i = 0; i < cnt; i++) {
          this.orbitBlades.push({
            owner: side, angle: (Math.PI * 2 * i) / cnt, radius: Math.round(32 * sz), speed: 7.4,
            damage: Math.round(baseDmg * 0.5), element: 'sombra', color: c1, secondaryColor: c2,
            life, maxLife: life, hitCooldown: 0, style: 'rune',
          });
        }
      } else {
        this.audio.playUltimate();
        this.spawnHazard('gravity', side, 'sombra', tx, ty, Math.round(36 * sz), 3.2 * kbMult);
        this.spawnMagicCircle(tx, ty, Math.round(46 * sz), c1, c2, 0.75);
        this.applyAreaDamageAround(caster, tx, ty, Math.round(62 * sz), Math.round(baseDmg * 1.25), 'sombra', Math.round(90 * kbMult), { forceCrit: overCrit, applyStatus: 'poison' });
        const specters = 4 + mod.extraCount;
        const specLife = Number((4.5 * kbMult).toFixed(2));
        for (let i = 0; i < specters; i++) {
          const a = angle + (Math.PI * 2 * i) / specters;
          this.orbitBlades.push({
            owner: side, angle: a, radius: Math.round(34 * sz), speed: 8.0,
            damage: Math.round(baseDmg * 0.45), element: 'sombra', color: c1, secondaryColor: c2,
            life: specLife, maxLife: specLife, hitCooldown: 0, style: 'rune',
          });
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: 'sombra', secondaryElement: el2, style: 'singularity',
              synergyFx: 'eclipse_crescent', synergyColor: c1, synergyColor2: c2,
              x: sx, y: sy, vx: Math.cos(a) * 195, vy: Math.sin(a) * 195,
              radius: Math.round(9 * sz), visualScale: sz * 1.15, bouncesLeft: 1 + mod.extraBounces,
              damage: Math.round(baseDmg * 0.55), life: 2.3, forceCrit: overCrit,
            })
          );
        }
        const h = caster.heal(Math.round(caster.maxHp * 0.14));
        if (h > 0) this.spawnFloat(caster.x, caster.y - 14, `+${h} HP`, '#7cf0a8');
      }
      return;
    }

    // 2. FEITICEIRO (Tornado de Fogo + Estigma & Cura + Julgamento Elemental!)
    if (asc === 'feiticeiro') {
      if (slot === 0) {
        this.audio.playCast('fogo');
        for (const a of this.getSpreadAngles(angle, 1 + mod.extraCount)) {
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: 'fogo', secondaryElement: el2, style: 'plasma_orb',
              synergyFx: 'magma_core', synergyColor: c1, synergyColor2: c2,
              x: sx, y: sy, vx: Math.cos(a) * 225, vy: Math.sin(a) * 225,
              radius: Math.round(9 * sz), visualScale: sz * 1.14, bouncesLeft: 1 + mod.extraBounces,
              damage: Math.round(baseDmg * 0.92), life: 2.2,
              aoeBlastRadius: Math.round(38 * sz), forceCrit: overCrit,
            })
          );
        }
      } else if (slot === 1) {
        this.audio.playHeal();
        const h = caster.heal(Math.round(caster.maxHp * 0.18 * skMult));
        const sh = caster.addShield(Math.round((24 + caster.maxHp * 0.1) * skMult));
        if (h > 0) this.spawnFloat(caster.x, caster.y - 14, `+${h} CURA`, '#7cf0a8');
        if (sh > 0) this.spawnFloat(caster.x, caster.y - 24, `+${sh} ESC`, c2);
        caster.clearStatus('freeze');
        caster.clearStatus('burn');
        caster.clearStatus('poison');
        caster.addStatus('haste', 3.6 * kbMult);
        caster.addUltCharge(24 + mod.extraCount * 8);
      } else {
        this.audio.playUltimate();
        const drops = 3 + mod.extraCount;
        const lockedAng = angle;
        for (let i = 0; i < drops; i++) {
          this.delayedActions.push({
            timer: i * 0.16,
            run: () => {
              if (!caster.alive) return;
              const off = (i - (drops - 1) * 0.5) * 0.22;
              const targetAng = lockedAng + off;
              const pt = this.projectPointInDirection(caster.x, caster.y, targetAng, 78);
              this.spawnSkyStrike(pt.x, pt.y, c1, c2, 'meteor', Math.round(30 * sz));
              this.applyAreaDamageAround(caster, pt.x, pt.y, Math.round(52 * sz), Math.round(baseDmg * 0.92), 'fogo', Math.round(100 * kbMult), { forceCrit: overCrit, applyStatus: 'burn' });
              this.fireDirectionalLightning(caster, targetAng, Math.round(baseDmg * 0.65), true, c2, '#ffffff', overCrit);
            },
          });
        }
      }
      return;
    }

    // 3. TROJAN (Scent Sword à frente + Ciclone Trojan 360° + Fúria de Hércules!)
    if (asc === 'trojan') {
      if (slot === 0) {
        const doScent = (ang: number, mult = 1) => {
          this.audio.playHit(true);
          this.spawnSlashArc(caster.x, caster.y, Math.round(58 * sz), ang - 1.25, ang + 1.25, c1, c2, Math.round(8 * sz), 0.24);
          this.applyConeSlashDamage(caster, ang, Math.round(68 * sz), 1.32, Math.round(baseDmg * 1.35 * mult), el, Math.round(115 * kbMult), { forceCrit: overCrit });
          const ox = caster.x + Math.cos(ang) * (caster.radius + 6);
          const oy = caster.y + Math.sin(ang) * (caster.radius + 6);
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: el, secondaryElement: el2, style: 'wind_blade',
              synergyFx: 'eclipse_crescent', synergyColor: c1, synergyColor2: c2,
              x: ox, y: oy, vx: Math.cos(ang) * 270, vy: Math.sin(ang) * 270,
              radius: Math.round(9 * sz), visualScale: sz * 1.18, bouncesLeft: 1 + mod.extraBounces,
              damage: Math.round(baseDmg * 0.85 * mult), life: 1.4, pierce: true, forceCrit: overCrit,
            })
          );
        };
        const angles = this.getSpreadAngles(angle, mod.extraCount);
        angles.forEach((a, idx) => {
          if (idx === 0) doScent(a, 1);
          else {
            this.delayedActions.push({
              timer: idx * 0.11,
              run: () => { if (caster.alive) doScent(a, 0.88); },
            });
          }
        });
      } else if (slot === 1) {
        // Ciclone Trojan dedicado: investida teleguiada + Haste + corte 360° duplo!
        this.audio.playHit(true);
        if (overCrit) {
          caster.clearStatus('freeze');
          caster.clearStatus('burn');
          caster.clearStatus('poison');
        }
        const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.78, c1);
        caster.addStatus('haste', 3.8 * kbMult);
        this.spawnSlashArc(caster.x, caster.y, Math.round(48 * sz), 0, Math.PI * 2, c1, c2, Math.round(7 * sz), 0.26);
        this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(58 * sz), Math.round(baseDmg * 1.12), el, Math.round(105 * kbMult), { forceCrit: overCrit });
        const extraSpins = 1 + mod.extraCount;
        for (let i = 1; i <= extraSpins; i++) {
          this.delayedActions.push({
            timer: i * 0.15,
            run: () => {
              if (!caster.alive) return;
              this.spawnSlashArc(caster.x, caster.y, Math.round(52 * sz), 0, Math.PI * 2, c2, '#ffffff', Math.round(6 * sz), 0.24);
              this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(58 * sz), Math.round(baseDmg * 0.82), el2, Math.round(95 * kbMult), { forceCrit: overCrit });
            },
          });
        }
      } else {
        this.audio.playUltimate();
        const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.78, c1);
        this.spawnSkyStrike(caster.x, caster.y, c1, c2, 'pillar', Math.round(42 * sz));
        this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(72 * sz), Math.round(baseDmg * 1.45), el, Math.round(145 * kbMult), { forceCrit: overCrit });
        const cnt = 5 + mod.extraCount;
        const life = Number((4.8 * kbMult).toFixed(2));
        for (let i = 0; i < cnt; i++) {
          this.orbitBlades.push({
            owner: side, angle: (Math.PI * 2 * i) / cnt, radius: Math.round(35 * sz), speed: 9.6,
            damage: Math.round(baseDmg * 0.56), element: i % 2 === 0 ? el : el2,
            color: c1, secondaryColor: c2, life, maxLife: life, hitCooldown: 0, style: 'sword',
          });
        }
      }
      return;
    }

    // 4. PALADINO (Corte Sagrado + Escudo da Fé 22% HP + Julgamento Divino!)
    if (asc === 'paladino') {
      if (slot === 0) {
        const sh = caster.addShield(Math.round((18 + caster.maxHp * 0.08) * skMult));
        if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, c1);
        const angles = this.getSpreadAngles(angle, mod.extraCount);
        angles.forEach((a, idx) => {
          const swing = () => {
            if (!caster.alive) return;
            this.audio.playHit(true);
            this.spawnSlashArc(caster.x, caster.y, Math.round(62 * sz), a - 1.35, a + 1.35, c1, c2, Math.round(9 * sz), 0.26);
            this.applyConeSlashDamage(caster, a, Math.round(72 * sz), 1.42, Math.round(baseDmg * 1.35 * (idx === 0 ? 1 : 0.85)), 'luz', Math.round(165 * kbMult), { forceCrit: overCrit });
          };
          if (idx === 0) swing();
          else this.delayedActions.push({ timer: idx * 0.13, run: swing });
        });
      } else if (slot === 1) {
        this.audio.playHeal();
        caster.clearStatus('freeze');
        caster.clearStatus('burn');
        caster.clearStatus('poison');
        const sh = caster.addShield(Math.round((34 + caster.maxHp * 0.22) * skMult));
        if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} FÉ`, c2);
        const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.65, c1);
        this.spawnShockwave(caster.x, caster.y, Math.round(62 * sz), c1, c2);
        this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(66 * sz), Math.round(baseDmg * 1.15), 'luz', Math.round(165 * kbMult), { forceCrit: overCrit });
        if (mod.extraCount > 0) {
          this.delayedActions.push({
            timer: 0.16,
            run: () => {
              if (!caster.alive) return;
              this.spawnShockwave(caster.x, caster.y, Math.round(56 * sz), c2, '#ffffff');
              this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(58 * sz), Math.round(baseDmg * 0.8), 'luz', Math.round(120 * kbMult), { forceCrit: overCrit });
            },
          });
        }
      } else {
        this.audio.playUltimate();
        caster.addStatus('haste', 4.6 * kbMult);
        const sh = caster.addShield(Math.round((28 + caster.maxHp * 0.12) * skMult));
        if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, c1);
        const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        this.spawnSkyStrike(tgt.x, tgt.y, c1, '#ffffff', 'pillar', Math.round(44 * sz));
        this.applyAreaDamageAround(caster, tgt.x, tgt.y, Math.round(68 * sz), Math.round(baseDmg * 1.35), 'luz', Math.round(130 * kbMult), { forceCrit: overCrit });
        const cnt = 4 + mod.extraCount;
        const life = Number((5.0 * kbMult).toFixed(2));
        for (let i = 0; i < cnt; i++) {
          this.orbitBlades.push({
            owner: side, angle: (Math.PI * 2 * i) / cnt, radius: Math.round(33 * sz), speed: 6.8,
            damage: Math.round(baseDmg * 0.52), element: 'luz', color: c1, secondaryColor: c2,
            life, maxLife: life, hitCooldown: 0, style: 'rune',
          });
        }
      }
      return;
    }

    // 5. ARQUEIRO CELESTE (Scatter Shot 5x + Voo Celeste + Rapid Fire 14x!)
    if (asc === 'arqueiro_celeste') {
      if (slot === 0) {
        this.audio.playCast('vento');
        const fan = 5 + mod.extraCount;
        for (let i = 0; i < fan; i++) {
          const off = (i - (fan - 1) * 0.5) * 0.15;
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: el, secondaryElement: el2, style: 'crystal_shard',
              synergyFx: fx, synergyColor: c1, synergyColor2: c2,
              x: sx, y: sy, vx: Math.cos(angle + off) * 305, vy: Math.sin(angle + off) * 305,
              radius: Math.round(6 * sz), visualScale: sz * 1.08, bouncesLeft: 1 + mod.extraBounces,
              damage: Math.round(baseDmg * 0.62), life: 2.1, pierce: true, forceCrit: overCrit,
            })
          );
        }
      } else if (slot === 1) {
        this.audio.playCast('vento');
        if (overCrit) {
          caster.clearStatus('freeze');
          caster.clearStatus('burn');
          caster.clearStatus('poison');
        }
        const perp = angle + (Math.random() < 0.5 ? Math.PI * 0.65 : -Math.PI * 0.65);
        this.dashWithAfterimages(caster, caster.x + Math.cos(perp) * 52 * sz, caster.y + Math.sin(perp) * 52 * sz, 1.0, c1);
        caster.addStatus('haste', 3.6 * kbMult);
        const fan = 3 + mod.extraCount;
        for (let i = 0; i < fan; i++) {
          const off = (i - (fan - 1) * 0.5) * 0.16;
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: el, secondaryElement: el2, style: 'crystal_shard',
              synergyFx: fx, synergyColor: c1, synergyColor2: c2,
              x: caster.x, y: caster.y, vx: Math.cos(angle + off) * 290, vy: Math.sin(angle + off) * 290,
              radius: Math.round(6 * sz), visualScale: sz * 1.06, bouncesLeft: mod.extraBounces,
              damage: Math.round(baseDmg * 0.66), life: 2.0, pierce: true, forceCrit: overCrit,
            })
          );
        }
      } else {
        this.audio.playUltimate();
        const center = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        this.spawnMagicCircle(center.x, center.y, Math.round(52 * sz), c1, c2, 1.1);
        const arrowCount = 14 + mod.extraCount * 3;
        for (let i = 0; i < arrowCount; i++) {
          this.delayedActions.push({
            timer: i * 0.065,
            run: () => {
              if (!caster.alive) return;
              const spread = 70 * sz;
              const rx = Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, center.x + (Math.random() - 0.5) * spread));
              const ry = Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 16, center.y + (Math.random() - 0.5) * spread));
              this.spawnSkyStrike(rx, ry, c1, c2, 'arrow', Math.round(24 * sz));
              this.spawnImpact(rx, ry, 'hit', c1, c2, 0.18);
              if (i % 2 === 0) this.audio.playHit(false);
              this.applyAreaDamageAround(caster, rx, ry, Math.round(34 * sz), Math.round(baseDmg * 0.42), i % 2 === 0 ? el : el2, Math.round(30 * kbMult), { forceCrit: overCrit });
            },
          });
        }
      }
      return;
    }

    // 6. CORSÁRIO (Canhão Explosivo + Dash Sniper Duplo + Bombardeio Orbital 4x!)
    if (asc === 'corsario') {
      if (slot === 0) {
        this.audio.playCast('fogo');
        this.screenShake = Math.max(this.screenShake, 0.12);
        for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
          this.fireBeam(caster, a, Math.round(baseDmg * 1.45), c1, c2, Math.round(8 * sz), { forceCrit: overCrit, bonusCritChance: 0.25 });
          this.projectiles.push(
            new SpellProjectile({
              owner: side, element: el, secondaryElement: el2, style: 'plasma_orb',
              synergyFx: 'plasma_spear', synergyColor: c1, synergyColor2: c2,
              x: sx, y: sy, vx: Math.cos(a) * 285, vy: Math.sin(a) * 285,
              radius: Math.round(8 * sz), visualScale: sz * 1.12, bouncesLeft: mod.extraBounces,
              damage: Math.round(baseDmg * 0.72), life: 1.9,
              aoeBlastRadius: Math.round(44 * sz), forceCrit: overCrit, bonusCritChance: 0.25,
            })
          );
        }
      } else if (slot === 1) {
        this.audio.playCast('vento');
        if (overCrit) {
          caster.clearStatus('freeze');
          caster.clearStatus('burn');
          caster.clearStatus('poison');
        }
        const perp = angle + (Math.random() < 0.5 ? Math.PI * 0.65 : -Math.PI * 0.65);
        this.dashWithAfterimages(caster, caster.x + Math.cos(perp) * 48 * sz, caster.y + Math.sin(perp) * 48 * sz, 1.0, c1);
        caster.addStatus('haste', 3.4 * kbMult);
        const beams = 2 + mod.extraCount;
        for (let i = 0; i < beams; i++) {
          const off = (i - (beams - 1) * 0.5) * 0.12;
          this.fireBeam(caster, angle + off, Math.round(baseDmg * 1.05), i % 2 === 0 ? c1 : c2, '#ffffff', Math.round(5 * sz), { forceCrit: overCrit, bonusCritChance: 0.2 });
        }
      } else {
        this.audio.playUltimate();
        const center = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        this.spawnMagicCircle(center.x, center.y, Math.round(50 * sz), c1, c2, 0.9);
        this.spawnSkyStrike(center.x, center.y, c1, c2, 'pillar', Math.round(46 * sz));
        this.applyAreaDamageAround(caster, center.x, center.y, Math.round(62 * sz), Math.round(baseDmg * 1.35), el, Math.round(110 * kbMult), { forceCrit: overCrit, bonusCritChance: 0.25 });
        const bCount = 4 + mod.extraCount;
        for (let i = 0; i < bCount; i++) {
          const o = (i - (bCount - 1) * 0.5) * 0.15;
          this.fireBeam(caster, angle + o, Math.round(baseDmg * 0.85), i % 2 === 0 ? c1 : c2, '#ffffff', Math.round(6 * sz), { forceCrit: overCrit, bonusCritChance: 0.25 });
        }
      }
      return;
    }

    // 7. NINJA (Twofold Blades + Névoa Ninja 4 Shurikens + Toxic Fog & 4 Clones!)
    if (asc === 'ninja') {
      if (slot === 0) {
        const doTwofold = (mult = 1) => {
          this.audio.playHit(true);
          const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
          const tpAng = Math.atan2(tgt.y - caster.y, tgt.x - caster.x);
          this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.86, c1);
          this.spawnSlashArc(tgt.x, tgt.y, Math.round(42 * sz), tpAng - 1.1, tpAng + 1.1, c1, '#ffffff', Math.round(7 * sz), 0.22);
          this.spawnSlashArc(tgt.x, tgt.y, Math.round(34 * sz), tpAng - 0.85, tpAng + 0.85, c2, '#ffffff', Math.round(6 * sz), 0.25);
          this.applyAreaDamageAround(caster, tgt.x, tgt.y, Math.round(48 * sz), Math.round(baseDmg * 1.45 * mult), el, Math.round(70 * kbMult), { forceCrit: overCrit, bonusCritChance: 0.3 });
        };
        doTwofold(1);
        for (let ex = 1; ex <= mod.extraCount; ex++) {
          this.delayedActions.push({ timer: ex * 0.14, run: () => { if (caster.alive) doTwofold(0.85); } });
        }
      } else if (slot === 1) {
        this.audio.playHeal();
        const h = caster.heal(Math.round(caster.maxHp * 0.14 * skMult));
        if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#7cf0a8');
        caster.clearStatus('freeze');
        caster.clearStatus('burn');
        if (overCrit) caster.clearStatus('poison');
        caster.addStatus('haste', 3.4 * kbMult);
        const cnt = 4 + mod.extraCount;
        const life = Number((4.6 * kbMult).toFixed(2));
        for (let i = 0; i < cnt; i++) {
          this.orbitBlades.push({
            owner: side, angle: (Math.PI * 2 * i) / cnt, radius: Math.round(31 * sz), speed: 11.2,
            damage: Math.round(baseDmg * 0.48), element: i % 2 === 0 ? el : 'veneno',
            color: c1, secondaryColor: c2, life, maxLife: life, hitCooldown: 0, style: 'dagger',
          });
        }
      } else {
        this.audio.playUltimate();
        const steps = 4 + mod.extraCount;
        for (let step = 0; step < steps; step++) {
          this.delayedActions.push({
            timer: step * 0.15,
            run: () => {
              if (!caster.alive) return;
              const tgt = this.findNearestTargetFor(caster) ?? this.projectPointInDirection(caster.x, caster.y, angle, 64);
              const dashAng = Math.atan2(tgt.y - caster.y, tgt.x - caster.x);
              this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.88, step % 2 === 0 ? c1 : c2);
              this.spawnSlashArc(tgt.x, tgt.y, Math.round(44 * sz), dashAng - 1.1, dashAng + 1.1, c1, c2, Math.round(7 * sz), 0.24);
              this.spawnHazard('acid', side, 'veneno', tgt.x, tgt.y, Math.round(28 * sz), 2.8 * kbMult);
              this.audio.playHit(true);
              this.applyAreaDamageAround(caster, tgt.x, tgt.y, Math.round(48 * sz), Math.round(baseDmg * (step === steps - 1 ? 1.15 : 0.72)), step % 2 === 0 ? el : 'veneno', Math.round(65 * kbMult), { forceCrit: overCrit || step === steps - 1, applyStatus: 'poison' });
              if (step === steps - 1) {
                this.spawnSkyStrike(tgt.x, tgt.y, c1, c2, 'pillar', Math.round(34 * sz));
              }
            },
          });
        }
      }
      return;
    }

    // 8. RENEGADO (Golpe Traiçoeiro Crítico + Manto Sombrio 16% Cura + Sentença Final!)
    if (slot === 0) {
      const doBackstab = (mult = 1) => {
        this.audio.playHit(true);
        const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        const tpAng = Math.atan2(tgt.y - caster.y, tgt.x - caster.x);
        this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.9, c1);
        this.spawnSlashArc(tgt.x, tgt.y, Math.round(40 * sz), tpAng - 1.0, tpAng + 1.0, c1, c2, Math.round(8 * sz), 0.24);
        this.spawnHazard('acid', side, 'veneno', tgt.x, tgt.y, Math.round(28 * sz), 2.8 * kbMult);
        this.applyAreaDamageAround(caster, tgt.x, tgt.y, Math.round(48 * sz), Math.round(baseDmg * 1.48 * mult), 'veneno', Math.round(75 * kbMult), { forceCrit: true, applyStatus: 'poison' });
        const h = caster.heal(Math.max(4, Math.round(baseDmg * 0.22)));
        if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#7cf0a8');
      };
      doBackstab(1);
      for (let ex = 1; ex <= mod.extraCount; ex++) {
        this.delayedActions.push({ timer: ex * 0.15, run: () => { if (caster.alive) doBackstab(0.85); } });
      }
    } else if (slot === 1) {
      this.audio.playHeal();
      caster.clearStatus('freeze');
      caster.clearStatus('burn');
      caster.clearStatus('poison');
      const h = caster.heal(Math.round(caster.maxHp * 0.16 * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#7cf0a8');
      caster.addStatus('haste', 3.2 * kbMult);
      const cnt = 3 + mod.extraCount;
      const life = Number((4.6 * kbMult).toFixed(2));
      for (let i = 0; i < cnt; i++) {
        this.orbitBlades.push({
          owner: side, angle: (Math.PI * 2 * i) / cnt, radius: Math.round(30 * sz), speed: 10.6,
          damage: Math.round(baseDmg * 0.52), element: 'veneno',
          color: c1, secondaryColor: c2, life, maxLife: life, hitCooldown: 0, style: 'dagger',
        });
      }
    } else {
      this.audio.playUltimate();
      const steps = 4 + mod.extraCount;
      for (let step = 0; step < steps; step++) {
        this.delayedActions.push({
          timer: step * 0.16,
          run: () => {
            if (!caster.alive) return;
            const tgt = this.findNearestTargetFor(caster) ?? this.projectPointInDirection(caster.x, caster.y, angle, 64);
            const dashAng = Math.atan2(tgt.y - caster.y, tgt.x - caster.x);
            this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.88, step % 2 === 0 ? c1 : c2);
            this.spawnSlashArc(tgt.x, tgt.y, Math.round(44 * sz), dashAng - 1.15, dashAng + 1.15, c1, c2, Math.round(8 * sz), 0.24);
            this.spawnHazard('acid', side, 'veneno', tgt.x, tgt.y, Math.round(28 * sz), 2.8 * kbMult);
            this.audio.playHit(true);
            this.applyAreaDamageAround(caster, tgt.x, tgt.y, Math.round(50 * sz), Math.round(baseDmg * (step === steps - 1 ? 1.25 : 0.78)), 'veneno', Math.round(70 * kbMult), { forceCrit: true, applyStatus: 'poison' });
            if (step === steps - 1) {
              this.spawnSkyStrike(tgt.x, tgt.y, c1, c2, 'pillar', Math.round(38 * sz));
              const h = caster.heal(Math.round(caster.maxHp * 0.12));
              if (h > 0) this.spawnFloat(caster.x, caster.y - 14, `+${h} HP`, '#7cf0a8');
            }
          },
        });
      }
    }
  }

  private executeClassActiveSkill(
    cls: 'guerreiro' | 'atirador' | 'assassino',
    slot: 0 | 1 | 2,
    caster: CasterBall,
    c1: string,
    c2: string,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    mod: ComputedSkillModifiers
  ): void {
    const el = caster.elementId;
    const el2 = caster.loadout.grimoireElement ?? el;
    const elSyn = resolveElementSynergy(el, caster.loadout.grimoireElement);
    const synC1 = elSyn?.color ?? c1;
    const synC2 = elSyn?.secondaryColor ?? c2;
    const synFx = elSyn?.fxStyle ?? 'plasma_spear';
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const kbMult = mod.utilityMult;
    const baseDmg = Math.max(8, Math.round(caster.scaledPrimaryDamage * skMult));
    const offKind = caster.loadout.offhandKind;

    if (cls === 'guerreiro') {
      const dual = offKind === 'espada_sec';
      const overCrit = mod.hasOvercharge;
      if (slot === 0) {
        // Direção travada à frente no cast: NUNCA casta nas costas ao usar Multicast ou Corte Duplo!
        const doSlash = (ang: number, scaleDmg = 1) => {
          this.audio.playHit(true);
          this.screenShake = Math.max(this.screenShake, 0.1);
          const ox = caster.x + Math.cos(ang) * (caster.radius + 6);
          const oy = caster.y + Math.sin(ang) * (caster.radius + 6);
          if (dual) {
            // Dois arcos cruzados À FRENTE (sempre startAngle < endAngle!) com 2 impactos rápidos
            this.spawnSlashArc(caster.x, caster.y, Math.round(54 * sz), ang - 1.22, ang + 1.22, synC1, synC2, Math.round(7 * sz), 0.24);
            this.applyConeSlashDamage(caster, ang, Math.round(66 * sz), 1.32, Math.round(baseDmg * 0.74 * scaleDmg), el, Math.round(75 * kbMult), { forceCrit: overCrit });
            this.delayedActions.push({
              timer: 0.08,
              run: () => {
                if (!caster.alive) return;
                this.spawnSlashArc(caster.x, caster.y, Math.round(46 * sz), ang - 1.05, ang + 1.05, synC2, '#ffffff', Math.round(6 * sz), 0.24);
                this.applyConeSlashDamage(caster, ang, Math.round(64 * sz), 1.32, Math.round(baseDmg * 0.74 * scaleDmg), el2, Math.round(75 * kbMult), { forceCrit: overCrit });
              },
            });
          } else {
            this.spawnSlashArc(caster.x, caster.y, Math.round(56 * sz), ang - 1.35, ang + 1.35, synC1, synC2, Math.round(8 * sz), 0.26);
            this.applyConeSlashDamage(caster, ang, Math.round(68 * sz), 1.45, Math.round(baseDmg * 1.32 * scaleDmg), el, Math.round(155 * kbMult), { forceCrit: overCrit });
          }
          // Onda de corte elemental da Sinergia da Arma + Mão Secundária!
          if (elSyn) {
            this.projectiles.push(
              new SpellProjectile({
                owner: side,
                element: el,
                secondaryElement: el2,
                style: 'wind_blade',
                synergyFx: synFx,
                synergyColor: synC1,
                synergyColor2: synC2,
                x: ox,
                y: oy,
                vx: Math.cos(ang) * 215,
                vy: Math.sin(ang) * 215,
                radius: Math.round(8 * sz),
                visualScale: sz * 1.05,
                bouncesLeft: mod.extraBounces,
                damage: Math.round(baseDmg * 0.55 * scaleDmg),
                life: 0.85,
                knockback: Math.round(85 * kbMult),
                pierce: true,
                forceCrit: overCrit,
              })
            );
          }
        };
        const castAngles = this.getSpreadAngles(angle, mod.extraCount);
        castAngles.forEach((a, idx) => {
          if (idx === 0) doSlash(a, 1);
          else {
            this.delayedActions.push({
              timer: idx * 0.14,
              run: () => {
                if (caster.alive) doSlash(a, 0.9);
              },
            });
          }
        });
      } else if (slot === 1) {
        this.audio.playHeal();
        if (overCrit) {
          caster.clearStatus('freeze');
          caster.clearStatus('burn');
          caster.clearStatus('poison');
        }
        const homingPt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        if (dual) {
          this.dashWithAfterimages(caster, homingPt.x, homingPt.y, 0.72, synC1);
          caster.addStatus('haste', 3.4 * kbMult);
          this.spawnSlashArc(caster.x, caster.y, Math.round(44 * sz), 0, Math.PI * 2, synC1, synC2, Math.round(6 * sz), 0.24);
          this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(56 * sz), Math.round(baseDmg * 1.15), el, Math.round(95 * kbMult), { forceCrit: overCrit });
        } else {
          const sh = caster.addShield(Math.round((30 + caster.maxHp * 0.14) * skMult));
          if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, synC1);
          this.dashWithAfterimages(caster, homingPt.x, homingPt.y, 0.64, synC1);
          this.spawnShockwave(caster.x, caster.y, Math.round(58 * sz), synC1, synC2);
          this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(64 * sz), Math.round(baseDmg * 1.08), el, Math.round(160 * kbMult), { forceCrit: overCrit });
        }
        if (mod.extraCount > 0) {
          this.delayedActions.push({
            timer: 0.16,
            run: () => {
              if (!caster.alive) return;
              this.spawnShockwave(caster.x, caster.y, Math.round(52 * sz), synC2, '#ffffff');
              this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(54 * sz), Math.round(baseDmg * 0.75), el2, Math.round(90 * kbMult), { forceCrit: overCrit });
            },
          });
        }
      } else {
        this.audio.playUltimate();
        this.screenShake = Math.max(this.screenShake, 0.14);
        const bladeCount = (dual ? 4 : 3) + mod.extraCount;
        this.spawnSlashArc(caster.x, caster.y, Math.round(58 * sz), 0, Math.PI * 2, synC1, synC2, Math.round(7 * sz), 0.3);
        if (!dual) {
          const sh = caster.addShield(Math.round((26 + caster.maxHp * 0.1) * skMult));
          if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, synC2);
          this.spawnSkyStrike(tx, ty, synC2, synC1, 'pillar', Math.round(34 * sz));
          this.applyAreaDamageAround(caster, tx, ty, Math.round(56 * sz), Math.round(baseDmg * 1.15), el2, Math.round(125 * kbMult), { forceCrit: overCrit });
        }
        this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(64 * sz), Math.round(baseDmg * 1.15), el, Math.round(120 * kbMult), { forceCrit: overCrit });
        const bladeLife = Number((4.5 * kbMult).toFixed(2));
        for (let i = 0; i < bladeCount; i++) {
          this.orbitBlades.push({
            owner: side,
            angle: (Math.PI * 2 * i) / bladeCount,
            radius: Math.round((dual ? 34 : 30) * (0.9 + sz * 0.12)),
            speed: dual ? 8.8 : 6.2,
            damage: Math.max(6, Math.round(baseDmg * (dual ? 0.5 : 0.46))),
            element: i % 2 === 0 ? el : el2,
            color: synC1,
            secondaryColor: synC2,
            life: bladeLife,
            maxLife: bladeLife,
            hitCooldown: 0,
            style: dual ? 'sword' : 'rune',
          });
        }
      }
      return;
    }

    if (cls === 'atirador') {
      const sniper = offKind === 'luneta';
      const overCrit = mod.hasOvercharge;
      if (slot === 0) {
        this.audio.playCast('luz');
        if (sniper) {
          this.screenShake = Math.max(this.screenShake, 0.09);
          const beamAngles = this.getSpreadAngles(angle, mod.extraCount);
          for (const a of beamAngles) {
            this.fireBeam(caster, a, Math.round(baseDmg * 1.55), synC1, synC2, Math.round(7 * sz), { forceCrit: overCrit, bonusCritChance: 0.25 });
          }
          this.spawnImpact(sx, sy, 'crit', synC1, synC2, 0.22);
        } else {
          const fanCount = 3 + mod.extraCount;
          const step = 0.2;
          for (let i = 0; i < fanCount; i++) {
            const off = (i - (fanCount - 1) * 0.5) * step;
            this.projectiles.push(
              new SpellProjectile({
                owner: side,
                element: el,
                secondaryElement: el2,
                style: 'crystal_shard',
                synergyFx: elSyn ? synFx : undefined,
                synergyColor: synC1,
                synergyColor2: synC2,
                x: sx,
                y: sy,
                vx: Math.cos(angle + off) * 295,
                vy: Math.sin(angle + off) * 295,
                radius: Math.round(6 * sz),
                visualScale: sz * 1.05,
                bouncesLeft: mod.extraBounces,
                damage: Math.round(baseDmg * 0.72),
                life: 2.1,
                pierce: true,
                forceCrit: overCrit,
              })
            );
          }
        }
      } else if (slot === 1) {
        this.audio.playCast('vento');
        if (overCrit) {
          caster.clearStatus('freeze');
          caster.clearStatus('burn');
          caster.clearStatus('poison');
        }
        const perp = angle + (Math.random() < 0.5 ? Math.PI * 0.65 : -Math.PI * 0.65);
        this.dashWithAfterimages(caster, caster.x + Math.cos(perp) * 46 * sz, caster.y + Math.sin(perp) * 46 * sz, 1.0, synC1);
        caster.addStatus('haste', 3.2 * kbMult);
        if (sniper) {
          caster.addUltCharge(18);
          for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
            this.fireBeam(caster, a, Math.round(baseDmg * 1.05), synC1, synC2, Math.round(5 * sz), { forceCrit: overCrit, bonusCritChance: 0.25 });
          }
        } else {
          const fanCount = 3 + mod.extraCount;
          for (let i = 0; i < fanCount; i++) {
            const off = (i - (fanCount - 1) * 0.5) * 0.19;
            this.projectiles.push(
              new SpellProjectile({
                owner: side,
                element: el,
                secondaryElement: el2,
                style: 'crystal_shard',
                synergyFx: elSyn ? synFx : undefined,
                synergyColor: synC1,
                synergyColor2: synC2,
                x: caster.x,
                y: caster.y,
                vx: Math.cos(angle + off) * 280,
                vy: Math.sin(angle + off) * 280,
                radius: Math.round(6 * sz),
                visualScale: sz * 1.05,
                bouncesLeft: mod.extraBounces,
                damage: Math.round(baseDmg * 0.6),
                life: 2.0,
                pierce: true,
                forceCrit: overCrit,
              })
            );
          }
        }
      } else {
        this.audio.playUltimate();
        this.spawnMagicCircle(tx, ty, Math.round(46 * sz), synC1, synC2, 0.9);
        if (sniper) {
          this.spawnSkyStrike(tx, ty, synC1, synC2, 'pillar', Math.round(40 * sz));
          this.applyAreaDamageAround(caster, tx, ty, Math.round(54 * sz), Math.round(baseDmg * 1.2), el, Math.round(90 * kbMult), { forceCrit: overCrit, bonusCritChance: 0.25 });
          const bCount = 3 + mod.extraCount;
          for (let i = 0; i < bCount; i++) {
            const o = (i - (bCount - 1) * 0.5) * 0.14;
            this.fireBeam(caster, angle + o, Math.round(baseDmg * 0.78), i % 2 === 0 ? synC1 : synC2, '#ffffff', Math.round(5 * sz), { forceCrit: overCrit, bonusCritChance: 0.25 });
          }
        } else {
          const arrowCount = 10 + mod.extraCount * 3;
          for (let i = 0; i < arrowCount; i++) {
            this.delayedActions.push({
              timer: i * 0.08,
              run: () => {
                if (!caster.alive) return;
                const spread = 66 * sz;
                const rx = Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, tx + (Math.random() - 0.5) * spread));
                const ry = Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 16, ty + (Math.random() - 0.5) * spread));
                this.spawnSkyStrike(rx, ry, synC1, synC2, 'arrow', Math.round(22 * sz));
                this.spawnImpact(rx, ry, 'hit', synC1, synC2, 0.2);
                this.audio.playHit(i % 2 === 0);
                this.applyAreaDamageAround(caster, rx, ry, Math.round(34 * sz), Math.round(baseDmg * 0.44), i % 2 === 0 ? el : el2, Math.round(35 * kbMult), { forceCrit: overCrit });
              },
            });
          }
        }
      }
      return;
    }

    // ASSASSINO — Habilidades de TELEPORTE com crítico garantido no Corte em X e Veneno real na Estocada Tóxica!
    const toxic = offKind === 'veneno';
    const overCrit = mod.hasOvercharge;
    if (slot === 0) {
      const doBlinkSlash = (scaleDmg = 1) => {
        this.audio.playHit(true);
        const tgt = this.findNearestTargetFor(caster) ?? { x: tx, y: ty };
        const tpAng = Math.atan2(tgt.y - caster.y, tgt.x - caster.x);
        this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.86, synC1);
        this.spawnSlashArc(tgt.x, tgt.y, Math.round(38 * sz), tpAng - 0.9, tpAng + 0.9, synC1, synC2, Math.round(7 * sz), 0.24);
        this.spawnSlashArc(tgt.x, tgt.y, Math.round(32 * sz), tpAng - 0.75, tpAng + 0.75, synC2, '#ffffff', Math.round(6 * sz), 0.26);
        this.spawnImpact(tgt.x, tgt.y, 'crit', synC1, synC2, 0.26);
        if (toxic) this.spawnHazard('acid', side, 'veneno', tgt.x, tgt.y, Math.round(26 * sz), 2.6 * kbMult);
        this.applyAreaDamageAround(
          caster,
          tgt.x,
          tgt.y,
          Math.round(46 * sz),
          Math.round(baseDmg * 1.4 * scaleDmg),
          toxic ? 'veneno' : el,
          Math.round(75 * kbMult),
          { forceCrit: !toxic || overCrit, applyStatus: toxic ? 'poison' : undefined }
        );
      };
      doBlinkSlash(1);
      for (let ex = 1; ex <= mod.extraCount; ex++) {
        this.delayedActions.push({
          timer: ex * 0.16,
          run: () => {
            if (caster.alive) doBlinkSlash(0.85);
          },
        });
      }
    } else if (slot === 1) {
      this.audio.playHeal();
      const h = caster.heal(Math.round(caster.maxHp * (toxic ? 0.14 : 0.1) * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#56c473');
      caster.clearStatus('freeze');
      caster.clearStatus('burn');
      if (toxic || overCrit) caster.clearStatus('poison');
      caster.addStatus('haste', 2.8 * kbMult);
      const dagCount = (toxic ? 2 : 3) + mod.extraCount;
      const dagLife = Number((4.3 * kbMult).toFixed(2));
      for (let i = 0; i < dagCount; i++) {
        this.orbitBlades.push({
          owner: side,
          angle: (Math.PI * 2 * i) / dagCount,
          radius: Math.round(30 * (0.9 + sz * 0.12)),
          speed: 10.2,
          damage: Math.max(5, Math.round(baseDmg * 0.45)),
          element: i % 2 === 0 ? (toxic ? 'veneno' : el) : el2,
          color: synC1,
          secondaryColor: synC2,
          life: dagLife,
          maxLife: dagLife,
          hitCooldown: 0,
          style: 'dagger',
        });
      }
    } else {
      this.audio.playUltimate();
      const steps = 3 + mod.extraCount;
      for (let step = 0; step < steps; step++) {
        this.delayedActions.push({
          timer: step * 0.17,
          run: () => {
            if (!caster.alive) return;
            const tgt = this.findNearestTargetFor(caster) ?? this.projectPointInDirection(caster.x, caster.y, angle, 64);
            const dashAng = Math.atan2(tgt.y - caster.y, tgt.x - caster.x);
            this.dashWithAfterimages(caster, tgt.x, tgt.y, 0.88, step % 2 === 0 ? synC1 : synC2);
            this.spawnSlashArc(tgt.x, tgt.y, Math.round(42 * sz), dashAng - 1.1, dashAng + 1.1, synC1, synC2, Math.round(7 * sz), 0.24);
            this.spawnImpact(tgt.x, tgt.y, step === steps - 1 ? 'burst' : 'crit', synC1, synC2, 0.24);
            if (toxic) this.spawnHazard('acid', side, 'veneno', tgt.x, tgt.y, Math.round(26 * sz), 2.6 * kbMult);
            this.audio.playHit(true);
            this.screenShake = Math.max(this.screenShake, 0.09);
            const hitDmg = Math.round(baseDmg * (step === steps - 1 ? 1.02 : 0.68));
            this.applyAreaDamageAround(caster, tgt.x, tgt.y, Math.round(46 * sz), hitDmg, step % 2 === 0 ? el : el2, Math.round(70 * kbMult), { forceCrit: overCrit || step === steps - 1, applyStatus: toxic ? 'poison' : undefined });
            if (step === steps - 1) {
              this.spawnSkyStrike(tgt.x, tgt.y, synC1, synC2, 'pillar', Math.round(32 * sz));
            }
          },
        });
      }
    }
  }

  private dashWithAfterimages(p1: CasterBall, tx: number, ty: number, frac: number, color: string): void {
    const startX = p1.x;
    const startY = p1.y;
    const endX = Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, startX + (tx - startX) * frac));
    const endY = Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 16, startY + (ty - startY) * frac));
    for (let i = 0; i < 5; i++) {
      const t = i / 5;
      this.afterimages.push({
        x: startX + (endX - startX) * t,
        y: startY + (endY - startY) * t,
        radius: p1.radius,
        color,
        life: 0.26 + t * 0.12,
        maxLife: 0.38,
      });
    }
    p1.x = endX;
    p1.y = endY;
  }

  private applyConeSlashDamage(
    caster: CasterBall,
    dirAngle: number,
    maxDist: number,
    halfConeRad: number,
    dmg: number,
    el: ElementId,
    knockback: number,
    opts?: { forceCrit?: boolean; bonusCritChance?: number; applyStatus?: 'burn' | 'freeze' | 'poison' | 'wet' }
  ): void {
    if (this.mode === 'coliseum' && this.p2) {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      if (opp.alive) {
        const dx = opp.x - caster.x;
        const dy = opp.y - caster.y;
        const d = Math.hypot(dx, dy);
        if (d <= maxDist + opp.radius + 14) {
          let diff = Math.atan2(dy, dx) - dirAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) <= halfConeRad + 0.25 || d < 32) {
            this.damageCaster(caster, opp, el, dmg, knockback, true, opts);
          }
        }
      }
      return;
    }
    if (caster.side !== 'p1') return;
    for (const m of [...this.mobs]) {
      const dx = m.x - caster.x;
      const dy = m.y - caster.y;
      const d = Math.hypot(dx, dy);
      if (d > maxDist + m.radius) continue;
      let diff = Math.atan2(dy, dx) - dirAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= halfConeRad || d < 28) {
        if (d > 1) {
          m.vx += (dx / d) * knockback;
          m.vy += (dy / d) * knockback;
        }
        this.damageMob(m, dmg, el, true, caster, opts);
      }
    }
  }

  private executeSkill1Offensive(
    caster: CasterBall,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    mod: ComputedSkillModifiers
  ): void {
    const el = caster.elementId;
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const kbMult = mod.utilityMult;
    const dmg = Math.max(6, Math.round(caster.scaledPrimaryDamage * 1.15 * skMult));
    const fanAngles = this.getSpreadAngles(angle, mod.extraCount);
    const overCrit = mod.hasOvercharge;
    this.audio.playCast(el);

    if (el === 'fogo') {
      const count = 1 + mod.extraCount;
      for (let i = 0; i < count; i++) {
        this.delayedActions.push({
          timer: i * 0.14,
          run: () => {
            if (!caster.alive) return;
            const pt = i === 0 ? { x: tx, y: ty } : this.projectPointInDirection(caster.x, caster.y, angle + (i % 2 === 0 ? -0.24 : 0.24), 76 + i * 16);
            this.spawnSkyStrike(pt.x, pt.y, '#e43b44', '#feae34', 'meteor', Math.round(26 * sz));
            this.applyAreaDamageAround(caster, pt.x, pt.y, Math.round(42 * sz), dmg, 'fogo', Math.round(65 * kbMult), { forceCrit: overCrit, applyStatus: 'burn' });
          },
        });
      }
    } else if (el === 'agua') {
      for (const a of fanAngles) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'agua',
            style: 'water_wave',
            x: sx,
            y: sy,
            vx: Math.cos(a) * 185,
            vy: Math.sin(a) * 185,
            radius: Math.round(10 * sz),
            visualScale: sz,
            bouncesLeft: mod.extraBounces,
            damage: dmg,
            life: 2.3,
            knockback: Math.round(120 * kbMult),
            forceCrit: overCrit,
          })
        );
      }
    } else if (el === 'terra') {
      const sh = caster.addShield(Math.round((16 + caster.maxHp * 0.05) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, '#e4a672');
      const count = 1 + mod.extraCount;
      for (let i = 0; i < count; i++) {
        const pt = i === 0 ? { x: tx, y: ty } : this.projectPointInDirection(caster.x, caster.y, angle + (i % 2 === 0 ? -0.32 : 0.32), 72 + i * 14);
        this.spawnShockwave(pt.x, pt.y, Math.round(38 * sz), '#e4a672', '#ffffff');
        this.applyAreaDamageAround(caster, pt.x, pt.y, Math.round(46 * sz), dmg, 'terra', Math.round(90 * kbMult), { forceCrit: overCrit });
      }
    } else if (el === 'vento') {
      this.spawnSlashArc(caster.x, caster.y, Math.round(46 * sz), angle - 1.0, angle + 1.0, '#63c74d', '#ffffff', Math.round(6 * sz), 0.24);
      this.applyConeSlashDamage(caster, angle, Math.round(52 * sz), 1.05, Math.round(dmg * 0.55), 'vento', Math.round(60 * kbMult), { forceCrit: overCrit });
      for (const a of fanAngles) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'vento',
            style: 'wind_blade',
            x: sx,
            y: sy,
            vx: Math.cos(a) * 215,
            vy: Math.sin(a) * 215,
            radius: Math.round(6 * sz),
            visualScale: sz,
            damage: Math.round(dmg * 0.9),
            life: 2.3,
            bouncesLeft: 2 + mod.extraBounces,
            forceCrit: overCrit,
          })
        );
      }
    } else if (el === 'raio') {
      for (const a of fanAngles) {
        this.fireDirectionalLightning(caster, a, dmg, overCrit, undefined, undefined, overCrit);
      }
    } else if (el === 'luz') {
      for (const a of fanAngles) {
        this.fireBeam(caster, a, dmg, '#ffcd75', '#ffffff', Math.round(5 * sz), { forceCrit: overCrit });
      }
    } else if (el === 'sombra') {
      const count = 1 + mod.extraCount;
      for (let i = 0; i < count; i++) {
        this.delayedActions.push({
          timer: i * 0.13,
          run: () => {
            if (!caster.alive) return;
            const pt = i === 0 ? { x: tx, y: ty } : this.projectPointInDirection(caster.x, caster.y, angle + (i % 2 === 0 ? -0.22 : 0.22), 74);
            this.spawnSlashArc(pt.x, pt.y, Math.round(36 * sz), angle - 1.1, angle + 1.1, '#b567d4', '#f2b8ff', Math.round(6 * sz), 0.26);
            this.applyAreaDamageAround(caster, pt.x, pt.y, Math.round(44 * sz), dmg, 'sombra', Math.round(55 * kbMult), { forceCrit: overCrit });
            const h = caster.heal(Math.max(2, Math.round(dmg * 0.22)));
            if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#d182ff');
          },
        });
      }
    } else {
      for (const a of fanAngles) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'veneno',
            style: 'acid_glob',
            x: sx,
            y: sy,
            vx: Math.cos(a) * 180,
            vy: Math.sin(a) * 180,
            radius: Math.round(7 * sz),
            visualScale: sz,
            bouncesLeft: mod.extraBounces,
            damage: dmg,
            life: 2.3,
            shieldShredMult: 1.5,
            forceCrit: overCrit,
          })
        );
      }
    }
  }

  private executeSkill2Utility(caster: CasterBall, color: string, mod: ComputedSkillModifiers): void {
    const arch = caster.loadout.archetype;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const durMult = mod.utilityMult;
    this.audio.playHeal();
    this.spawnImpact(caster.x, caster.y, mod.hasOvercharge ? 'crit' : 'hit', color, '#ffffff', 0.22);

    if (mod.hasOvercharge) {
      caster.clearStatus('freeze');
      caster.clearStatus('burn');
      caster.clearStatus('poison');
    }

    if (arch === 'cajado') {
      const sh = caster.addShield(Math.round((18 + caster.maxHp * 0.1) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 10, `+${sh} ESC`, '#73eff7');
      this.pushEnemiesAway(caster, caster.x, caster.y, Math.round(75 * sz), Math.round(130 * durMult));
      if (mod.extraCount > 0) {
        this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(62 * sz), Math.round(caster.scaledPrimaryDamage * 0.55 * mod.extraCount), caster.elementId, Math.round(90 * durMult));
      }
    } else if (arch === 'grimorio') {
      caster.addStatus('haste', 3.2 * durMult);
      caster.addUltCharge(Math.round((14 + mod.extraCount * 6) * skMult));
    } else if (arch === 'cetro') {
      caster.clearStatus('freeze');
      caster.clearStatus('burn');
      caster.clearStatus('poison');
      caster.addStatus('haste', 2.0 * durMult);
      const ang = Math.atan2(caster.vy, caster.vx);
      caster.vx = Math.cos(ang) * caster.targetSpeed * (1.45 + mod.extraCount * 0.12);
      caster.vy = Math.sin(ang) * caster.targetSpeed * (1.45 + mod.extraCount * 0.12);
    } else {
      const h = caster.heal(Math.round(caster.maxHp * 0.12 * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 10, `+${h} HP`, '#56c473');
      caster.addUltCharge(Math.round((16 + mod.extraCount * 6) * skMult));
    }
  }

  /**
   * REWORK SINERGIA — SLOT 1 (Ofensiva Fundida):
   * Usa sprites animados bicolores exclusivos (`synergyFx`) + efeitos dos 2 elementos!
   */
  private executeSynergySlot1(
    caster: CasterBall,
    syn: ElementSynergyDef,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    mod: ComputedSkillModifiers
  ): void {
    const el1 = syn.elements[0];
    const el2 = syn.elements[1];
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const kbMult = mod.utilityMult;
    const dmg = Math.max(8, Math.round(caster.scaledPrimaryDamage * 1.24 * skMult));
    const fanAngles = this.getSpreadAngles(angle, mod.extraCount);
    const fx = syn.fxStyle;

    this.audio.playCast(el1);
    this.spawnSlashArc(caster.x, caster.y, Math.round(36 * sz), angle - 0.85, angle + 0.85, syn.color, syn.secondaryColor, Math.round(5 * sz), 0.22);
    this.spawnBurst(sx, sy, syn.color, syn.secondaryColor, 8);

    if (fx === 'plasma_spear') {
      for (const a of fanAngles) {
        this.fireBeam(caster, a, Math.round(dmg * 0.7), syn.color, syn.secondaryColor, Math.round(5 * sz));
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el1,
            secondaryElement: el2,
            style: 'solar_bolt',
            synergyFx: 'plasma_spear',
            synergyColor: syn.color,
            synergyColor2: syn.secondaryColor,
            x: sx,
            y: sy,
            vx: Math.cos(a) * 245,
            vy: Math.sin(a) * 245,
            radius: Math.round(8 * sz),
            visualScale: sz * 1.08,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.72),
            life: 2.1,
            knockback: Math.round(90 * kbMult),
          })
        );
      }
      return;
    }

    if (fx === 'magma_core') {
      this.spawnSkyStrike(tx, ty, syn.color, syn.secondaryColor, 'meteor', Math.round(24 * sz));
      this.applyAreaDamageAround(caster, tx, ty, Math.round(38 * sz), Math.round(dmg * 0.55), el2, Math.round(65 * kbMult));
      for (const a of fanAngles) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el1,
            secondaryElement: el2,
            style: 'plasma_orb',
            synergyFx: 'magma_core',
            synergyColor: syn.color,
            synergyColor2: syn.secondaryColor,
            x: sx,
            y: sy,
            vx: Math.cos(a) * 205,
            vy: Math.sin(a) * 205,
            radius: Math.round(9 * sz),
            visualScale: sz * 1.1,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.85),
            life: 2.2,
            knockback: Math.round(110 * kbMult),
          })
        );
      }
      return;
    }

    if (fx === 'eclipse_crescent') {
      this.spawnSlashArc(caster.x, caster.y, Math.round(52 * sz), angle - 1.15, angle + 1.15, syn.secondaryColor, syn.color, Math.round(7 * sz), 0.28);
      for (const a of fanAngles) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el1,
            secondaryElement: el2,
            style: 'void_orb',
            synergyFx: 'eclipse_crescent',
            synergyColor: syn.color,
            synergyColor2: syn.secondaryColor,
            x: sx,
            y: sy,
            vx: Math.cos(a) * 218,
            vy: Math.sin(a) * 218,
            radius: Math.round(9 * sz),
            visualScale: sz * 1.12,
            bouncesLeft: 1 + mod.extraBounces,
            damage: dmg,
            life: 2.2,
            knockback: Math.round(85 * kbMult),
          })
        );
      }
      caster.heal(Math.max(2, Math.round(dmg * 0.16)));
      return;
    }

    // steam_crest / frost_star / toxic_vortex
    const spd = fx === 'frost_star' ? 232 : fx === 'steam_crest' ? 200 : 190;
    const baseBounce = fx === 'frost_star' ? 2 : fx === 'steam_crest' ? 1 : 0;
    const styleFallback = fx === 'frost_star' ? 'ice_shard' : fx === 'steam_crest' ? 'water_wave' : 'acid_glob';
    for (const a of fanAngles) {
      this.projectiles.push(
        new SpellProjectile({
          owner: side,
          element: el1,
          secondaryElement: el2,
          style: styleFallback,
          synergyFx: fx,
          synergyColor: syn.color,
          synergyColor2: syn.secondaryColor,
          x: sx,
          y: sy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: Math.round(9 * sz),
          visualScale: sz * 1.1,
          bouncesLeft: baseBounce + mod.extraBounces,
          damage: dmg,
          life: 2.3,
          knockback: Math.round(115 * kbMult),
        })
      );
    }
  }

  /**
   * REWORK SINERGIA — SLOT 2 (Utilitária / Tática Fundida):
   * Círculo rúnico bicolor + efeito defensivo/tático próprio da Sinergia!
   */
  private executeSynergySlot2(
    caster: CasterBall,
    syn: ElementSynergyDef,
    mod: ComputedSkillModifiers
  ): void {
    const el1 = syn.elements[0];
    const el2 = syn.elements[1];
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const durMult = mod.utilityMult;
    const pulseDmg = Math.max(6, Math.round(caster.scaledPrimaryDamage * 0.72 * skMult));

    this.audio.playHeal();
    this.spawnMagicCircle(caster.x, caster.y, Math.round(38 * sz), syn.color, syn.secondaryColor, 0.56);
    this.spawnShockwave(caster.x, caster.y, Math.round(54 * sz), syn.color, syn.secondaryColor);
    this.spawnImpact(caster.x, caster.y, mod.hasOvercharge ? 'crit' : 'burst', syn.color, syn.secondaryColor, 0.26);

    if (mod.hasOvercharge || syn.procKind === 'frost_bind' || syn.procKind === 'solar_nova') {
      caster.clearStatus('freeze');
      caster.clearStatus('burn');
      caster.clearStatus('poison');
    }

    if (syn.procKind === 'runic_aegis') {
      const sh = caster.addShield(Math.round((24 + caster.maxHp * 0.12) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, syn.color);
      const blades = 2 + mod.extraCount;
      const life = Number((3.6 * durMult).toFixed(2));
      for (let i = 0; i < blades; i++) {
        this.orbitBlades.push({
          owner: side,
          angle: (Math.PI * 2 * i) / blades,
          radius: Math.round(28 * (0.9 + sz * 0.12)),
          speed: 6.4,
          damage: Math.max(5, Math.round(pulseDmg * 0.52)),
          element: i % 2 === 0 ? el1 : el2,
          color: syn.color,
          secondaryColor: syn.secondaryColor,
          life,
          maxLife: life,
          hitCooldown: 0,
          style: 'rune',
        });
      }
    } else if (syn.procKind === 'solar_nova') {
      const h = caster.heal(Math.round(caster.maxHp * 0.14 * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#7cf0a8');
      this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(62 * sz), pulseDmg, el2, Math.round(115 * durMult));
      caster.addUltCharge(Math.round((14 + mod.extraCount * 6) * skMult));
    } else if (syn.procKind === 'vampiric_curse') {
      this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(66 * sz), pulseDmg, el2, Math.round(80 * durMult));
      const h = caster.heal(Math.round((14 + caster.maxHp * 0.09) * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} DRENO`, syn.secondaryColor);
      caster.addStatus('haste', 2.4 * durMult);
    } else if (syn.procKind === 'chain_arc') {
      caster.addStatus('haste', 3.4 * durMult);
      caster.addUltCharge(Math.round((16 + mod.extraCount * 6) * skMult));
      const bolts = 2 + mod.extraCount;
      for (let i = 0; i < bolts; i++) {
        const a = caster.aimAngle + (Math.PI * 2 * i) / bolts;
        this.fireDirectionalLightning(caster, a, Math.round(pulseDmg * 0.8), mod.hasOvercharge);
      }
    } else if (syn.procKind === 'frost_bind') {
      const sh = caster.addShield(Math.round((20 + caster.maxHp * 0.1) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, syn.color);
      this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(64 * sz), pulseDmg, 'agua', Math.round(125 * durMult));
    } else {
      // thermal_burst
      const sh = caster.addShield(Math.round((18 + caster.maxHp * 0.09) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, syn.color);
      caster.addStatus('haste', 2.5 * durMult);
      this.pushEnemiesAway(caster, caster.x, caster.y, Math.round(78 * sz), Math.round(145 * durMult));
      this.applyAreaDamageAround(caster, caster.x, caster.y, Math.round(64 * sz), pulseDmg, el1, Math.round(120 * durMult));
    }
  }

  private executeSynergySkill(
    caster: CasterBall,
    syn: ElementSynergyDef,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    mod: ComputedSkillModifiers
  ): void {
    const style = syn.fusedSkill.style;
    const c1 = syn.color;
    const c2 = syn.secondaryColor;
    const el = syn.elements[0];
    const el2 = syn.elements[1];
    const fx = syn.fxStyle;
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const kbMult = mod.utilityMult;
    const dmg = Math.max(10, Math.round(caster.scaledPrimaryDamage * 1.45 * skMult));
    this.audio.playUltimate();
    this.screenShake = Math.max(this.screenShake, 0.12);
    this.spawnMagicCircle(tx, ty, Math.round(42 * sz), c1, c2, 0.68);
    this.spawnImpact(tx, ty, 'burst', c1, c2, 0.28);

    if (style === 'geyser_ring') {
      this.spawnHazard('water', side, el, tx, ty, Math.round(30 * sz), 3.2 * kbMult);
      this.applyAreaDamageAround(caster, tx, ty, Math.round(60 * sz), Math.round(dmg * 0.72), el, Math.round(140 * kbMult));
      const cnt = 6 + mod.extraCount * 2;
      for (let i = 0; i < cnt; i++) {
        const a = angle + (Math.PI * 2 * i) / cnt;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: i % 2 === 0 ? el : el2,
            secondaryElement: i % 2 === 0 ? el2 : el,
            style: i % 2 === 0 ? 'fireball' : 'water_wave',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(a) * 205,
            vy: Math.sin(a) * 205,
            radius: Math.round(7 * sz),
            visualScale: sz * 1.08,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.44),
            life: 1.8,
          })
        );
      }
    } else if (style === 'magma_meteor') {
      this.spawnHazard('fire', side, el, tx, ty, Math.round(32 * sz), 3.2 * kbMult);
      caster.addShield(Math.round((16 + caster.maxHp * 0.06) * skMult));
      const cnt = 3 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.24;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'plasma_orb',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 215,
            vy: Math.sin(angle + o) * 215,
            radius: Math.round(9 * sz),
            visualScale: sz * 1.12,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.56),
            life: 2.1,
          })
        );
      }
    } else if (style === 'fire_tornado') {
      this.spawnHazard('gravity', side, el, tx, ty, Math.round(34 * sz), 3.0 * kbMult);
      this.spawnHazard('fire', side, el, tx, ty, Math.round(28 * sz), 3.0 * kbMult);
      const cnt = 4 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.22;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'wind_blade',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 265,
            vy: Math.sin(angle + o) * 265,
            radius: Math.round(6 * sz),
            visualScale: sz * 1.08,
            damage: Math.round(dmg * 0.45),
            life: 2.1,
            bouncesLeft: 2 + mod.extraBounces,
          })
        );
      }
    } else if (style === 'plasma_beam') {
      const cnt = 3 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.14;
        this.fireBeam(caster, angle + o, Math.round(dmg * (i === Math.floor(cnt / 2) ? 0.85 : 0.46)), i === Math.floor(cnt / 2) ? c1 : c2, '#ffffff', Math.round((i === Math.floor(cnt / 2) ? 7 : 4) * sz));
      }
      this.fireDirectionalLightning(caster, angle, Math.round(dmg * 0.5), mod.hasOvercharge);
    } else if (style === 'storm_deluge') {
      for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'water_wave',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(a) * 225,
            vy: Math.sin(a) * 225,
            radius: Math.round(12 * sz),
            visualScale: sz * 1.15,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.65),
            life: 2.2,
            knockback: Math.round(140 * kbMult),
          })
        );
      }
      for (let i = 0; i < 3 + mod.extraCount; i++) {
        this.delayedActions.push({
          timer: 0.14 + i * 0.15,
          run: () => {
            if (caster.alive) {
              this.fireDirectionalLightning(caster, caster.aimAngle, Math.round(dmg * 0.5), mod.hasOvercharge);
            }
          },
        });
      }
    } else if (style === 'blizzard_spiral') {
      const cnt = 5 + mod.extraCount * 2;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.18;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'agua',
            secondaryElement: el2,
            style: 'ice_shard',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 245,
            vy: Math.sin(angle + o) * 245,
            radius: Math.round(6 * sz),
            visualScale: sz * 1.1,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.42),
            life: 2.0,
          })
        );
      }
    } else if (style === 'crystal_prison') {
      const sh = caster.addShield(Math.round((24 + caster.maxHp * 0.1) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, c1);
      const cnt = 5 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.16;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'crystal_shard',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 240,
            vy: Math.sin(angle + o) * 240,
            radius: Math.round(6 * sz),
            visualScale: sz * 1.08,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.42),
            life: 2.0,
          })
        );
      }
    } else if (style === 'eclipse_judgment') {
      this.spawnHazard('gravity', side, 'sombra', tx, ty, Math.round(32 * sz), 3.0 * kbMult);
      this.fireBeam(caster, angle - 0.08, Math.round(dmg * 0.65), c1, c2, Math.round(5 * sz));
      this.fireBeam(caster, angle + 0.08, Math.round(dmg * 0.65), c2, c1, Math.round(5 * sz));
      for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'singularity',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(a) * 155,
            vy: Math.sin(a) * 155,
            radius: Math.round(11 * sz),
            visualScale: sz * 1.15,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.7),
            life: 2.8,
          })
        );
      }
    } else if (style === 'plague_vortex') {
      this.spawnHazard('gravity', side, el, tx, ty, Math.round(32 * sz), 3.0 * kbMult);
      this.spawnHazard('acid', side, 'veneno', tx, ty, Math.round(30 * sz), 3.0 * kbMult);
      const cnt = 2 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.24;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'acid_glob',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 200,
            vy: Math.sin(angle + o) * 200,
            radius: Math.round(8 * sz),
            visualScale: sz * 1.1,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.55),
            life: 2.2,
          })
        );
      }
    } else if (style === 'magnetic_collapse') {
      this.spawnHazard('gravity', side, el, tx, ty, Math.round(36 * sz), 2.8 * kbMult);
      this.applyAreaDamageAround(caster, tx, ty, Math.round(64 * sz), Math.round(dmg * 0.7), el, Math.round(-110 * kbMult));
      for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
        this.fireDirectionalLightning(caster, a, Math.round(dmg * 0.65), mod.hasOvercharge, c1, c2);
      }
    } else if (style === 'abyssal_pyre') {
      this.spawnHazard('fire', side, 'fogo', tx, ty, Math.round(30 * sz), 3.0 * kbMult);
      this.spawnHazard('void', side, 'sombra', tx, ty, Math.round(30 * sz), 3.0 * kbMult);
      const cnt = 3 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.2;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'void_orb',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 185,
            vy: Math.sin(angle + o) * 185,
            radius: Math.round(8 * sz),
            visualScale: sz * 1.1,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.52),
            life: 2.5,
          })
        );
      }
    } else {
      const h = caster.heal(Math.round(caster.maxHp * 0.12 * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#56c473');
      const cnt = 3 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.24;
        this.fireBeam(caster, angle + o, Math.round(dmg * 0.58), i % 2 === 0 ? c1 : c2, '#ffffff', Math.round(5 * sz));
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: el,
            secondaryElement: el2,
            style: 'plasma_orb',
            synergyFx: fx,
            synergyColor: c1,
            synergyColor2: c2,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 210,
            vy: Math.sin(angle + o) * 210,
            radius: Math.round(8 * sz),
            visualScale: sz * 1.08,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.4),
            life: 2.0,
          })
        );
      }
    }
  }

  private executeSkill3Signature(
    caster: CasterBall,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    mod: ComputedSkillModifiers
  ): void {
    const el = caster.elementId;
    const side = caster.side;
    const skMult = (caster.loadout.skillPowerMult ?? 1.0) * mod.powerMult;
    const sz = mod.sizeMult;
    const kbMult = mod.utilityMult;
    const dmg = Math.max(8, Math.round(caster.scaledPrimaryDamage * 1.38 * skMult));
    const overCrit = mod.hasOvercharge;
    this.audio.playCast(el);
    this.screenShake = Math.max(this.screenShake, 0.09);

    if (el === 'fogo') {
      this.spawnSlashArc(caster.x, caster.y, Math.round(48 * sz), angle - 1.2, angle + 1.2, '#feae34', '#ffffff', Math.round(6 * sz), 0.28);
      this.applyConeSlashDamage(caster, angle, Math.round(58 * sz), 1.25, Math.round(dmg * 0.65), 'fogo', Math.round(75 * kbMult), { forceCrit: overCrit, applyStatus: 'burn' });
      for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'fogo',
            style: 'plasma_orb',
            x: sx,
            y: sy,
            vx: Math.cos(a) * 155,
            vy: Math.sin(a) * 155,
            radius: Math.round(9 * sz),
            visualScale: sz,
            bouncesLeft: mod.extraBounces,
            damage: dmg,
            life: 2.4,
            forceCrit: overCrit,
          })
        );
      }
    } else if (el === 'agua') {
      const cnt = 3 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        this.delayedActions.push({
          timer: i * 0.2,
          run: () => {
            if (!caster.alive) return;
            const pt = this.projectPointInDirection(caster.x, caster.y, angle, 58 + i * 20);
            this.spawnSkyStrike(pt.x, pt.y, '#0095e9', '#73eff7', 'ice', Math.round(28 * sz));
            this.applyAreaDamageAround(caster, pt.x, pt.y, Math.round(38 * sz), Math.round(dmg * 0.52), 'agua', Math.round(30 * kbMult), { forceCrit: overCrit, applyStatus: 'freeze' });
          },
        });
      }
    } else if (el === 'terra') {
      const sh = caster.addShield(Math.round((28 + caster.maxHp * 0.08) * skMult));
      if (sh > 0) this.spawnFloat(caster.x, caster.y - 12, `+${sh} ESC`, '#2ce8f5');
      const cnt = 2 + mod.extraCount;
      const orbLife = Number((5.0 * kbMult).toFixed(2));
      for (let i = 0; i < cnt; i++) {
        this.orbitBlades.push({
          owner: side,
          angle: (Math.PI * 2 * i) / cnt,
          radius: Math.round(30 * (0.9 + sz * 0.12)),
          speed: 5.2,
          damage: Math.max(6, Math.round(dmg * 0.44)),
          element: 'terra',
          color: '#2ce8f5',
          secondaryColor: '#e4a672',
          life: orbLife,
          maxLife: orbLife,
          hitCooldown: 0,
          style: 'rune',
        });
      }
    } else if (el === 'vento') {
      this.spawnHazard('gravity', side, 'vento', tx, ty, Math.round(30 * sz), 2.8 * kbMult);
      this.spawnSlashArc(tx, ty, Math.round(38 * sz), 0, Math.PI * 2, '#7cf0a8', '#ffffff', Math.round(5 * sz), 0.26);
      this.applyAreaDamageAround(caster, tx, ty, Math.round(46 * sz), Math.round(dmg * 0.8), 'vento', Math.round(-65 * kbMult), { forceCrit: overCrit });
      const blades = 2 + mod.extraCount;
      for (let i = 0; i < blades; i++) {
        const o = (i - (blades - 1) * 0.5) * 0.24;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'vento',
            style: 'wind_blade',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 245,
            vy: Math.sin(angle + o) * 245,
            radius: Math.round(7 * sz),
            visualScale: sz,
            bouncesLeft: 2 + mod.extraBounces,
            damage: Math.round(dmg * 0.55),
            life: 2.1,
            forceCrit: overCrit,
          })
        );
      }
    } else if (el === 'raio') {
      const cnt = 3 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        this.delayedActions.push({
          timer: i * 0.2,
          run: () => {
            if (!caster.alive) return;
            const o = (i - (cnt - 1) * 0.5) * 0.14;
            this.fireDirectionalLightning(caster, angle + o, Math.round(dmg * 0.58), true, undefined, undefined, overCrit, 0.45);
          },
        });
      }
    } else if (el === 'luz') {
      const h = caster.heal(Math.round(caster.maxHp * 0.1 * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 10, `+${h} HP`, '#56c473');
      const cnt = 1 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        this.delayedActions.push({
          timer: i * 0.16,
          run: () => {
            if (!caster.alive) return;
            const pt = i === 0 ? { x: tx, y: ty } : this.projectPointInDirection(caster.x, caster.y, angle + (i % 2 === 0 ? -0.22 : 0.22), 74);
            this.spawnSkyStrike(pt.x, pt.y, '#ffcd75', '#ffffff', 'pillar', Math.round(34 * sz));
            this.applyAreaDamageAround(caster, pt.x, pt.y, Math.round(48 * sz), dmg, 'luz', Math.round(50 * kbMult), { forceCrit: overCrit });
          },
        });
      }
    } else if (el === 'sombra') {
      this.spawnHazard('gravity', side, 'sombra', tx, ty, Math.round(30 * sz), 2.8 * kbMult);
      const h = caster.heal(Math.round(caster.maxHp * 0.08 * skMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 12, `+${h} HP`, '#d182ff');
      for (const a of this.getSpreadAngles(angle, mod.extraCount)) {
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'sombra',
            style: 'singularity',
            x: sx,
            y: sy,
            vx: Math.cos(a) * 125,
            vy: Math.sin(a) * 125,
            radius: Math.round(10 * sz),
            visualScale: sz,
            bouncesLeft: mod.extraBounces,
            damage: dmg,
            life: 2.8,
            forceCrit: overCrit,
          })
        );
      }
    } else {
      this.spawnHazard('acid', side, 'veneno', tx, ty, Math.round(26 * sz), 2.8 * kbMult);
      const cnt = 2 + mod.extraCount;
      for (let i = 0; i < cnt; i++) {
        const o = (i - (cnt - 1) * 0.5) * 0.24;
        this.projectiles.push(
          new SpellProjectile({
            owner: side,
            element: 'veneno',
            style: 'spore_pod',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 145,
            vy: Math.sin(angle + o) * 145,
            radius: Math.round(7 * sz),
            visualScale: sz,
            bouncesLeft: mod.extraBounces,
            damage: Math.round(dmg * 0.6),
            life: 2.3,
            forceCrit: overCrit,
          })
        );
      }
    }
  }

  private applyAreaDamageAround(
    caster: CasterBall,
    cx: number,
    cy: number,
    range: number,
    dmg: number,
    el: ElementId,
    kb: number,
    opts?: { forceCrit?: boolean; bonusCritChance?: number; applyStatus?: 'burn' | 'freeze' | 'poison' | 'wet' }
  ): void {
    if (this.mode === 'coliseum' && this.p2) {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      if (opp.alive && Math.hypot(opp.x - cx, opp.y - cy) <= range + opp.radius) {
        this.damageCaster(caster, opp, el, dmg, kb, false, opts);
      }
      return;
    }
    if (caster.side !== 'p1') return;
    for (const m of [...this.mobs]) {
      if (m.hp > 0 && Math.hypot(m.x - cx, m.y - cy) <= range + m.radius) {
        this.damageMob(m, dmg, el, false, caster, opts);
      }
    }
  }

  private pushEnemiesAway(caster: CasterBall, cx: number, cy: number, range: number, force: number): void {
    if (this.mode === 'coliseum' && this.p2) {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      if (!opp.alive) return;
      const dx = opp.x - cx;
      const dy = opp.y - cy;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d <= range) {
        opp.vx += (dx / d) * force;
        opp.vy += (dy / d) * force;
      }
      return;
    }
    if (caster.side !== 'p1') return;
    for (const m of this.mobs) {
      const dx = m.x - cx;
      const dy = m.y - cy;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d <= range) {
        m.vx += (dx / d) * force;
        m.vy += (dy / d) * force;
      }
    }
  }

  // === MODOS DE JOGO ===

  public startInfiniteFarm(): void {
    this.mode = 'farm';
    this.audio.setIntenseMode(false);
    this.clearArenaObjects();
    this.p2 = null;
    this.coliseumWinner = null;
    this.coliseumIsBoss = false;
    this.waveInFloor = 1;
    this.respawnTimer = 0;

    this.p1 = new CasterBall({
      side: 'p1',
      loadout: this.store.computePlayerLoadout(),
      x: ARENA_W * 0.5,
      y: ARENA_H - 68,
    });

    this.spawnFarmWave();
    const map = this.store.getActiveMap();
    this.showBanner(`${map.shortName.toUpperCase()} · ANDAR ${this.store.data.floor}`, map.theme.accentHex, 1.1);
  }

  public travelToActiveMap(): void {
    this.startInfiniteFarm();
  }

  public startGemMine(): void {
    this.mode = 'gem_mine';
    this.audio.setIntenseMode(false);
    this.clearArenaObjects();
    this.p2 = null;
    this.coliseumWinner = null;
    this.gemMineTimer = 20.0;
    this.gemMineSpawnTimer = 0.2;
    this.gemMineDustEarned = 0;
    this.gemMineGemsDropped = 0;

    this.p1 = new CasterBall({
      side: 'p1',
      loadout: this.store.computePlayerLoadout(),
      x: ARENA_W * 0.5,
      y: ARENA_H * 0.68,
    });

    for (let i = 0; i < 4; i++) this.spawnGeodeMob();
    this.showBanner('MINA CRISTALINA · 20s', '#73eff7', 1.2);
  }

  public startColiseumTournament(): void {
    this.mode = 'coliseum';
    this.audio.setIntenseMode(true);
    this.clearArenaObjects();
    this.coliseumWinner = null;
    this.coliseumElapsed = 0;

    const t = this.store.data.tournament;
    const opp = this.store.buildTournamentOpponent();
    this.coliseumOpponentName = opp.name;
    this.coliseumIsBoss = opp.isBoss;

    this.p1 = new CasterBall({
      side: 'p1',
      loadout: this.store.computePlayerLoadout(),
      x: ARENA_W * 0.5,
      y: ARENA_H - 58,
    });
    this.p2 = new CasterBall({
      side: 'p2',
      loadout: opp.loadout,
      x: ARENA_W * 0.5,
      y: 58,
    });
    this.skillCooldowns = [0, 0, 0];
    this.p2SkillCooldowns = [2.4, 4.8, 7.6];
    this.p2AutoCastGap = 1.5;

    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][t.difficulty - 1] ?? `${t.difficulty}`;
    this.showBanner(
      opp.isBoss ? `CHEFE FINAL · COLISEU ${roman}` : `COLISEU ${roman} · RODADA ${t.currentRound}/5`,
      opp.isBoss ? '#df4b4b' : '#dfbe82',
      1.2
    );
  }

  private clearArenaObjects(): void {
    this.mobs = [];
    this.projectiles = [];
    this.hazards = [];
    this.particles = [];
    this.impacts = [];
    this.shockwaves = [];
    this.magicCircles = [];
    this.slashes = [];
    this.skyStrikes = [];
    this.afterimages = [];
    this.orbitBlades = [];
    this.lightningBolts = [];
    this.beams = [];
    this.floatingNumbers = [];
    this.delayedActions = [];
    this.bladeHitCooldowns.clear();
    this.hitStopTimer = 0;
    this.koSlowMoTimer = 0;
  }

  // === GERAÇÃO DE MOBS PVE COM RAÇAS DE RPG MMO ===

  private spawnFarmWave(): void {
    const activeMap = this.store.getActiveMap();
    const floor = this.store.data.floor;
    const mapTier = getDungeonMapTier(activeMap.id);
    // Curva de dificuldade exigente: Andar 3+ já pressiona e Andar 5 pune severamente Nv.1 sem upgrades!
    const hpScale = Math.pow(1.4, floor - 1) * (1 + mapTier * 0.1);
    const dmgScale = Math.pow(1.32, floor - 1) * (1 + mapTier * 0.12);
    const castRateScale = 1 + Math.min(0.75, (floor - 1) * 0.08 + mapTier * 0.04);
    const spinFloorScale = 1 + Math.min(0.65, (floor - 1) * 0.07 + mapTier * 0.04);
    const elements = ELEMENT_LIST.map((e) => e.id);
    const floorElement = activeMap.dominantElement;
    const secElement = activeMap.secondaryElement;

    const raceStats: Record<
      Exclude<MobKind, 'geode' | 'boss'>,
      { label: string; hp: number; radius: number; shield: number; ranged: boolean; castInt: number; goldMult: number; weaponKind: MobWeaponKind }
    > = {
      slime: { label: 'Slime Elemental', hp: 62, radius: 10, shield: 0, ranged: false, castInt: 3.1, goldMult: 0.95, weaponKind: 'spike' },
      goblin: { label: 'Goblin Saqueador', hp: 58, radius: 9, shield: 0, ranged: false, castInt: 99, goldMult: 1.05, weaponKind: 'dagger' },
      skeleton: { label: 'Esqueleto Arqueiro', hp: 56, radius: 9, shield: 0, ranged: true, castInt: 1.95, goldMult: 1.1, weaponKind: 'bow' },
      wolf: { label: 'Lobo Sombrio', hp: 60, radius: 10, shield: 0, ranged: false, castInt: 99, goldMult: 1.1, weaponKind: 'claws' },
      orc: { label: 'Orc Berserker', hp: 96, radius: 12, shield: 16, ranged: false, castInt: 99, goldMult: 1.3, weaponKind: 'axe' },
      cultist: { label: 'Cultista Arcano', hp: 66, radius: 10, shield: 18, ranged: true, castInt: 2.05, goldMult: 1.25, weaponKind: 'staff' },
      golem: { label: 'Golem Rúnico', hp: 108, radius: 13, shield: 36, ranged: false, castInt: 2.9, goldMult: 1.45, weaponKind: 'hammer' },
      demon: { label: 'Demônio Abissal', hp: 92, radius: 12, shield: 24, ranged: true, castInt: 1.85, goldMult: 1.5, weaponKind: 'trident' },
    };

    // Pool de raças e elemento definidos pelo MAPA / MASMORRA ativa!
    const pool = activeMap.mobPool;

    if (this.waveInFloor < 4) {
      // Progressivo: 3 mobs no início subindo até 6 em andares mais fundos
      const count = Math.min(6, 3 + Math.floor((floor - 1 + this.waveInFloor) / 2));
      for (let i = 0; i < count; i++) {
        const kind = pool[(i + this.waveInFloor - 1) % pool.length];
        const st = raceStats[kind];
        const el = i % 3 === 0 ? secElement : i % 4 === 2 ? elements[Math.floor(Math.random() * elements.length)] : floorElement;
        const angle = (Math.PI * 2 * i) / count;
        const spawnX = ARENA_W * 0.5 + Math.cos(angle) * 66;
        const spawnY = 74 + Math.sin(angle) * 32 + (Math.random() - 0.5) * 14;

        const launchAng = Math.random() * Math.PI * 2;
        const baseCruise =
          kind === 'wolf' ? 72 : kind === 'goblin' ? 64 : kind === 'golem' ? 44 : 54;
        const baseSpin = st.ranged ? Math.min(3.1, 5.4 / Math.max(1.4, st.castInt)) : kind === 'goblin' || kind === 'wolf' ? 2.75 : 2.15;
        const mobSpin = Number((baseSpin * spinFloorScale).toFixed(2));
        // Armas dos mobs crescem conforme a dificuldade (Andar)!
        const mobWeaponScale = Number((1.05 + Math.min(0.75, (floor - 1) * 0.075)).toFixed(2));
        const baseMelee = kind === 'orc' || kind === 'golem' || kind === 'demon' ? 17 : 13;
        const baseSpell = kind === 'demon' || kind === 'cultist' ? 16 : 14;

        this.mobs.push({
          id: `mob_${nextMobId++}`,
          kind,
          raceLabel: st.label,
          weaponKind: st.weaponKind,
          weaponScale: mobWeaponScale,
          element: el,
          name: st.label,
          x: Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, spawnX)),
          y: Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 95, spawnY)),
          vx: Math.cos(launchAng) * baseCruise,
          vy: Math.sin(launchAng) * baseCruise,
          radius: st.radius,
          hp: Math.round(st.hp * hpScale),
          maxHp: Math.round(st.hp * hpScale),
          shield: st.shield > 0 ? Math.round(st.shield * hpScale) : 0,
          maxShield: st.shield > 0 ? Math.round(st.shield * hpScale) : 0,
          contactDamage: Math.max(11, Math.round(baseMelee * dmgScale)),
          spellDamage: st.ranged ? Math.max(12, Math.round(baseSpell * dmgScale)) : 0,
          castTimer: Math.random() * 1.1,
          castInterval: st.ranged ? Math.max(0.95, st.castInt / castRateScale) : st.castInt,
          aimAngle: Math.random() * Math.PI * 2,
          spinSpeed: mobSpin,
          spinDir: Math.random() < 0.5 ? 1 : -1,
          castFlash: 0,
          hitFlash: 0,
          scaleX: 1,
          scaleY: 1,
          statuses: [],
          goldBase: Math.round((8 + floor * 3) * st.goldMult),
        });
      }
    } else {
      const bossWeaponMap: Record<BossArchetype, MobWeaponKind> = {
        orc_king: 'axe',
        lich: 'scythe',
        demon_lord: 'greatsword',
        dragon: 'trident',
      };
      const bArch = activeMap.bossArchetype;
      const bName = `${activeMap.bossName} A${floor}`;
      const bRace = activeMap.bossRace;
      const bWeapon = bossWeaponMap[bArch];
      const bossHp = Math.round(295 * hpScale);
      const bossAng = Math.random() * Math.PI * 2;
      const bossWeaponScale = Number((1.24 + Math.min(0.65, (floor - 1) * 0.065)).toFixed(2));
      this.mobs.push({
        id: `boss_${nextMobId++}`,
        kind: 'boss',
        raceLabel: bRace,
        bossArchetype: bArch,
        weaponKind: bWeapon,
        weaponScale: bossWeaponScale,
        element: floorElement,
        name: bName,
        x: ARENA_W * 0.5,
        y: 66,
        vx: Math.cos(bossAng) * 62,
        vy: Math.sin(bossAng) * 62,
        radius: 17,
        hp: bossHp,
        maxHp: bossHp,
        shield: Math.round(75 * hpScale),
        maxShield: Math.round(75 * hpScale),
        contactDamage: Math.round(22 * dmgScale),
        spellDamage: Math.round(21 * dmgScale),
        castTimer: 0.4,
        castInterval: Math.max(0.95, 1.52 / castRateScale),
        aimAngle: Math.random() * Math.PI * 2,
        spinSpeed: Number((2.6 * spinFloorScale).toFixed(2)),
        spinDir: Math.random() < 0.5 ? 1 : -1,
        castFlash: 0,
        hitFlash: 0,
        scaleX: 1,
        scaleY: 1,
        statuses: [],
        goldBase: Math.round(38 + floor * 18),
      });
      this.audio.setIntenseMode(true);
      this.spawnMagicCircle(ARENA_W * 0.5, 66, 48, '#e43b44', '#dfbe82', 0.9);
      this.showBanner(`${bName.toUpperCase()}`, '#dfbe82', 1.4);
    }
  }

  private spawnGeodeMob(): void {
    const floor = this.store.data.maxFloor;
    const hp = Math.round(42 * Math.pow(1.16, floor - 1));
    const elPool: ElementId[] = ['terra', 'agua', 'luz', 'raio', 'sombra'];
    const el = elPool[Math.floor(Math.random() * elPool.length)];
    const gAng = Math.random() * Math.PI * 2;
    this.mobs.push({
      id: `geo_${nextMobId++}`,
      kind: 'geode',
      raceLabel: 'Geodo Cristalino',
      weaponKind: 'crystal',
      weaponScale: Number((0.95 + Math.min(0.45, (floor - 1) * 0.045)).toFixed(2)),
      element: el,
      name: 'Geodo',
      x: BOUNDS.left + 22 + Math.random() * (BOUNDS.right - BOUNDS.left - 44),
      y: BOUNDS.top + 22 + Math.random() * 140,
      vx: Math.cos(gAng) * 46,
      vy: Math.sin(gAng) * 46,
      radius: 10,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      contactDamage: 3,
      spellDamage: 0,
      castTimer: 99,
      castInterval: 99,
      aimAngle: Math.random() * Math.PI * 2,
      spinSpeed: 1.5,
      spinDir: Math.random() < 0.5 ? 1 : -1,
      castFlash: 0,
      hitFlash: 0,
      scaleX: 1,
      scaleY: 1,
      statuses: [],
      goldBase: 6 + floor * 2,
      isGemMob: true,
    });
  }

  // === LOOP DE ATUALIZAÇÃO 60 FPS ===

  public update(rawDt: number): void {
    const clamped = Math.min(0.033, rawDt);

    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - clamped);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - clamped);
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - clamped);
      return;
    }

    const timeScale = this.koSlowMoTimer > 0 ? 0.25 : this.speedMultiplier;
    if (this.koSlowMoTimer > 0) this.koSlowMoTimer = Math.max(0, this.koSlowMoTimer - clamped);

    const dt = clamped * timeScale;
    this.updateFX(dt);

    // Atualiza cooldowns de colisão das lâminas giratórias
    for (const [k, cd] of this.bladeHitCooldowns) {
      if (cd - dt <= 0) this.bladeHitCooldowns.delete(k);
      else this.bladeHitCooldowns.set(k, cd - dt);
    }

    // Atualiza cooldowns das 3 habilidades ativas + Auto-Cast ritmado (espaçado em 1.65s!)
    for (let i = 0; i < 3; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
    }
    if (this.autoCastGap > 0) this.autoCastGap = Math.max(0, this.autoCastGap - dt);
    if (this.store.data.autoCastSkills && this.autoCastGap <= 0 && this.p1?.alive && this.respawnTimer <= 0) {
      for (let i = 0; i < 3; i++) {
        if (this.store.isSkillSlotUnlocked(i as 0 | 1 | 2) && this.skillCooldowns[i] <= 0) {
          if (this.triggerActiveSkill(i as 0 | 1 | 2)) {
            this.autoCastGap = 1.65;
            break;
          }
        }
      }
    }

    // Coliseu equilibrado: oponente P2 libera slots conforme a Rodada & Dificuldade!
    if (this.mode === 'coliseum' && this.p2?.alive && !this.coliseumWinner) {
      const t = this.store.data.tournament;
      const p2UnlockedSlots = t.difficulty >= 2 || t.currentRound >= 5 ? 3 : t.currentRound >= 3 ? 2 : 1;
      for (let i = 0; i < 3; i++) {
        if (this.p2SkillCooldowns[i] > 0) {
          this.p2SkillCooldowns[i] = Math.max(0, this.p2SkillCooldowns[i] - dt);
        }
      }
      if (this.p2AutoCastGap > 0) this.p2AutoCastGap = Math.max(0, this.p2AutoCastGap - dt);
      if (this.p2AutoCastGap <= 0) {
        for (let i = 0; i < p2UnlockedSlots; i++) {
          if (this.p2SkillCooldowns[i] <= 0) {
            if (this.triggerActiveSkillFor(this.p2, i as 0 | 1 | 2)) {
              this.p2AutoCastGap = 2.15;
              break;
            }
          }
        }
      }
    }

    for (let i = this.delayedActions.length - 1; i >= 0; i--) {
      this.delayedActions[i].timer -= dt;
      if (this.delayedActions[i].timer <= 0) {
        const fn = this.delayedActions[i].run;
        this.delayedActions.splice(i, 1);
        fn();
      }
    }

    if (this.mode === 'coliseum') {
      if (this.coliseumWinner) {
        this.p1.updateVisualTimers(dt);
        this.p2?.updateVisualTimers(dt);
        return;
      }
      this.coliseumElapsed += dt;
      const sub = dt / 2;
      this.stepColiseum(sub);
      if (!this.coliseumWinner) this.stepColiseum(sub);
      return;
    }

    if (this.mode === 'gem_mine') {
      this.gemMineTimer -= clamped;
      this.gemMineSpawnTimer -= dt;
      if (this.gemMineSpawnTimer <= 0 && this.mobs.length < 7) {
        this.gemMineSpawnTimer = 1.05;
        this.spawnGeodeMob();
      }
      if (this.gemMineTimer <= 0) {
        const dust = this.gemMineDustEarned;
        const gems = this.gemMineGemsDropped;
        this.callbacks.onGemMineFinish?.(dust, gems);
        this.startInfiniteFarm();
        this.showBanner(`+${dust} FRAG. · +${gems} GEMAS`, '#73eff7', 1.6);
        return;
      }
    }

    if (this.respawnTimer > 0) {
      this.respawnTimer -= clamped;
      this.deathAnimTimer = Math.max(0, this.deathAnimTimer - clamped);
      // Partículas espectrais subindo enquanto o herói desintegra
      if (this.deathAnimTimer > 0.35 && Math.random() < 0.45) {
        this.particles.push({
          x: this.deathX + (Math.random() - 0.5) * 18,
          y: this.deathY + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 26,
          vy: -22 - Math.random() * 34,
          color: Math.random() < 0.5 ? '#e43b44' : '#ffe07d',
          size: Math.random() < 0.6 ? 2 : 1,
          life: 0.42,
          maxLife: 0.42,
          shape: 'diamond',
        });
      }
      if (this.respawnTimer <= 0) {
        this.deathAnimTimer = 0;
        this.p1.fullRestore();
        this.p1.x = ARENA_W * 0.5;
        this.p1.y = ARENA_H - 64;
        this.spawnMagicCircle(this.p1.x, this.p1.y, 44, '#ffe07d', '#73eff7', 0.6);
        this.spawnShockwave(this.p1.x, this.p1.y, 42, '#ffe07d', '#ffffff');
        this.spawnBurst(this.p1.x, this.p1.y, '#ffe07d', '#73eff7', 16);
        this.audio.playHeal();
        this.waveInFloor = this.deathNextWave;
        this.audio.setIntenseMode(this.waveInFloor === 4);
        this.mobs = [];
        this.projectiles = [];
        this.hazards = [];
        this.orbitBlades = [];
        this.spawnFarmWave();
      }
      return;
    }

    if (this.mode === 'farm' && this.mobs.length === 0) {
      this.waveTransitionTimer += dt;
      if (this.waveTransitionTimer >= 0.95) {
        this.waveTransitionTimer = 0;
        if (this.waveInFloor < 4) {
          this.waveInFloor += 1;
          this.spawnFarmWave();
        } else {
          const res = this.store.advanceInfiniteFloor();
          this.audio.setIntenseMode(false);
          this.p1.heal(Math.round(this.p1.maxHp * 0.22));
          this.waveInFloor = 1;
          this.spawnFarmWave();
          if (res.unlockedMap) {
            this.showBanner(`NOVA FASE: ${res.unlockedMap.shortName.toUpperCase()} · A${res.newFloor}`, '#ffe07d', 1.7);
            this.callbacks.onLootNotify?.(`Avançou para ${res.unlockedMap.name} (Andar ${res.newFloor})!`);
          } else {
            this.showBanner(`FASE ${res.newFloor} · AVANÇANDO`, '#dfbe82', 1.3);
          }
        }
      }
    }

    const sub = dt / 2;
    this.stepFarm(sub);
    this.stepFarm(sub);
  }

  // === PASSO FÍSICO: FARM PVE ===

  private getMobCruiseSpeed(kind: MobKind): number {
    if (kind === 'wolf') return 66;
    if (kind === 'goblin') return 58;
    if (kind === 'boss') return 54;
    if (kind === 'golem') return 40;
    if (kind === 'geode') return 46;
    return 50;
  }

  private stepFarm(dt: number): void {
    const p1 = this.p1;
    if (!p1.alive) return;

    p1.updateVisualTimers(dt);
    this.updateCasterMovement(p1, dt);

    // Personagem gira continuamente de acordo com sua Velocidade de Ataque!
    p1.aimAngle = (p1.aimAngle + p1.spinSpeed * p1.spinDir * dt) % (Math.PI * 2);

    const cls = p1.loadout.heroClass ?? 'conjurador';
    if (cls === 'conjurador') {
      // Conjurador dispara projéteis elementais retos na direção atual do giro!
      if (this.mobs.length > 0) {
        p1.castProgress += dt / p1.effectiveCastInterval;
        p1.addUltCharge(dt * 8.2);
        if (p1.castProgress >= 1.0) {
          p1.castProgress = 0;
          this.castDirectionalBasicAttack(p1);
        }
      }
    } else {
      // Classes não-conjuradoras (Guerreiro, Atirador, Assassino): NÃO atiram habilidades no básico!
      // A arma física ampliada gira em volta do personagem e causa dano apenas ao atingir o corpo do inimigo.
      p1.castProgress = 0;
      p1.ultCharge = 0;
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      if (m.castFlash && m.castFlash > 0) m.castFlash = Math.max(0, m.castFlash - dt);
      if (m.spinRecoil && Math.abs(m.spinRecoil) > 0.002) {
        m.spinRecoil *= Math.exp(-14 * dt);
      } else {
        m.spinRecoil = 0;
      }
      m.scaleX += (1 - m.scaleX) * Math.min(1, dt * 12);
      m.scaleY += (1 - m.scaleY) * Math.min(1, dt * 12);

      for (let s = m.statuses.length - 1; s >= 0; s--) {
        const st = m.statuses[s];
        st.duration -= dt;
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 0.65;
          if (st.kind === 'burn' || st.kind === 'poison' || st.kind === 'corrupt') {
            this.damageMob(m, Math.max(3, Math.round(p1.scaledPrimaryDamage * 0.25)), p1.elementId, false);
          }
        }
        if (st.duration <= 0) m.statuses.splice(s, 1);
      }

      if (m.hp <= 0) continue;

      const frozen = m.statuses.some((s) => s.kind === 'freeze');
      if (!frozen) {
        // Mobs NÃO seguem mais o personagem: seguem sua trajetória livre pela arena com velocidade estável!
        const desiredSpd = this.getMobCruiseSpeed(m.kind);
        const curSpd = Math.hypot(m.vx, m.vy);
        if (curSpd < 12) {
          const randA = Math.random() * Math.PI * 2;
          m.vx = Math.cos(randA) * desiredSpd;
          m.vy = Math.sin(randA) * desiredSpd;
        } else {
          const nextSpd = curSpd + (desiredSpd - curSpd) * Math.min(1, dt * 2.2);
          m.vx = (m.vx / curSpd) * nextSpd;
          m.vy = (m.vy / curSpd) * nextSpd;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        // Mob gira continuamente para castar na direção em que estiver apontando!
        m.aimAngle = (m.aimAngle + m.spinSpeed * m.spinDir * dt) % (Math.PI * 2);
      }

      let mobWall = false;
      if (m.x - m.radius < BOUNDS.left) {
        m.x = BOUNDS.left + m.radius;
        m.vx = Math.abs(m.vx);
        mobWall = true;
      } else if (m.x + m.radius > BOUNDS.right) {
        m.x = BOUNDS.right - m.radius;
        m.vx = -Math.abs(m.vx);
        mobWall = true;
      }
      if (m.y - m.radius < BOUNDS.top) {
        m.y = BOUNDS.top + m.radius;
        m.vy = Math.abs(m.vy);
        mobWall = true;
      } else if (m.y + m.radius > BOUNDS.bottom) {
        m.y = BOUNDS.bottom - m.radius;
        m.vy = -Math.abs(m.vy);
        mobWall = true;
      }
      if (mobWall) {
        const ang = Math.atan2(m.vy, m.vx) + (Math.random() - 0.5) * 0.24;
        const spd = Math.hypot(m.vx, m.vy);
        m.vx = Math.cos(ang) * spd;
        m.vy = Math.sin(ang) * spd;
      }

      // Colisão CORPO A CORPO: puro rebote físico elástico — ZERO DANO! (Dano só se a ARMA acertar!)
      const cdx = m.x - p1.x;
      const cdy = m.y - p1.y;
      const cdist = Math.hypot(cdx, cdy);
      const minD = m.radius + p1.radius;
      if (cdist < minD && cdist > 0.001) {
        const nx = cdx / cdist;
        const ny = cdy / cdist;
        const ov = minD - cdist;
        m.x += nx * ov * 0.65;
        m.y += ny * ov * 0.65;
        p1.x -= nx * ov * 0.35;
        p1.y -= ny * ov * 0.35;
        m.vx += nx * 85;
        m.vy += ny * 85;
        p1.vx -= nx * 55;
        p1.vy -= ny * 55;
        p1.triggerSquash(nx, ny, 0.2);
        this.audio.playBounce();
      }

      // Mobs ranged/boss castam girando na direção atual (m.aimAngle), sem teleguiado!
      if (m.spellDamage > 0 && !frozen) {
        m.castTimer += dt;
        if (m.castTimer >= m.castInterval) {
          m.castTimer = 0;
          m.castFlash = 0.22;
          const a = m.aimAngle;
          const fl = this.store.data.floor;
          const count =
            m.kind === 'boss'
              ? fl >= 7
                ? 5
                : fl >= 4
                ? 4
                : 3
              : m.kind === 'demon'
              ? fl >= 6
                ? 3
                : 2
              : fl >= 4
              ? 2
              : 1;
          const projStyle =
            m.kind === 'skeleton'
              ? 'crystal_shard'
              : m.kind === 'demon' || m.kind === 'boss'
              ? 'fireball'
              : 'void_orb';
          const pSpeed = m.kind === 'skeleton' ? 192 : m.kind === 'boss' ? 176 : 154;
          for (let k = 0; k < count; k++) {
            const spread = count === 1 ? 0 : (k - (count - 1) * 0.5) * (count >= 4 ? 0.22 : 0.24);
            const ang = a + spread;
            this.projectiles.push(
              new SpellProjectile({
                owner: 'p2',
                element: m.element,
                style: projStyle,
                x: m.x + Math.cos(ang) * (m.radius + 4),
                y: m.y + Math.sin(ang) * (m.radius + 4),
                vx: Math.cos(ang) * pSpeed,
                vy: Math.sin(ang) * pSpeed,
                radius: m.kind === 'boss' ? 6 : 5,
                damage: m.spellDamage,
                life: 2.3,
              })
            );
          }
        }
      }
    }

    // Colisão suave entre mobs para manter a arena distribuída naturalmente
    for (let i = 0; i < this.mobs.length; i++) {
      for (let j = i + 1; j < this.mobs.length; j++) {
        const a = this.mobs[i];
        const b = this.mobs[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minM = a.radius + b.radius + 1;
        if (d < minM && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          const ov = (minM - d) * 0.5;
          a.x -= nx * ov;
          a.y -= ny * ov;
          b.x += nx * ov;
          b.y += ny * ov;
          a.vx -= nx * 24;
          a.vy -= ny * 24;
          b.vx += nx * 24;
          b.vy += ny * 24;
        }
      }
    }

    // Física completa de Armas: 1) Choque Arma x Arma (sem dano + inverte giro), 2) Escudo x Projétil, 3) Arma x Corpo (dano + inverte giro + sem atravessar!)
    this.resolveFarmWeaponPhysics();
    if (!this.p1.alive) return;

    this.updateHazardsInFarm(dt);
    this.updateProjectilesUnified(dt);
  }

  private handleFarmPlayerDeath(): void {
    const prevRoom = Math.max(1, this.waveInFloor - 1);
    this.deathNextWave = prevRoom;
    this.deathAnimMax = 1.65;
    this.respawnTimer = this.deathAnimMax;
    this.deathAnimTimer = this.deathAnimMax;
    this.deathX = this.p1.x;
    this.deathY = this.p1.y;
    this.koSlowMoTimer = 0.45;
    this.screenShake = 0.34;
    this.audio.playKO();
    this.audio.setIntenseMode(false);
    this.orbitBlades = [];

    // Explosão dramática de fragmentos e alma ao cair na arena
    this.spawnImpact(this.deathX, this.deathY, 'burst', '#e43b44', '#ffe07d', 0.42);
    this.spawnShockwave(this.deathX, this.deathY, 52, '#e43b44', '#ffffff');
    this.spawnShockwave(this.deathX, this.deathY, 32, '#2d1216', '#e43b44');
    this.spawnBurst(this.deathX, this.deathY, '#e43b44', '#ffe07d', 26);
    this.spawnFloat(this.deathX, this.deathY - 16, 'VOCÊ CAIU!', '#ff5c66', true);

    if (prevRoom < this.waveInFloor) {
      this.showBanner(`DERROTADO · SALA ${prevRoom}/4`, '#e44545', 1.6);
      this.callbacks.onLootNotify?.(`Você caiu! Retornando para a Sala ${prevRoom}/4 do Andar ${this.store.data.floor}.`);
    } else {
      this.showBanner(`DERROTADO · SALA 1/4`, '#e44545', 1.5);
    }
  }

  // === TORNEIO DO COLISEU ===

  private stepColiseum(dt: number): void {
    const p1 = this.p1;
    const p2 = this.p2;
    if (!p2 || !p1.alive || !p2.alive) return;

    for (const ball of [p1, p2]) {
      ball.updateVisualTimers(dt);
      this.updateCasterStatuses(ball, dt);
      if (!ball.alive) {
        this.finishColiseum(ball.side === 'p1' ? 'p2' : 'p1');
        return;
      }
      this.updateCasterMovement(ball, dt);
      // Ambos os duelistas giram continuamente pela velocidade de ataque (zero teleguiado!)
      ball.aimAngle = (ball.aimAngle + ball.spinSpeed * ball.spinDir * dt) % (Math.PI * 2);

      const cls = ball.loadout.heroClass ?? 'conjurador';
      if (cls === 'conjurador') {
        ball.castProgress += dt / ball.effectiveCastInterval;
        ball.addUltCharge(dt * 8.0);
        if (ball.castProgress >= 1.0) {
          ball.castProgress = 0;
          this.castDirectionalBasicAttack(ball);
          if (this.coliseumWinner) return;
        }
      } else {
        ball.castProgress = 0;
        ball.ultCharge = 0;
      }
    }

    // Colisão corpo a corpo entre duelistas: puro rebote elástico sem dano!
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const d = Math.hypot(dx, dy);
    const minD = p1.radius + p2.radius;
    if (d < minD && d > 0.001) {
      const nx = dx / d;
      const ny = dy / d;
      const ov = minD - d;
      p1.x -= nx * ov * 0.5;
      p1.y -= ny * ov * 0.5;
      p2.x += nx * ov * 0.5;
      p2.y += ny * ov * 0.5;
      p1.vx -= nx * 95;
      p1.vy -= ny * 95;
      p2.vx += nx * 95;
      p2.vy += ny * 95;
      p1.triggerSquash(nx, ny, 0.24);
      p2.triggerSquash(nx, ny, 0.24);
      this.audio.playBounce();
    }

    // Física completa de Armas no Coliseu (Choque Arma x Arma + Dano só por Arma + Inversão de Giro!)
    this.resolveColiseumWeaponPhysics();
    if (this.coliseumWinner) return;

    this.updateHazardsInColiseum(dt);
    this.updateProjectilesUnified(dt);
  }

  private finishColiseum(winner: Side): void {
    if (this.coliseumWinner) return;
    this.coliseumWinner = winner;
    this.koSlowMoTimer = 0.65;
    this.screenShake = 0.34;
    this.audio.playKO();
    const loser = winner === 'p1' ? this.p2! : this.p1;
    this.spawnShockwave(loser.x, loser.y, 64, '#ffffff', loser.element.palette.light);
    this.spawnBurst(loser.x, loser.y, '#fee761', loser.element.palette.mid, 32);
    this.showBanner(
      winner === 'p1'
        ? this.coliseumIsBoss
          ? 'LORDE DO COLISEU DERROTADO'
          : 'VITÓRIA NO COLISEU'
        : 'DERROTA NO COLISEU',
      winner === 'p1' ? '#dfbe82' : '#d94646',
      2.0
    );
    this.callbacks.onColiseumFinish?.(winner);
  }

  // === MOVIMENTO, STATUS E CONJURAÇÃO COMPARTILHADOS ===

  private updateCasterMovement(ball: CasterBall, dt: number): void {
    if (ball.hasStatus('freeze')) {
      ball.vx *= Math.exp(-12 * dt);
      ball.vy *= Math.exp(-12 * dt);
    } else {
      const spd = Math.hypot(ball.vx, ball.vy);
      const desired = ball.targetSpeed;
      if (spd < 15) {
        const a = Math.random() * Math.PI * 2;
        ball.vx = Math.cos(a) * desired;
        ball.vy = Math.sin(a) * desired;
      } else {
        const next = spd + (desired - spd) * Math.min(1, dt * 2.4);
        ball.vx = (ball.vx / spd) * next;
        ball.vy = (ball.vy / spd) * next;
      }
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    ball.trailTimer += dt;
    if (ball.trailTimer >= 0.055 && !ball.hasStatus('freeze')) {
      ball.trailTimer = 0;
      const glow = ball.loadout.weaponUpgrade >= 6;
      this.particles.push({
        x: ball.x + (Math.random() - 0.5) * 8,
        y: ball.y + (Math.random() - 0.5) * 8,
        vx: -ball.vx * 0.12,
        vy: -ball.vy * 0.12,
        color: glow && Math.random() < 0.35 ? '#fee761' : ball.element.palette.light,
        size: Math.random() < 0.5 ? 2 : 3,
        life: 0.24,
        maxLife: 0.24,
        shape: 'square',
      });
    }

    let hit = false;
    let nx = 0;
    let ny = 0;
    if (ball.x - ball.radius < BOUNDS.left) {
      ball.x = BOUNDS.left + ball.radius;
      ball.vx = Math.abs(ball.vx) * ball.bounciness;
      nx = 1;
      hit = true;
    } else if (ball.x + ball.radius > BOUNDS.right) {
      ball.x = BOUNDS.right - ball.radius;
      ball.vx = -Math.abs(ball.vx) * ball.bounciness;
      nx = -1;
      hit = true;
    }
    if (ball.y - ball.radius < BOUNDS.top) {
      ball.y = BOUNDS.top + ball.radius;
      ball.vy = Math.abs(ball.vy) * ball.bounciness;
      ny = 1;
      hit = true;
    } else if (ball.y + ball.radius > BOUNDS.bottom) {
      ball.y = BOUNDS.bottom - ball.radius;
      ball.vy = -Math.abs(ball.vy) * ball.bounciness;
      ny = -1;
      hit = true;
    }

    if (hit) {
      const ang = Math.atan2(ball.vy, ball.vx) + (Math.random() - 0.5) * 0.18;
      const spd = Math.hypot(ball.vx, ball.vy);
      ball.vx = Math.cos(ang) * spd;
      ball.vy = Math.sin(ang) * spd;
      ball.triggerSquash(nx, ny, 0.22);
      ball.castProgress = Math.min(0.99, ball.castProgress + 0.08);
      ball.addUltCharge(3.5);
      this.spawnBurst(
        ball.x - nx * ball.radius,
        ball.y - ny * ball.radius,
        ball.element.palette.light,
        ball.element.palette.mid,
        4
      );
    }
  }

  private updateCasterStatuses(ball: CasterBall, dt: number): void {
    for (let i = ball.statuses.length - 1; i >= 0; i--) {
      const st = ball.statuses[i];
      st.duration -= dt;
      st.tickTimer -= dt;
      if (st.tickTimer <= 0) {
        st.tickTimer = 0.65;
        if (st.kind === 'burn' || st.kind === 'poison' || st.kind === 'corrupt') {
          ball.takeDamage(4 * st.stacks, st.kind !== 'burn');
          this.spawnFloat(ball.x, ball.y - 16, `-${4 * st.stacks}`, '#feae34');
        }
      }
      if (st.duration <= 0) ball.statuses.splice(i, 1);
    }
  }

  private getSpreadAngles(baseAngle: number, extra: number): number[] {
    if (extra <= 0) return [baseAngle];
    if (extra === 1) return [baseAngle - 0.14, baseAngle + 0.14];
    if (extra === 2) return [baseAngle - 0.22, baseAngle, baseAngle + 0.22];
    return [baseAngle - 0.27, baseAngle - 0.09, baseAngle + 0.09, baseAngle + 0.27];
  }

  private closestPointOnSegment(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): { x: number; y: number; dist: number } {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq < 0.0001) return { x: x1, y: y1, dist: Math.hypot(px - x1, py - y1) };
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
    const cx = x1 + vx * t;
    const cy = y1 + vy * t;
    return { x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
  }

  private distPointToSegment(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    return this.closestPointOnSegment(px, py, x1, y1, x2, y2).dist;
  }

  private closestBetweenSegments(
    ax1: number,
    ay1: number,
    ax2: number,
    ay2: number,
    bx1: number,
    by1: number,
    bx2: number,
    by2: number
  ): { dist: number; midX: number; midY: number } {
    // 1. Verifica cruzamento exato dos segmentos
    const rX = ax2 - ax1;
    const rY = ay2 - ay1;
    const sX = bx2 - bx1;
    const sY = by2 - by1;
    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) > 1e-6) {
      const qpx = bx1 - ax1;
      const qpy = by1 - ay1;
      const t = (qpx * sY - qpy * sX) / denom;
      const u = (qpx * rY - qpy * rX) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return { dist: 0, midX: ax1 + t * rX, midY: ay1 + t * rY };
      }
    }

    // 2. Caso contrário, menor distância entre extremidades e o segmento oposto
    const c1 = this.closestPointOnSegment(ax1, ay1, bx1, by1, bx2, by2);
    const c2 = this.closestPointOnSegment(ax2, ay2, bx1, by1, bx2, by2);
    const c3 = this.closestPointOnSegment(bx1, by1, ax1, ay1, ax2, ay2);
    const c4 = this.closestPointOnSegment(bx2, by2, ax1, ay1, ax2, ay2);

    let best = { dist: c1.dist, midX: (ax1 + c1.x) * 0.5, midY: (ay1 + c1.y) * 0.5 };
    if (c2.dist < best.dist) best = { dist: c2.dist, midX: (ax2 + c2.x) * 0.5, midY: (ay2 + c2.y) * 0.5 };
    if (c3.dist < best.dist) best = { dist: c3.dist, midX: (bx1 + c3.x) * 0.5, midY: (by1 + c3.y) * 0.5 };
    if (c4.dist < best.dist) best = { dist: c4.dist, midX: (bx2 + c4.x) * 0.5, midY: (by2 + c4.y) * 0.5 };
    return best;
  }

  private deflectProjectilesWithShields(ball: CasterBall, blades: SpinningWeaponHitbox[]): void {
    const oCol = ball.loadout.offhandColor ?? '#73eff7';
    for (const blade of blades) {
      if (blade.kind !== 'shield') continue;
      for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
        const p = this.projectiles[pi];
        if (p.owner === ball.side) continue;
        const d = this.distPointToSegment(p.x, p.y, blade.x1, blade.y1, blade.x2, blade.y2);
        if (d <= blade.halfWidth + p.radius + 3) {
          this.spawnImpact(p.x, p.y, 'block', oCol, '#ffffff', 0.22);
          this.audio.playSpellClash();
          this.projectiles.splice(pi, 1);
        }
      }
    }
  }

  /**
   * Física unificada de armas no Farm PvE e Mina de Gemas:
   * 1) Arma x Arma = Choque metálico (ZERO dano + inverte o giro de ambos + sem atravessar!)
   * 2) Escudo x Projétil = Bloqueio
   * 3) Arma do Herói x Corpo do Mob = Dano + inverte giro do herói + recuo sólido
   * 4) Arma do Mob x Corpo do Herói = Dano + inverte giro do mob + recuo sólido
   */
  private onParryGuardBonus(ball: CasterBall): void {
    const lvl = ball.loadout.parryGuardLevel ?? 0;
    if (lvl <= 0 || !ball.alive) return;
    ball.addShield(lvl * 8);
    const cds = ball.side === 'p1' ? this.skillCooldowns : this.p2SkillCooldowns;
    const shave = lvl * 0.45;
    for (let i = 0; i < 3; i++) {
      if (cds[i] > 0) cds[i] = Math.max(0, cds[i] - shave);
    }
  }

  private resolveFarmWeaponPhysics(): void {
    const p1 = this.p1;
    if (!p1.alive) return;

    const p1Blades = p1.getSpinningWeaponHitboxes();
    this.deflectProjectilesWithShields(p1, p1Blades);

    const el = p1.elementId;
    const wCol = p1.loadout.weaponColor ?? '#ffe07d';
    const oCol = p1.loadout.offhandColor ?? '#73eff7';
    const heroHitCd = Math.max(0.26, 0.52 / Math.max(0.6, p1.loadout.castSpeedMult));

    // === 1. CHOQUE ARMA x ARMA (ZERO DANO, APENAS INVERTE O GIRO DE AMBOS!) ===
    for (const m of this.mobs) {
      if (m.hp <= 0) continue;
      const mBlade = getMobWeaponHitbox(m);
      for (const blade of p1Blades) {
        const clashKey = `clash_p1_${blade.index}_${m.id}`;
        if ((this.bladeHitCooldowns.get(clashKey) ?? 0) > 0) continue;

        const res = this.closestBetweenSegments(
          blade.x1,
          blade.y1,
          blade.x2,
          blade.y2,
          mBlade.x1,
          mBlade.y1,
          mBlade.x2,
          mBlade.y2
        );
        if (res.dist <= blade.halfWidth + mBlade.halfWidth) {
          this.bladeHitCooldowns.set(clashKey, 0.18);
          // Protege ambos de tomar dano no mesmo instante do aparar!
          this.bladeHitCooldowns.set(`p1_${blade.index}_${m.id}`, Math.max(0.16, this.bladeHitCooldowns.get(`p1_${blade.index}_${m.id}`) ?? 0));
          this.bladeHitCooldowns.set(`mob_${m.id}_p1`, Math.max(0.16, this.bladeHitCooldowns.get(`mob_${m.id}_p1`) ?? 0));

          // Inverte o sentido de giro dos dois lutadores + recuo elástico de mola (sem atravessar!)
          p1.spinDir = p1.spinDir === 1 ? -1 : 1;
          m.spinDir = m.spinDir === 1 ? -1 : 1;
          p1.aimAngle = (p1.aimAngle + p1.spinDir * 0.22) % (Math.PI * 2);
          m.aimAngle = (m.aimAngle + m.spinDir * 0.22) % (Math.PI * 2);
          p1.spinRecoil = -p1.spinDir * 0.28;
          m.spinRecoil = -m.spinDir * 0.28;

          // Recuo físico elástico entre os dois corpos
          const dx = m.x - p1.x;
          const dy = m.y - p1.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          p1.vx -= (dx / d) * 42;
          p1.vy -= (dy / d) * 42;
          m.vx += (dx / d) * 52;
          m.vy += (dy / d) * 52;

          this.audio.playSpellClash();
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.022);
          this.spawnImpact(res.midX, res.midY, 'clash', '#ffe07d', '#ffffff', 0.22);
          this.onParryGuardBonus(p1);
          break;
        }
      }
    }

    // === 2. ARMA DO HERÓI x CORPO DO MOB (Dano + Inversão de Giro + Sem Atravessar!) ===
    const freshP1Blades = p1.getSpinningWeaponHitboxes();
    for (const blade of freshP1Blades) {
      if (!blade.canDamageBody) continue;
      for (const m of [...this.mobs]) {
        if (m.hp <= 0) continue;
        const key = `p1_${blade.index}_${m.id}`;
        if ((this.bladeHitCooldowns.get(key) ?? 0) > 0) continue;

        const d = this.distPointToSegment(m.x, m.y, blade.x1, blade.y1, blade.x2, blade.y2);
        if (d <= m.radius + blade.halfWidth) {
          this.bladeHitCooldowns.set(key, heroHitCd);
          const dmg = Math.max(6, Math.round(p1.scaledPrimaryDamage * blade.damageMult));
          p1.castFlash = 0.14;
          const col = blade.index === 0 ? wCol : oCol;

          // INVERTE O GIRO ao dar dano + mola de recuo para NÃO atravessar o mob!
          p1.spinDir = p1.spinDir === 1 ? -1 : 1;
          p1.aimAngle = (p1.aimAngle + p1.spinDir * 0.26) % (Math.PI * 2);
          p1.spinRecoil = -p1.spinDir * 0.32;

          // Colisão sólida de impacto (empurra o mob e dá recuo leve ao herói)
          const dx = m.x - p1.x;
          const dy = m.y - p1.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          m.vx += (dx / dist) * blade.knockback;
          m.vy += (dy / dist) * blade.knockback;
          p1.vx -= (dx / dist) * 36;
          p1.vy -= (dy / dist) * 36;

          this.spawnImpact(m.x, m.y, 'hit', col, '#ffffff', 0.2);
          if (blade.poisonOnHit) this.addMobStatus(m, 'poison', 2.6);
          this.damageMob(m, dmg, blade.poisonOnHit ? 'veneno' : el, false, p1);
          break; // Rebateu neste mob, não atravessa para outro no mesmo sub-passo!
        }
      }
    }

    // === 3. ARMA DO MOB x CORPO DO HERÓI (Dano + Inversão de Giro + Sem Atravessar!) ===
    for (const m of this.mobs) {
      if (m.hp <= 0 || !p1.alive) continue;
      const mBlade = getMobWeaponHitbox(m);
      if (!mBlade.canDamageBody) continue;
      const key = `mob_${m.id}_p1`;
      if ((this.bladeHitCooldowns.get(key) ?? 0) > 0) continue;

      const d = this.distPointToSegment(p1.x, p1.y, mBlade.x1, mBlade.y1, mBlade.x2, mBlade.y2);
      if (d <= p1.radius + mBlade.halfWidth) {
        this.bladeHitCooldowns.set(key, 0.32);
        m.castFlash = 0.16;

        // INVERTE O GIRO do mob + mola de recuo para NÃO atravessar o herói!
        m.spinDir = m.spinDir === 1 ? -1 : 1;
        m.aimAngle = (m.aimAngle + m.spinDir * 0.26) % (Math.PI * 2);
        m.spinRecoil = -m.spinDir * 0.3;

        const dx = p1.x - m.x;
        const dy = p1.y - m.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        p1.vx += (dx / dist) * mBlade.knockback * 0.72;
        p1.vy += (dy / dist) * mBlade.knockback * 0.72;
        m.vx -= (dx / dist) * 44;
        m.vy -= (dy / dist) * 44;
        p1.triggerSquash(dx / dist, dy / dist, 0.22);

        const pal = getElement(m.element).palette;
        this.spawnImpact(p1.x, p1.y, 'hit', pal.light, '#ffffff', 0.2);
        this.audio.playHit(false);
        const res = p1.takeDamage(m.contactDamage);
        this.spawnFloat(p1.x, p1.y - 14, `-${m.contactDamage}`, '#f6757a');
        if (res.defeated) {
          this.handleFarmPlayerDeath();
          return;
        }
      }
    }
  }

  /**
   * Física unificada de armas no Coliseu (mesmas regras: Choque Arma x Arma sem dano,
   * Dano apenas por Arma x Corpo com inversão de giro e recuo sólido!).
   */
  private resolveColiseumWeaponPhysics(): void {
    const p1 = this.p1;
    const p2 = this.p2;
    if (!p1.alive || !p2 || !p2.alive) return;

    const b1 = p1.getSpinningWeaponHitboxes();
    const b2 = p2.getSpinningWeaponHitboxes();
    this.deflectProjectilesWithShields(p1, b1);
    this.deflectProjectilesWithShields(p2, b2);

    // 1. Choque Arma x Arma entre P1 e P2 (ZERO DANO + inverte giro de ambos!)
    for (const w1 of b1) {
      for (const w2 of b2) {
        const clashKey = `col_clash_${w1.index}_${w2.index}`;
        if ((this.bladeHitCooldowns.get(clashKey) ?? 0) > 0) continue;
        const res = this.closestBetweenSegments(w1.x1, w1.y1, w1.x2, w1.y2, w2.x1, w2.y1, w2.x2, w2.y2);
        if (res.dist <= w1.halfWidth + w2.halfWidth) {
          this.bladeHitCooldowns.set(clashKey, 0.18);
          this.bladeHitCooldowns.set(`p1_${w1.index}_p2`, Math.max(0.16, this.bladeHitCooldowns.get(`p1_${w1.index}_p2`) ?? 0));
          this.bladeHitCooldowns.set(`p2_${w2.index}_p1`, Math.max(0.16, this.bladeHitCooldowns.get(`p2_${w2.index}_p1`) ?? 0));

          p1.spinDir = p1.spinDir === 1 ? -1 : 1;
          p2.spinDir = p2.spinDir === 1 ? -1 : 1;
          p1.aimAngle = (p1.aimAngle + p1.spinDir * 0.22) % (Math.PI * 2);
          p2.aimAngle = (p2.aimAngle + p2.spinDir * 0.22) % (Math.PI * 2);
          p1.spinRecoil = -p1.spinDir * 0.3;
          p2.spinRecoil = -p2.spinDir * 0.3;

          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          p1.vx -= (dx / d) * 46;
          p1.vy -= (dy / d) * 46;
          p2.vx += (dx / d) * 46;
          p2.vy += (dy / d) * 46;

          this.audio.playSpellClash();
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.024);
          this.spawnImpact(res.midX, res.midY, 'clash', '#ffe07d', '#ffffff', 0.24);
          this.onParryGuardBonus(p1);
          this.onParryGuardBonus(p2);
          break;
        }
      }
    }

    // 2. Arma x Corpo para ambos os lados (P1 -> P2 e P2 -> P1)
    const resolveOneWay = (attacker: CasterBall, defender: CasterBall) => {
      if (!attacker.alive || !defender.alive || this.coliseumWinner) return;
      const blades = attacker.getSpinningWeaponHitboxes();
      const cdTime = Math.max(0.24, 0.5 / Math.max(0.6, attacker.loadout.castSpeedMult));
      const wCol = attacker.loadout.weaponColor ?? '#ffe07d';
      const oCol = attacker.loadout.offhandColor ?? '#73eff7';

      for (const blade of blades) {
        if (!blade.canDamageBody) continue;
        const key = `${attacker.side}_${blade.index}_${defender.side}`;
        if ((this.bladeHitCooldowns.get(key) ?? 0) > 0) continue;

        const d = this.distPointToSegment(defender.x, defender.y, blade.x1, blade.y1, blade.x2, blade.y2);
        if (d <= defender.radius + blade.halfWidth) {
          this.bladeHitCooldowns.set(key, cdTime);
          attacker.castFlash = 0.14;

          // INVERTE O GIRO ao causar dano + mola de recuo para não atravessar!
          attacker.spinDir = attacker.spinDir === 1 ? -1 : 1;
          attacker.aimAngle = (attacker.aimAngle + attacker.spinDir * 0.26) % (Math.PI * 2);
          attacker.spinRecoil = -attacker.spinDir * 0.32;

          const dx = defender.x - attacker.x;
          const dy = defender.y - attacker.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          attacker.vx -= (dx / dist) * 40;
          attacker.vy -= (dy / dist) * 40;

          const col = blade.index === 0 ? wCol : oCol;
          const dmg = Math.max(6, Math.round(attacker.scaledPrimaryDamage * blade.damageMult));
          this.spawnImpact(defender.x, defender.y, 'hit', col, '#ffffff', 0.22);
          if (blade.poisonOnHit) defender.addStatus('poison', 2.4);
          this.damageCaster(attacker, defender, blade.poisonOnHit ? 'veneno' : attacker.elementId, dmg, blade.knockback, false);
          return;
        }
      }
    };

    resolveOneWay(p1, p2);
    resolveOneWay(p2, p1);
  }

  private castDirectionalBasicAttack(caster: CasterBall): void {
    const isUlt = caster.isUltReady;
    const angle = caster.aimAngle;
    const pal = caster.element.palette;
    const activeSyn = resolveElementSynergy(caster.elementId, caster.loadout.grimoireElement);
    const hasSynFusion = Boolean(activeSyn && !activeSyn.isPureResonance);
    const sx = caster.x + Math.cos(angle) * (caster.radius + 6);
    const sy = caster.y + Math.sin(angle) * (caster.radius + 6);

    caster.castFlash = isUlt ? 0.32 : 0.18;
    caster.triggerSquash(Math.cos(angle), Math.sin(angle), isUlt ? 0.3 : 0.16);
    this.spawnBurst(
      sx,
      sy,
      hasSynFusion && activeSyn ? activeSyn.color : pal.highlight,
      hasSynFusion && activeSyn ? activeSyn.secondaryColor : pal.light,
      isUlt ? 10 : 5
    );

    if (isUlt) {
      caster.ultCharge = 0;
      this.audio.playUltimate();
      this.screenShake = Math.max(this.screenShake, 0.14);
      this.spawnShockwave(
        caster.x,
        caster.y,
        38,
        hasSynFusion && activeSyn ? activeSyn.color : pal.light,
        hasSynFusion && activeSyn ? activeSyn.secondaryColor : pal.mid
      );
      this.castUlt(caster, angle, sx, sy);
      return;
    }

    caster.addUltCharge(16);
    this.audio.playCast(caster.elementId);

    const extra = caster.loadout.extraProjectiles;
    const perScale = extra >= 2 ? 0.68 : extra === 1 ? 0.78 : 1.0;
    const dmg = Math.max(5, Math.round(caster.scaledPrimaryDamage * perScale));
    const angles = this.getSpreadAngles(angle, extra);
    const el = caster.elementId;

    // Se há Sinergia Elemental ativa, o disparo básico também usa o sprite e cores da Sinergia!
    if (hasSynFusion && activeSyn) {
      const styleMap: Record<ElementId, SpellProjectile['style']> = {
        fogo: 'fireball',
        agua: 'water_wave',
        terra: 'rock_lance',
        vento: 'wind_blade',
        raio: 'solar_bolt',
        luz: 'solar_bolt',
        sombra: 'void_orb',
        veneno: 'acid_glob',
      };
      const spd = el === 'vento' ? 245 : el === 'raio' || el === 'luz' ? 225 : 200;
      for (const a of angles) {
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: activeSyn.elements[0],
            secondaryElement: activeSyn.elements[1],
            style: styleMap[el],
            synergyFx: activeSyn.fxStyle,
            synergyColor: activeSyn.color,
            synergyColor2: activeSyn.secondaryColor,
            x: sx,
            y: sy,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            radius: 8,
            visualScale: 0.92,
            damage: dmg,
            life: 2.3,
            bouncesLeft: el === 'vento' || activeSyn.elements[1] === 'vento' ? 1 : 0,
            homingStrength: 0,
            clashPower: 1.25,
            knockback: 88,
          })
        );
      }
      return;
    }

    if (el === 'raio') {
      // Raio direcional reto (sem auto-mira!)
      for (const a of angles) this.fireDirectionalLightning(caster, a, dmg, false);
      return;
    }

    if (el === 'luz') {
      caster.addStatus('haste', 1.8);
      for (const a of angles) this.fireBeam(caster, a, dmg, '#ffcd75', '#ffffff', 4);
      return;
    }

    if (el === 'terra') caster.addShield(10);

    const styleMap: Record<ElementId, SpellProjectile['style']> = {
      fogo: 'fireball',
      agua: 'water_wave',
      terra: 'rock_lance',
      vento: 'wind_blade',
      raio: 'solar_bolt',
      luz: 'solar_bolt',
      sombra: 'void_orb',
      veneno: 'acid_glob',
    };
    const speedMap: Record<ElementId, number> = {
      fogo: 205,
      agua: 192,
      terra: 175,
      vento: 255,
      raio: 220,
      luz: 220,
      sombra: 175,
      veneno: 185,
    };

    for (const a of angles) {
      this.projectiles.push(
        new SpellProjectile({
          owner: caster.side,
          element: el,
          style: styleMap[el],
          x: sx,
          y: sy,
          vx: Math.cos(a) * speedMap[el],
          vy: Math.sin(a) * speedMap[el],
          radius: el === 'agua' || el === 'terra' ? 8 : 7,
          damage: dmg,
          life: 2.3,
          bouncesLeft: el === 'vento' ? 2 : 0,
          homingStrength: 0,
          clashPower: el === 'terra' ? 1.6 : 1.1,
          knockback: el === 'terra' ? 120 : 80,
        })
      );
    }
  }

  private castUlt(
    caster: CasterBall,
    angle: number,
    sx: number,
    sy: number
  ): void {
    const dmg = caster.scaledUltDamage;
    const el = caster.elementId;
    const syn = resolveElementSynergy(el, caster.loadout.grimoireElement);
    if (syn && !syn.isPureResonance) {
      // Supremo também assume o visual e as cores da Sinergia Elemental ativa!
      const offsets = [-0.38, -0.19, 0, 0.19, 0.38];
      offsets.forEach((o) => {
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: syn.elements[0],
            secondaryElement: syn.elements[1],
            style: 'plasma_orb',
            synergyFx: syn.fxStyle,
            synergyColor: syn.color,
            synergyColor2: syn.secondaryColor,
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 220,
            vy: Math.sin(angle + o) * 220,
            radius: 9,
            visualScale: 1.15,
            damage: Math.round(dmg * 0.72),
            life: 2.4,
            bouncesLeft: syn.elements.includes('vento') ? 2 : 1,
            isUltimate: true,
          })
        );
      });
      return;
    }

    if (el === 'fogo') {
      [-0.3, 0, 0.3].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({ owner: caster.side, element: 'fogo', style: 'plasma_orb', x: sx, y: sy, vx: Math.cos(angle + o) * 210, vy: Math.sin(angle + o) * 210, radius: 9, damage: Math.round(dmg * 0.8), life: 2.3, isUltimate: true })
        )
      );
    } else if (el === 'agua') {
      [-0.45, -0.22, 0, 0.22, 0.45].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({ owner: caster.side, element: 'agua', style: 'ice_shard', x: sx, y: sy, vx: Math.cos(angle + o) * 235, vy: Math.sin(angle + o) * 235, radius: 6, damage: Math.round(dmg * 0.7), life: 2.2, isUltimate: true })
        )
      );
    } else if (el === 'terra') {
      caster.addShield(34);
      for (let i = 0; i < 6; i++) {
        const a = angle + (i - 2.5) * 0.34;
        this.projectiles.push(
          new SpellProjectile({ owner: caster.side, element: 'terra', style: 'crystal_shard', x: caster.x + Math.cos(a) * 18, y: caster.y + Math.sin(a) * 18, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, radius: 7, damage: Math.round(dmg * 0.72), life: 2.2, bouncesLeft: 1, isUltimate: true })
        );
      }
    } else if (el === 'vento') {
      const pt = this.projectPointInDirection(caster.x, caster.y, angle, 78);
      this.spawnHazard('gravity', caster.side, 'vento', pt.x, pt.y, 44, 3.0);
      [-0.36, -0.12, 0.12, 0.36].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({ owner: caster.side, element: 'vento', style: 'wind_blade', x: sx, y: sy, vx: Math.cos(angle + o) * 260, vy: Math.sin(angle + o) * 260, radius: 6, damage: Math.round(dmg * 0.65), life: 2.5, bouncesLeft: 2, isUltimate: true })
        )
      );
    } else if (el === 'raio') {
      for (let b = 0; b < 3; b++) {
        this.delayedActions.push({
          timer: b * 0.16,
          run: () => {
            if (!caster.alive) return;
            this.fireDirectionalLightning(caster, caster.aimAngle, Math.round(dmg * 0.8), true);
          },
        });
      }
    } else if (el === 'luz') {
      const colors = ['#ff77a8', '#ffcd75', '#ffffff', '#73eff7', '#a7f070'];
      [-0.38, -0.19, 0, 0.19, 0.38].forEach((o, i) =>
        this.fireBeam(caster, angle + o, Math.round(dmg * 0.78), colors[i], '#ffffff', 3)
      );
    } else if (el === 'sombra') {
      this.projectiles.push(
        new SpellProjectile({ owner: caster.side, element: 'sombra', style: 'singularity', x: sx, y: sy, vx: Math.cos(angle) * 145, vy: Math.sin(angle) * 145, radius: 11, damage: dmg, life: 3.0, isUltimate: true })
      );
    } else if (el === 'veneno') {
      const h = caster.heal(Math.round(28 * caster.loadout.damageMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 20, `+${h} HP`, '#63c74d', true);
      [-0.32, 0, 0.32].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({ owner: caster.side, element: 'veneno', style: 'spore_pod', x: sx, y: sy, vx: Math.cos(angle + o) * 170, vy: Math.sin(angle + o) * 170, radius: 8, damage: Math.round(dmg * 0.72), life: 2.3, isUltimate: true })
        )
      );
    }
  }

  /**
   * Relâmpago 100% direcional (sem auto-mira/teleguiado): dispara em zigue-zague na direção do giro!
   */
  private fireDirectionalLightning(
    caster: CasterBall,
    angle: number,
    damage: number,
    isUlt: boolean,
    customColor?: string,
    customCore?: string,
    forceCrit = false,
    bonusCritChance = 0
  ): void {
    const length = 260;
    const x2 = caster.x + Math.cos(angle) * length;
    const y2 = caster.y + Math.sin(angle) * length;
    const dx = x2 - caster.x;
    const dy = y2 - caster.y;
    const px = -dy / length;
    const py = dx / length;
    const pts = [{ x: caster.x, y: caster.y }];
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      const jit = (Math.random() - 0.5) * 18;
      pts.push({ x: caster.x + dx * t + px * jit, y: caster.y + dy * t + py * jit });
    }
    pts.push({ x: x2, y: y2 });
    this.lightningBolts.push({
      points: pts,
      color: customColor ?? (isUlt ? '#73eff7' : '#fee761'),
      coreColor: customCore ?? '#ffffff',
      life: 0.22,
      maxLife: 0.22,
      width: isUlt ? 3 : 2,
    });
    this.audio.playCast('raio');

    const hitPad = isUlt ? 11 : 9;
    const opts = { forceCrit, bonusCritChance };
    if (this.mode === 'coliseum' && this.p2) {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      if (opp.alive && this.distPointToSegment(opp.x, opp.y, caster.x, caster.y, x2, y2) <= opp.radius + hitPad) {
        this.damageCaster(caster, opp, 'raio', damage, 65, isUlt, opts);
      }
    } else {
      for (const m of [...this.mobs]) {
        if (m.hp > 0 && this.distPointToSegment(m.x, m.y, caster.x, caster.y, x2, y2) <= m.radius + hitPad) {
          this.damageMob(m, damage, 'raio', isUlt, caster, opts);
        }
      }
    }
  }

  private strikeLightning(
    caster: CasterBall,
    tx: number,
    ty: number,
    damage: number,
    isUlt: boolean,
    mobTarget?: MobEntity,
    casterTarget?: CasterBall
  ): void {
    const pts = [{ x: caster.x, y: caster.y }];
    const dx = tx - caster.x;
    const dy = ty - caster.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const px = -dy / dist;
    const py = dx / dist;
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const jit = (Math.random() - 0.5) * 20;
      pts.push({ x: caster.x + dx * t + px * jit, y: caster.y + dy * t + py * jit });
    }
    pts.push({ x: tx, y: ty });
    this.lightningBolts.push({ points: pts, color: isUlt ? '#73eff7' : '#fee761', coreColor: '#ffffff', life: 0.22, maxLife: 0.22, width: isUlt ? 3 : 2 });
    this.audio.playCast('raio');

    if (mobTarget && mobTarget.hp > 0) this.damageMob(mobTarget, damage, 'raio', isUlt, caster);
    else if (casterTarget && casterTarget.alive) this.damageCaster(caster, casterTarget, 'raio', damage, 65, isUlt);
  }

  private fireBeam(
    caster: CasterBall,
    angle: number,
    damage: number,
    color: string,
    coreColor: string,
    width: number,
    opts?: { forceCrit?: boolean; bonusCritChance?: number }
  ): void {
    const x2 = caster.x + Math.cos(angle) * 340;
    const y2 = caster.y + Math.sin(angle) * 340;
    this.beams.push({ x1: caster.x, y1: caster.y, x2, y2, color, coreColor, life: 0.2, maxLife: 0.2, width });

    const vx = x2 - caster.x;
    const vy = y2 - caster.y;
    const lenSq = vx * vx + vy * vy;
    const hitDist = (px: number, py: number) => {
      const t = Math.max(0, Math.min(1, ((px - caster.x) * vx + (py - caster.y) * vy) / lenSq));
      return Math.hypot(px - (caster.x + vx * t), py - (caster.y + vy * t));
    };

    if (this.mode === 'coliseum' && this.p2) {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      if (opp.alive && hitDist(opp.x, opp.y) <= opp.radius + width + 4) {
        this.damageCaster(caster, opp, 'luz', damage, 55, false, opts);
      }
    } else {
      for (const m of [...this.mobs]) {
        if (m.hp > 0 && hitDist(m.x, m.y) <= m.radius + width + 4) {
          this.damageMob(m, damage, 'luz', false, caster, opts);
        }
      }
    }
  }

  private updateProjectilesUnified(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Projéteis seguem sempre em linha reta (ZERO teleguiado!)
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle = Math.atan2(p.vy, p.vx);

      p.trailAccum += dt;
      if (p.trailAccum >= 0.035) {
        p.trailAccum = 0;
        const pal = getElement(p.element).palette;
        this.particles.push({
          x: p.x,
          y: p.y,
          vx: -p.vx * 0.12,
          vy: -p.vy * 0.12,
          color: Math.random() < 0.5 ? pal.light : pal.mid,
          size: p.isUltimate ? 3 : 2,
          life: 0.2,
          maxLife: 0.2,
          shape: p.style === 'ice_shard' || p.style === 'crystal_shard' ? 'diamond' : 'square',
        });
      }

      let wall = false;
      if (p.x - p.radius < BOUNDS.left) {
        p.x = BOUNDS.left + p.radius;
        p.vx = Math.abs(p.vx);
        wall = true;
      } else if (p.x + p.radius > BOUNDS.right) {
        p.x = BOUNDS.right - p.radius;
        p.vx = -Math.abs(p.vx);
        wall = true;
      }
      if (p.y - p.radius < BOUNDS.top) {
        p.y = BOUNDS.top + p.radius;
        p.vy = Math.abs(p.vy);
        wall = true;
      } else if (p.y + p.radius > BOUNDS.bottom) {
        p.y = BOUNDS.bottom - p.radius;
        p.vy = -Math.abs(p.vy);
        wall = true;
      }
      if (wall) {
        if (p.bouncesLeft > 0) p.bouncesLeft -= 1;
        else {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.owner === 'p1') {
        if (this.mode === 'coliseum' && this.p2?.alive) {
          if (!p.hitTargetIds.has('p2') && Math.hypot(this.p2.x - p.x, this.p2.y - p.y) <= this.p2.radius + p.radius) {
            p.hitTargetIds.add('p2');
            this.onSpellHitCaster(p, this.p1, this.p2);
            if (!p.pierce) {
              this.projectiles.splice(i, 1);
              continue;
            }
          }
        } else {
          let hit = false;
          for (const m of [...this.mobs]) {
            if (m.hp > 0 && !p.hitTargetIds.has(m.id) && Math.hypot(m.x - p.x, m.y - p.y) <= m.radius + p.radius) {
              p.hitTargetIds.add(m.id);
              this.onSpellHitMob(p, m);
              hit = true;
              if (!p.pierce) break;
            }
          }
          if (hit && !p.pierce) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      } else {
        if (this.p1.alive && !p.hitTargetIds.has('p1') && Math.hypot(this.p1.x - p.x, this.p1.y - p.y) <= this.p1.radius + p.radius) {
          p.hitTargetIds.add('p1');
          if (this.mode === 'coliseum' && this.p2) {
            this.onSpellHitCaster(p, this.p2, this.p1);
          } else {
            const res = this.p1.takeDamage(p.damage);
            this.spawnFloat(this.p1.x, this.p1.y - 14, `-${p.damage}`, '#f6757a');
            if (res.defeated) this.handleFarmPlayerDeath();
          }
          if (!p.pierce) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      }
    }
  }

  private onSpellHitMob(p: SpellProjectile, mob: MobEntity): void {
    const pal = getElement(p.element).palette;
    this.spawnImpact(
      p.x,
      p.y,
      p.isUltimate ? 'burst' : 'hit',
      p.synergyColor ?? pal.light,
      p.synergyColor2 ?? pal.highlight,
      p.isUltimate ? 0.28 : 0.2
    );

    this.damageMob(mob, p.damage, p.element, p.isUltimate, this.p1, {
      forceCrit: p.forceCrit,
      bonusCritChance: p.bonusCritChance,
      shieldShredMult: p.shieldShredMult,
    });

    if (p.aoeBlastRadius > 0) {
      this.spawnShockwave(p.x, p.y, p.aoeBlastRadius, p.synergyColor ?? pal.light, p.synergyColor2 ?? '#ffffff');
      for (const other of [...this.mobs]) {
        if (other.id !== mob.id && other.hp > 0 && Math.hypot(other.x - p.x, other.y - p.y) <= p.aoeBlastRadius + other.radius) {
          this.damageMob(other, Math.round(p.damage * 0.65), p.element, false, this.p1, {
            forceCrit: p.forceCrit,
            bonusCritChance: p.bonusCritChance,
          });
        }
      }
    }

    if (p.style === 'fireball' || p.style === 'plasma_orb') {
      this.addMobStatus(mob, 'burn', 2.6);
      this.spawnHazard('fire', 'p1', 'fogo', mob.x, mob.y, 24, 2.8);
    } else if (p.style === 'water_wave') {
      this.addMobStatus(mob, 'wet', 3.0);
    } else if (p.style === 'ice_shard') {
      this.addMobStatus(mob, 'freeze', 1.4);
    } else if (p.style === 'acid_glob' || p.style === 'spore_pod') {
      this.addMobStatus(mob, 'poison', 2.8);
      this.spawnHazard('acid', 'p1', 'veneno', mob.x, mob.y, 24, 3.0);
    } else if (p.style === 'singularity') {
      this.spawnShockwave(p.x, p.y, 50, '#d16ba5', '#4a235a');
      for (const other of [...this.mobs]) {
        if (other.id !== mob.id && Math.hypot(other.x - p.x, other.y - p.y) < 58) {
          this.damageMob(other, Math.round(p.damage * 0.7), 'sombra', true, this.p1, { forceCrit: p.forceCrit });
        }
      }
    }
  }

  private addMobStatus(mob: MobEntity, kind: MobEntity['statuses'][number]['kind'], dur: number): void {
    const ex = mob.statuses.find((s) => s.kind === kind);
    if (ex) ex.duration = Math.max(ex.duration, dur);
    else mob.statuses.push({ kind, duration: dur, tickTimer: 0.65, stacks: 1 });
  }

  private damageMob(
    mob: MobEntity,
    rawDmg: number,
    el: ElementId,
    isUlt: boolean,
    caster?: CasterBall,
    opts?: { forceCrit?: boolean; bonusCritChance?: number; applyStatus?: 'burn' | 'freeze' | 'poison' | 'wet'; shieldShredMult?: number }
  ): void {
    if (mob.hp <= 0) return;
    const counter = evaluateCounter(el, mob.element);
    const critChance = (caster?.loadout.critChance ?? 0) + (opts?.bonusCritChance ?? 0);
    const critMult = caster?.loadout.critDamageMult ?? 1.65;
    const isCrit = Boolean(opts?.forceCrit) || (caster ? Math.random() < critChance : false);
    const dmg = Math.max(1, Math.round(rawDmg * counter.multiplier * (isCrit ? critMult : 1.0)));

    let rem = dmg;
    if (!counter.ignoreShield && mob.shield > 0) {
      const shred = opts?.shieldShredMult ?? 1.0;
      const shHit = Math.round(rem * shred);
      const sh = Math.min(mob.shield, shHit);
      mob.shield -= sh;
      rem = Math.max(0, Math.round((shHit - sh) / shred));
    }
    mob.hp -= rem;
    mob.hitFlash = isCrit ? 0.19 : 0.14;
    mob.scaleX = isCrit ? 1.32 : 1.24;
    mob.scaleY = isCrit ? 0.7 : 0.78;

    if (opts?.applyStatus && mob.hp > 0) {
      this.addMobStatus(mob, opts.applyStatus, opts.applyStatus === 'freeze' ? 1.3 : 2.6);
    }

    if (caster && caster.loadout.lifesteal > 0) {
      caster.heal(Math.max(1, Math.round(dmg * caster.loadout.lifesteal)));
    }

    this.audio.playHit(isCrit || isUlt);
    if (isCrit) {
      this.spawnImpact(mob.x, mob.y, 'crit', '#ffe761', '#ffffff', 0.28);
      this.spawnShockwave(mob.x, mob.y, 20, '#ffe761', '#ff7b3a');
      this.spawnBurst(mob.x, mob.y, '#ffe761', '#ff7b3a', 10);
      this.screenShake = Math.max(this.screenShake, 0.08);
    }
    this.spawnFloat(
      mob.x,
      mob.y - mob.radius - 4,
      isCrit ? `CRIT -${dmg}!` : `-${dmg}`,
      isCrit ? '#ffe761' : '#ffffff',
      isCrit || isUlt
    );

    if (caster && caster.side === 'p1' && mob.hp > 0 && !mob.isGemMob) {
      this.maybeTriggerSynergyProc(caster, mob.x, mob.y, dmg, mob);
    }

    if (mob.hp <= 0) this.onMobKilled(mob);
  }

  private maybeTriggerSynergyProc(
    caster: CasterBall,
    tx: number,
    ty: number,
    baseDmg: number,
    hitMob?: MobEntity
  ): void {
    const syn = this.store.getActiveSynergy();
    if (!syn || syn.isPureResonance) return;

    this.synergyHitCounter += 1;
    if (this.synergyHitCounter < 4) return;
    this.synergyHitCounter = 0;

    this.spawnShockwave(tx, ty, 24, syn.color, syn.secondaryColor);
    this.spawnBurst(tx, ty, syn.color, syn.secondaryColor, 6);

    const procDmg = Math.max(4, Math.round(baseDmg * 0.42));
    if (syn.procKind === 'thermal_burst') {
      this.applyAreaDamageAround(caster, tx, ty, 44, procDmg, caster.elementId, 45);
    } else if (syn.procKind === 'chain_arc') {
      const other = this.mobs.find((m) => m.id !== hitMob?.id && m.hp > 0);
      if (other) {
        this.strikeLightning(caster, other.x, other.y, procDmg, false, other, undefined);
      }
    } else if (syn.procKind === 'frost_bind' && hitMob) {
      this.addMobStatus(hitMob, 'freeze', 0.75);
    } else if (syn.procKind === 'vampiric_curse') {
      caster.heal(Math.max(2, Math.round(caster.maxHp * 0.025)));
      if (hitMob) this.addMobStatus(hitMob, 'poison', 2.2);
    } else if (syn.procKind === 'runic_aegis') {
      caster.addShield(Math.max(4, Math.round(caster.maxHp * 0.03)));
    } else if (syn.procKind === 'solar_nova') {
      caster.heal(Math.max(2, Math.round(caster.maxHp * 0.03)));
      this.applyAreaDamageAround(caster, caster.x, caster.y, 48, Math.round(procDmg * 0.7), caster.elementId, 40);
    }
  }

  private onMobKilled(mob: MobEntity): void {
    this.mobs = this.mobs.filter((m) => m.id !== mob.id);
    const pal = getElement(mob.element).palette;
    this.spawnShockwave(mob.x, mob.y, mob.kind === 'boss' ? 48 : 26, pal.light, '#ffffff');
    this.spawnBurst(mob.x, mob.y, '#fee761', pal.light, mob.kind === 'boss' ? 24 : 11);
    this.p1.addUltCharge(10);

    if (mob.isGemMob) {
      const dust = 7 + Math.floor(Math.random() * 5);
      this.store.addGemDust(dust);
      this.gemMineDustEarned += dust;
      this.spawnFloat(mob.x, mob.y - 14, `+${dust} FRAG`, '#73eff7', true);
      if (Math.random() < 0.08) {
        const gem = this.store.grantRandomGem();
        this.gemMineGemsDropped += 1;
        this.spawnFloat(mob.x, mob.y - 24, 'GEMA T1!', '#fee761', true);
        this.callbacks.onLootNotify?.(`Gema Bruta encontrada: ${gem.kind.toUpperCase()} T1!`);
      }
      return;
    }

    // PvE: ZERO XP! Ouro & Baús controlados exclusivamente pela Árvore de Habilidades!
    const res = this.store.recordPveMobKill(mob.goldBase, mob.kind === 'boss');
    if (res.goldEarned > 0) {
      this.spawnFloat(mob.x, mob.y - 6, `+${res.goldEarned} OURO`, '#dfbe82');
    }

    if (res.chestDropped) {
      this.audio.playUltimate();
      this.spawnFloat(mob.x, mob.y - 18, `BAÚ ${res.chestDropped.category.toUpperCase()}!`, '#dfbe82', true);
      this.callbacks.onLootNotify?.(
        `Baú dropado: ${res.chestDropped.item.name}!`
      );
    } else if (res.autoSold) {
      this.spawnFloat(mob.x, mob.y - 18, `+${res.autoSold.gold} AUTO`, '#ffe07d');
    }

    if (Math.random() < (mob.kind === 'boss' ? 1.0 : 0.18)) {
      const dustGain = Math.max(1, Math.round((mob.kind === 'boss' ? 10 : 2) * this.store.getActiveMap().dustMult));
      this.store.addGemDust(dustGain);
    }
  }

  private onSpellHitCaster(p: SpellProjectile, attacker: CasterBall, target: CasterBall): void {
    const pal = getElement(p.element).palette;
    this.spawnImpact(
      p.x,
      p.y,
      p.isUltimate ? 'burst' : 'hit',
      p.synergyColor ?? pal.light,
      p.synergyColor2 ?? pal.highlight,
      p.isUltimate ? 0.28 : 0.2
    );
    this.damageCaster(attacker, target, p.element, p.damage, p.knockback, p.isUltimate, {
      forceCrit: p.forceCrit,
      bonusCritChance: p.bonusCritChance,
      shieldShredMult: p.shieldShredMult,
    });

    if (p.style === 'fireball' || p.style === 'plasma_orb') {
      target.addStatus('burn', 2.4);
      this.spawnHazard('fire', p.owner, 'fogo', target.x, target.y, 24, 2.8);
    } else if (p.style === 'water_wave') {
      target.addStatus('wet', 3.2);
      target.clearStatus('burn');
    } else if (p.style === 'ice_shard') {
      target.addStatus('freeze', 1.3);
      this.audio.playFreeze();
    } else if (p.style === 'acid_glob' || p.style === 'spore_pod') {
      target.addStatus('poison', 2.6);
    }
  }

  private damageCaster(
    attacker: CasterBall,
    target: CasterBall,
    el: ElementId,
    rawDmg: number,
    kb: number,
    isUlt: boolean,
    opts?: { forceCrit?: boolean; bonusCritChance?: number; applyStatus?: 'burn' | 'freeze' | 'poison' | 'wet'; shieldShredMult?: number }
  ): void {
    const counter = evaluateCounter(el, target.elementId, target.hasStatus('wet'));
    const critChance = attacker.loadout.critChance + (opts?.bonusCritChance ?? 0);
    const critMult = attacker.loadout.critDamageMult ?? 1.65;
    const isCrit = Boolean(opts?.forceCrit) || Math.random() < critChance;
    const dmg = Math.max(1, Math.round(rawDmg * counter.multiplier * (isCrit ? critMult : 1.0)));
    const res = target.takeDamage(dmg, counter.ignoreShield || (opts?.shieldShredMult ?? 1) > 1.25);

    if (opts?.applyStatus && !res.defeated) {
      target.addStatus(opts.applyStatus, opts.applyStatus === 'freeze' ? 1.2 : 2.6);
    }

    if (attacker.loadout.lifesteal > 0 && res.totalLost > 0) {
      attacker.heal(Math.max(1, Math.round(res.totalLost * attacker.loadout.lifesteal)));
    }

    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    if (!target.hasStatus('freeze')) {
      target.vx += (dx / dist) * (kb / target.mass);
      target.vy += (dy / dist) * (kb / target.mass);
    }
    target.triggerSquash(dx / dist, dy / dist, isUlt || isCrit ? 0.32 : 0.2);

    this.audio.playHit(isCrit || isUlt || counter.multiplier >= 1.35);
    if (isCrit) {
      this.spawnImpact(target.x, target.y, 'crit', '#ffe761', '#ffffff', 0.28);
      this.spawnShockwave(target.x, target.y, 24, '#ffe761', '#ff7b3a');
      this.spawnBurst(target.x, target.y, '#ffe761', '#ff7b3a', 10);
    }
    if (isUlt || isCrit) {
      this.hitStopTimer = 0.036;
      this.screenShake = Math.max(this.screenShake, 0.15);
    }

    this.spawnFloat(
      target.x,
      target.y - 16,
      isCrit ? `CRIT -${dmg}!` : `-${dmg}`,
      isCrit || counter.multiplier >= 1.35 ? '#ffe761' : '#ffffff',
      isCrit || isUlt
    );

    if (res.defeated) this.finishColiseum(attacker.side);
  }

  private spawnHazard(
    kind: GroundHazard['kind'],
    owner: Side,
    element: ElementId,
    x: number,
    y: number,
    radius: number,
    life: number
  ): void {
    // Máximo 2 zonas simultâneas para manter o piso da arena sempre limpo!
    if (this.hazards.length >= 2) this.hazards.shift();
    const cleanR = Math.min(28, radius);
    const cleanLife = Math.min(2.6, life);
    this.hazards.push({
      id: nextHazardId++,
      kind,
      owner,
      element,
      x: Math.max(BOUNDS.left + 12, Math.min(BOUNDS.right - 12, x)),
      y: Math.max(BOUNDS.top + 12, Math.min(BOUNDS.bottom - 12, y)),
      radius: cleanR,
      life: cleanLife,
      maxLife: cleanLife,
      tickTimer: 0.35,
      pulse: 0,
    });
  }

  private updateHazardsInFarm(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      h.pulse += dt;
      h.tickTimer -= dt;
      if (h.life <= 0) {
        this.hazards.splice(i, 1);
        continue;
      }
      for (const m of [...this.mobs]) {
        const dx = h.x - m.x;
        const dy = h.y - m.y;
        const d = Math.hypot(dx, dy);
        if (h.kind === 'gravity' && d > 5 && d < h.radius + 50) {
          m.vx += (dx / d) * 240 * dt;
          m.vy += (dy / d) * 240 * dt;
        }
        if (d <= h.radius + m.radius && h.tickTimer <= 0) {
          this.damageMob(m, Math.max(4, Math.round(this.p1.scaledPrimaryDamage * 0.35)), h.element, false, this.p1);
        }
      }
      if (h.tickTimer <= 0) h.tickTimer = 0.55;
    }
  }

  private updateHazardsInColiseum(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      h.pulse += dt;
      h.tickTimer -= dt;
      if (h.life <= 0) {
        this.hazards.splice(i, 1);
        continue;
      }
      const enemy = h.owner === 'p1' ? this.p2 : this.p1;
      if (!enemy || !enemy.alive) continue;
      const dx = h.x - enemy.x;
      const dy = h.y - enemy.y;
      const d = Math.hypot(dx, dy);
      if (h.kind === 'gravity' && d > 6 && d < h.radius + 45) {
        enemy.vx += (dx / d) * 220 * dt;
        enemy.vy += (dy / d) * 220 * dt;
      }
      if (d <= h.radius + enemy.radius && h.tickTimer <= 0) {
        h.tickTimer = 0.55;
        const res = enemy.takeDamage(5);
        this.spawnFloat(enemy.x, enemy.y - 12, '-5', '#feae34');
        if (res.defeated) this.finishColiseum(h.owner);
      }
    }
  }

  private updateFX(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3.5 * dt);
      p.vy *= Math.exp(-3.5 * dt);
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].life -= dt;
      if (this.impacts[i].life <= 0) this.impacts.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life / s.maxLife);
      s.radius = s.maxRadius * (1 - (1 - t) * (1 - t));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.magicCircles.length - 1; i >= 0; i--) {
      const mc = this.magicCircles[i];
      mc.life -= dt;
      mc.rotation += dt * 3.8;
      const t = 1 - Math.max(0, mc.life / mc.maxLife);
      mc.radius = mc.maxRadius * Math.min(1, t * 2.4);
      if (mc.life <= 0) this.magicCircles.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.skyStrikes.length - 1; i >= 0; i--) {
      this.skyStrikes[i].life -= dt;
      if (this.skyStrikes[i].life <= 0) this.skyStrikes.splice(i, 1);
    }
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
    for (let i = this.orbitBlades.length - 1; i >= 0; i--) {
      const b = this.orbitBlades[i];
      b.life -= dt;
      b.angle += b.speed * dt;
      if (b.hitCooldown > 0) b.hitCooldown -= dt;
      const ownerBall = b.owner === 'p1' ? this.p1 : this.p2;
      if (b.life <= 0 || !ownerBall?.alive) {
        this.orbitBlades.splice(i, 1);
        continue;
      }
      if (b.hitCooldown <= 0) {
        const bx = ownerBall.x + Math.cos(b.angle) * b.radius;
        const by = ownerBall.y + Math.sin(b.angle) * b.radius;
        if (this.mode === 'coliseum' && this.p2) {
          const opp = b.owner === 'p1' ? this.p2 : this.p1;
          if (opp.alive && Math.hypot(opp.x - bx, opp.y - by) <= opp.radius + 11) {
            b.hitCooldown = 0.28;
            this.spawnImpact(bx, by, 'hit', b.color, '#ffffff', 0.18);
            this.damageCaster(ownerBall, opp, b.element, b.damage, 45, false);
          }
        } else if (b.owner === 'p1') {
          for (const m of [...this.mobs]) {
            if (Math.hypot(m.x - bx, m.y - by) <= m.radius + 11) {
              b.hitCooldown = 0.26;
              this.spawnImpact(bx, by, 'hit', b.color, '#ffffff', 0.18);
              this.damageMob(m, b.damage, b.element, false, this.p1);
              break;
            }
          }
        }
      }
    }
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.floatingNumbers.length - 1; i >= 0; i--) {
      const f = this.floatingNumbers[i];
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2.5 * dt);
      f.life -= dt;
      if (f.life <= 0) this.floatingNumbers.splice(i, 1);
    }
  }

  public spawnBurst(x: number, y: number, cA: string, cB: string, count: number): void {
    // Partículas refinadas e limitadas para zero poluição visual
    const n = Math.max(3, Math.round(count * 0.45));
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= 44) this.particles.shift();
      const a = Math.random() * Math.PI * 2;
      const spd = 22 + Math.random() * 68;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color: i % 2 === 0 ? cA : cB,
        size: Math.random() < 0.7 ? 2 : 1,
        life: 0.18 + Math.random() * 0.2,
        maxLife: 0.38,
        shape: Math.random() < 0.3 ? 'diamond' : 'square',
      });
    }
  }

  public spawnImpact(
    x: number,
    y: number,
    kind: ImpactFX['kind'],
    color: string,
    color2 = '#ffffff',
    maxLife = 0.22
  ): void {
    if (this.impacts.length >= 10) this.impacts.shift();
    this.impacts.push({ x, y, kind, color, color2, life: maxLife, maxLife });
  }

  public spawnShockwave(x: number, y: number, maxRadius: number, color: string, secondaryColor?: string): void {
    if (this.shockwaves.length >= 4) this.shockwaves.shift();
    this.shockwaves.push({ x, y, radius: 4, maxRadius, color, secondaryColor, life: 0.24, maxLife: 0.24 });
  }

  public spawnMagicCircle(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    secondaryColor: string,
    maxLife = 0.5
  ): void {
    if (this.magicCircles.length >= 2) this.magicCircles.shift();
    this.magicCircles.push({
      x,
      y,
      radius: 6,
      maxRadius,
      color,
      secondaryColor,
      life: maxLife,
      maxLife,
      rotation: Math.random() * Math.PI,
    });
  }

  public spawnSlashArc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    color: string,
    coreColor: string,
    thickness = 7,
    maxLife = 0.24
  ): void {
    this.slashes.push({ x, y, radius, startAngle, endAngle, color, coreColor, thickness, life: maxLife, maxLife });
  }

  public spawnSkyStrike(
    x: number,
    y: number,
    color: string,
    secondaryColor: string,
    kind: SkyStrikeFX['kind'],
    radius = 24
  ): void {
    this.skyStrikes.push({ x, y, color, secondaryColor, kind, radius, life: 0.4, maxLife: 0.4 });
  }

  public spawnFloat(x: number, y: number, text: string, color: string, big = false): void {
    // Limite de 6 textos simultâneos e leve dispersão para nunca empilhar!
    if (this.floatingNumbers.length >= 6) this.floatingNumbers.shift();
    const jitterX = (Math.random() - 0.5) * 14;
    this.floatingNumbers.push({
      x: Math.max(26, Math.min(ARENA_W - 26, x + jitterX)),
      y: Math.max(22, Math.min(ARENA_H - 18, y)),
      vy: big ? -24 : -18,
      text,
      color,
      life: 0.58,
      maxLife: 0.58,
      big,
    });
  }

  public showBanner(text: string, color: string, duration: number): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }
}
