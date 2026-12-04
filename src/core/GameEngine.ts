import {
  ActiveSkillDef,
  AfterimageFX,
  BeamFX,
  BossArchetype,
  ElementId,
  FloatingNumber,
  GroundHazard,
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
import { ELEMENT_LIST, getElement } from './ElementData';
import { evaluateCounter } from './ElementMatrix';
import { resolveElementSynergy } from './ElementSynergy';
import { SpellProjectile } from './SpellSystem';
import { ProgressStore } from './ProgressStore';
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
  private bladeHitCooldowns = new Map<string, number>();

  // 3 Habilidades Ativas com Cooldown (determinadas pela Arma atual)
  public skillCooldowns: [number, number, number] = [0, 0, 0];

  public waveInFloor = 1; // 1..3 mobs, 4 = Chefe do Andar
  public waveTransitionTimer = 0;
  public respawnTimer = 0;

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

  public getActiveSkills(): [ActiveSkillDef, ActiveSkillDef, ActiveSkillDef] {
    const l = this.p1 ? this.p1.loadout : this.store.computePlayerLoadout();
    return getWeaponActiveSkills(
      l.elementId,
      l.archetype,
      l.grimoireElement,
      l.heroClass ?? this.store.data.heroClass,
      l.offhandKind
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
      this.p1.loadout.heroClass !== loadout.heroClass;

    this.p1.applyLiveLoadout(loadout);
    if (changedKit) {
      this.skillCooldowns = [0, 0, 0];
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

  // === DISPARO DAS 3 HABILIDADES ATIVAS DA ARMA ===

  public triggerActiveSkill(slot: 0 | 1 | 2): boolean {
    if (!this.p1 || !this.p1.alive || this.respawnTimer > 0) return false;
    if (this.mode === 'coliseum' && this.coliseumWinner) return false;
    if (this.skillCooldowns[slot] > 0) return false;

    const skills = this.getActiveSkills();
    const def = skills[slot];

    // Precisa de ao menos um inimigo ativo na arena para skills ofensivas (sem mirar automaticamente!)
    if (!this.hasActiveEnemy() && def.kind !== 'utility') return false;

    this.skillCooldowns[slot] = def.cooldown;
    this.audio.unlock();
    this.p1.castFlash = 0.24;

    const p1 = this.p1;
    const pal = p1.element.palette;
    // Disparo 100% direcional conforme o ângulo atual do giro do personagem!
    const angle = p1.aimAngle;
    const projPoint = this.projectPointInDirection(p1.x, p1.y, angle, 78);
    const tx = projPoint.x;
    const ty = projPoint.y;
    const sx = p1.x + Math.cos(angle) * (p1.radius + 6);
    const sy = p1.y + Math.sin(angle) * (p1.radius + 6);

    // Efeito limpo ao conjurar (sem poluir com textos gigantes de nome de skill!)
    if (slot === 2) {
      this.spawnMagicCircle(p1.x, p1.y, 34, def.color, def.secondaryColor ?? pal.highlight, 0.52);
    }
    this.spawnShockwave(p1.x, p1.y, slot === 2 ? 30 : 20, def.color, def.secondaryColor ?? '#ffffff');
    this.spawnBurst(p1.x, p1.y, def.color, def.secondaryColor ?? '#ffffff', slot === 2 ? 8 : 5);

    const cls = p1.loadout.heroClass ?? 'conjurador';
    if (cls !== 'conjurador') {
      this.executeClassActiveSkill(cls, slot, p1, def.color, def.secondaryColor ?? pal.highlight, angle, sx, sy, tx, ty);
    } else if (slot === 0) {
      this.executeSkill1Offensive(p1, angle, sx, sy, tx, ty);
    } else if (slot === 1) {
      this.executeSkill2Utility(p1, def.color);
    } else {
      const syn = resolveElementSynergy(p1.elementId, p1.loadout.grimoireElement);
      if (syn && !syn.isPureResonance) {
        this.executeSynergySkill(p1, syn.fusedSkill.style, syn.color, syn.secondaryColor, angle, sx, sy, tx, ty);
      } else {
        this.executeSkill3Signature(p1, angle, sx, sy, tx, ty);
      }
    }

    return true;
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

  private executeClassActiveSkill(
    cls: 'guerreiro' | 'atirador' | 'assassino',
    slot: 0 | 1 | 2,
    p1: CasterBall,
    c1: string,
    c2: string,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number
  ): void {
    const el = p1.elementId;
    const baseDmg = Math.max(8, Math.round(p1.scaledPrimaryDamage));
    const offKind = p1.loadout.offhandKind;

    if (cls === 'guerreiro') {
      const dual = offKind === 'espada_sec';
      if (slot === 0) {
        this.audio.playHit(true);
        this.screenShake = Math.max(this.screenShake, 0.12);
        if (dual) {
          // CORTE DUPLO CRUZADO (Duas Espadas!)
          this.spawnSlashArc(p1.x, p1.y, 54, angle - 1.25, angle + 1.25, c1, '#ffffff', 9, 0.25);
          this.spawnSlashArc(p1.x, p1.y, 48, angle + 1.25, angle - 1.25, c2, '#ffffff', 8, 0.28);
          this.applyConeSlashDamage(p1, angle, 64, 1.35, Math.round(baseDmg * 1.4), el, 115);
        } else {
          // CORTE COLOSSAL (Espada + Escudo)
          this.spawnSlashArc(p1.x, p1.y, 58, angle - 1.35, angle + 1.35, c1, '#ffffff', 10, 0.28);
          this.spawnSlashArc(p1.x, p1.y, 44, angle - 1.1, angle + 1.1, c2, '#ffffff', 5, 0.22);
          this.applyConeSlashDamage(p1, angle, 70, 1.5, Math.round(baseDmg * 1.35), el, 165);
        }
      } else if (slot === 1) {
        this.audio.playHeal();
        if (dual) {
          // INVESTIDA FURIOSA (Duas Espadas)
          this.dashWithAfterimages(p1, tx, ty, 0.78, c1);
          p1.addStatus('haste', 3.4);
          this.spawnSlashArc(p1.x, p1.y, 46, 0, Math.PI * 2, c1, '#ffffff', 7, 0.26);
          this.applyAreaDamageAround(p1.x, p1.y, 58, Math.round(baseDmg * 1.2), el, 95);
        } else {
          // MURALHA DE AÇO (Espada + Escudo)
          const sh = p1.addShield(Math.round(32 + p1.maxHp * 0.15));
          if (sh > 0) this.spawnFloat(p1.x, p1.y - 12, `+${sh} ESC`, '#73eff7');
          this.dashWithAfterimages(p1, tx, ty, 0.68, c1);
          this.spawnMagicCircle(p1.x, p1.y, 42, c1, c2, 0.5);
          this.spawnShockwave(p1.x, p1.y, 62, c1, '#ffffff');
          this.applyAreaDamageAround(p1.x, p1.y, 68, Math.round(baseDmg * 1.1), el, 170);
        }
      } else {
        this.audio.playUltimate();
        this.screenShake = Math.max(this.screenShake, 0.15);
        const bladeCount = dual ? 4 : 3;
        this.spawnSlashArc(p1.x, p1.y, 60, 0, Math.PI * 2, c1, '#ffffff', 9, 0.34);
        if (!dual) {
          const sh = p1.addShield(Math.round(28 + p1.maxHp * 0.1));
          if (sh > 0) this.spawnFloat(p1.x, p1.y - 12, `+${sh} ESC`, '#ffe07d');
          this.spawnSkyStrike(tx, ty, c2, c1, 'pillar', 36);
        } else {
          this.spawnSlashArc(p1.x, p1.y, 44, Math.PI, Math.PI * 3, c2, '#ffffff', 7, 0.3);
        }
        this.applyAreaDamageAround(p1.x, p1.y, 66, Math.round(baseDmg * 1.15), el, 125);
        for (let i = 0; i < bladeCount; i++) {
          this.orbitBlades.push({
            owner: 'p1',
            angle: (Math.PI * 2 * i) / bladeCount,
            radius: dual ? 34 : 30,
            speed: dual ? 9.2 : 6.4,
            damage: Math.max(6, Math.round(baseDmg * (dual ? 0.54 : 0.48))),
            element: el,
            color: c1,
            secondaryColor: c2,
            life: 4.6,
            maxLife: 4.6,
            hitCooldown: 0,
            style: dual ? 'sword' : 'rune',
          });
        }
      }
      return;
    }

    if (cls === 'atirador') {
      const sniper = offKind === 'luneta';
      if (slot === 0) {
        this.audio.playCast('luz');
        if (sniper) {
          // DISPARO PERFURANTE (Luneta Sniper)
          this.screenShake = Math.max(this.screenShake, 0.1);
          this.fireBeam(p1, angle, Math.round(baseDmg * 1.5), c1, '#ffffff', 7);
          this.spawnBurst(sx, sy, c1, '#ffffff', 16);
        } else {
          // SARAIVADA TRIPLA (Aljava)
          [-0.22, 0, 0.22].forEach((off) =>
            this.projectiles.push(
              new SpellProjectile({
                owner: 'p1',
                element: el,
                style: 'crystal_shard',
                x: sx,
                y: sy,
                vx: Math.cos(angle + off) * 300,
                vy: Math.sin(angle + off) * 300,
                radius: 5,
                damage: Math.round(baseDmg * 0.62),
                life: 2.0,
              })
            )
          );
        }
      } else if (slot === 1) {
        this.audio.playCast('vento');
        const perp = angle + (Math.random() < 0.5 ? Math.PI * 0.65 : -Math.PI * 0.65);
        this.dashWithAfterimages(p1, p1.x + Math.cos(perp) * 46, p1.y + Math.sin(perp) * 46, 1.0, c1);
        p1.addStatus('haste', 3.2);
        if (sniper) {
          p1.addUltCharge(18);
          this.fireBeam(p1, angle, Math.round(baseDmg * 0.9), c1, '#ffffff', 4);
        } else {
          [-0.2, 0, 0.2].forEach((off) =>
            this.projectiles.push(
              new SpellProjectile({
                owner: 'p1',
                element: el,
                style: 'crystal_shard',
                x: p1.x,
                y: p1.y,
                vx: Math.cos(angle + off) * 285,
                vy: Math.sin(angle + off) * 285,
                radius: 5,
                damage: Math.round(baseDmg * 0.52),
                life: 2.0,
              })
            )
          );
        }
      } else {
        this.audio.playUltimate();
        this.spawnMagicCircle(tx, ty, 50, c1, c2, 1.0);
        if (sniper) {
          // DISPARO ORBITAL (Luneta Sniper!)
          this.spawnSkyStrike(tx, ty, c1, c2, 'pillar', 42);
          this.applyAreaDamageAround(tx, ty, 56, Math.round(baseDmg * 1.15), el, 90);
          [-0.14, 0, 0.14].forEach((o) => this.fireBeam(p1, angle + o, Math.round(baseDmg * 0.72), c1, '#ffffff', 5));
        } else {
          // CHUVA DE 10 FLECHAS (Aljava!)
          for (let i = 0; i < 10; i++) {
            this.delayedActions.push({
              timer: i * 0.08,
              run: () => {
                if (!p1.alive) return;
                const rx = Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, tx + (Math.random() - 0.5) * 70));
                const ry = Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 16, ty + (Math.random() - 0.5) * 70));
                this.spawnSkyStrike(rx, ry, c1, c2, 'arrow', 22);
                this.spawnShockwave(rx, ry, 24, c1, '#ffffff');
                this.audio.playHit(i % 2 === 0);
                this.applyAreaDamageAround(rx, ry, 34, Math.round(baseDmg * 0.42), el, 35);
              },
            });
          }
        }
      }
      return;
    }

    // ASSASSINO (100% direcional ao longo do giro, sem teleporte teleguiado!)
    const toxic = offKind === 'veneno';
    if (slot === 0) {
      this.audio.playHit(true);
      this.dashWithAfterimages(p1, tx, ty, 0.82, c1);
      this.spawnSlashArc(p1.x, p1.y, 40, angle - 0.9, angle + 0.9, c1, '#ffffff', 8, 0.26);
      this.spawnSlashArc(p1.x, p1.y, 40, angle + Math.PI - 0.9, angle + Math.PI + 0.9, c2, '#ffffff', 8, 0.26);
      this.spawnBurst(p1.x, p1.y, c1, c2, 12);
      if (toxic) this.spawnHazard('acid', 'p1', 'veneno', p1.x, p1.y, 26, 2.6);
      this.applyAreaDamageAround(p1.x, p1.y, 48, Math.round(baseDmg * 1.4), toxic ? 'veneno' : el, 75);
    } else if (slot === 1) {
      this.audio.playHeal();
      const h = p1.heal(Math.round(p1.maxHp * (toxic ? 0.14 : 0.1)));
      if (h > 0) this.spawnFloat(p1.x, p1.y - 12, `+${h} HP`, '#56c473');
      p1.clearStatus('freeze');
      p1.clearStatus('burn');
      p1.addStatus('haste', 2.8);
      const dagCount = toxic ? 2 : 3;
      for (let i = 0; i < dagCount; i++) {
        this.orbitBlades.push({
          owner: 'p1',
          angle: (Math.PI * 2 * i) / dagCount,
          radius: 30,
          speed: 10.2,
          damage: Math.max(5, Math.round(baseDmg * 0.45)),
          element: toxic ? 'veneno' : el,
          color: c1,
          secondaryColor: c2,
          life: 4.3,
          maxLife: 4.3,
          hitCooldown: 0,
          style: 'dagger',
        });
      }
    } else {
      this.audio.playUltimate();
      for (let step = 0; step < 3; step++) {
        this.delayedActions.push({
          timer: step * 0.18,
          run: () => {
            if (!p1.alive) return;
            const dashAng = p1.aimAngle;
            const pt = this.projectPointInDirection(p1.x, p1.y, dashAng, 68);
            this.dashWithAfterimages(p1, pt.x, pt.y, 0.92, step % 2 === 0 ? c1 : c2);
            this.spawnSlashArc(p1.x, p1.y, 44, dashAng - 1.1, dashAng + 1.1, c1, '#ffffff', 9, 0.25);
            this.spawnShockwave(p1.x, p1.y, 34, c2, '#ffffff');
            if (toxic) this.spawnHazard('acid', 'p1', 'veneno', p1.x, p1.y, 26, 2.6);
            this.audio.playHit(true);
            this.screenShake = Math.max(this.screenShake, 0.1);
            const hitDmg = Math.round(baseDmg * (step === 2 ? 1.05 : 0.72));
            this.applyAreaDamageAround(p1.x, p1.y, 48, hitDmg, toxic ? 'veneno' : el, 75);
            if (step === 2) {
              this.spawnSkyStrike(p1.x, p1.y, c1, c2, 'pillar', 34);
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
    p1: CasterBall,
    dirAngle: number,
    maxDist: number,
    halfConeRad: number,
    dmg: number,
    el: ElementId,
    knockback: number
  ): void {
    for (const m of [...this.mobs]) {
      const dx = m.x - p1.x;
      const dy = m.y - p1.y;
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
        this.damageMob(m, dmg, el, true, p1);
      }
    }
    if (this.mode === 'coliseum' && this.p2 && this.p2.alive) {
      const d = Math.hypot(this.p2.x - p1.x, this.p2.y - p1.y);
      if (d <= maxDist + this.p2.radius + 14) {
        this.damageCaster(p1, this.p2, el, dmg, knockback, true);
      }
    }
  }

  private executeSkill1Offensive(
    p1: CasterBall,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number
  ): void {
    const el = p1.elementId;
    // Balanceado: ~1.12x do dano primário (complementa sem eclipsar ataques principais)
    const dmg = Math.max(6, Math.round(p1.scaledPrimaryDamage * 1.12));
    this.audio.playCast(el);

    if (el === 'fogo') {
      // Meteoro Escarlate caindo à frente na direção do giro!
      this.spawnSkyStrike(tx, ty, '#e43b44', '#feae34', 'meteor', 26);
      this.applyAreaDamageAround(tx, ty, 42, dmg, 'fogo', 65);
    } else if (el === 'agua') {
      // Lança de Maré ampla e limpa (linha reta!)
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: 'agua',
          style: 'water_wave',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 185,
          vy: Math.sin(angle) * 185,
          radius: 10,
          damage: dmg,
          life: 2.2,
          knockback: 120,
        })
      );
    } else if (el === 'terra') {
      // Pilar Tectônico à frente + Escudo de Pedra
      p1.addShield(Math.round(16 + p1.maxHp * 0.05));
      this.spawnShockwave(tx, ty, 38, '#e4a672', '#ffffff');
      this.applyAreaDamageAround(tx, ty, 46, dmg, 'terra', 90);
    } else if (el === 'vento') {
      // Arco Ciclônico esmeralda + 1 lâmina ricocheteante em linha reta
      this.spawnSlashArc(p1.x, p1.y, 46, angle - 1.0, angle + 1.0, '#63c74d', '#ffffff', 7, 0.26);
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: 'vento',
          style: 'wind_blade',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 215,
          vy: Math.sin(angle) * 215,
          radius: 6,
          damage: Math.round(dmg * 0.9),
          life: 2.2,
          bouncesLeft: 2,
        })
      );
    } else if (el === 'raio') {
      // Relâmpago Fulminante direcional (sem auto-mira!)
      this.fireDirectionalLightning(p1, angle, dmg, false);
    } else if (el === 'luz') {
      // Lança Radiante perfurante cristalina na direção do giro
      this.fireBeam(p1, angle, dmg, '#ffcd75', '#ffffff', 5);
    } else if (el === 'sombra') {
      // Foice do Vácuo: corte crescente sombrio à frente com dreno!
      this.spawnSlashArc(tx, ty, 36, angle - 1.1, angle + 1.1, '#b567d4', '#f2b8ff', 7, 0.28);
      this.applyAreaDamageAround(tx, ty, 44, dmg, 'sombra', 55);
      p1.heal(Math.max(2, Math.round(dmg * 0.22)));
    } else {
      // Dardo Corrosivo concentrado em linha reta
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: 'veneno',
          style: 'acid_glob',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 180,
          vy: Math.sin(angle) * 180,
          radius: 7,
          damage: dmg,
          life: 2.2,
        })
      );
    }
  }

  private executeSkill2Utility(p1: CasterBall, color: string): void {
    const arch = p1.loadout.archetype;
    this.audio.playHeal();
    this.spawnBurst(p1.x, p1.y, color, '#ffffff', 12);

    if (arch === 'cajado') {
      // Barreira Rúnica: escudo + pulso repulsor
      const sh = p1.addShield(Math.round(18 + p1.maxHp * 0.1));
      if (sh > 0) this.spawnFloat(p1.x, p1.y - 10, `+${sh} ESC`, '#73eff7');
      this.pushEnemiesAway(p1.x, p1.y, 75, 130);
    } else if (arch === 'grimorio') {
      // Ritmo Arcano: aceleração 3.2s + carga ult
      p1.addStatus('haste', 3.2);
      p1.addUltCharge(14);
    } else if (arch === 'cetro') {
      // Impulso Cinético: limpa debuffs + arrancada + pulso leve
      p1.clearStatus('freeze');
      p1.clearStatus('burn');
      p1.clearStatus('poison');
      p1.addStatus('haste', 2.0);
      const ang = Math.atan2(p1.vy, p1.vx);
      p1.vx = Math.cos(ang) * p1.targetSpeed * 1.45;
      p1.vy = Math.sin(ang) * p1.targetSpeed * 1.45;
    } else {
      // Relíquia — Sifão Vital: cura 12% HP + 16% Ult
      const h = p1.heal(Math.round(p1.maxHp * 0.12));
      if (h > 0) this.spawnFloat(p1.x, p1.y - 10, `+${h} HP`, '#56c473');
      p1.addUltCharge(16);
    }
  }

  private executeSynergySkill(
    p1: CasterBall,
    style: string,
    c1: string,
    c2: string,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number
  ): void {
    const el = p1.elementId;
    const dmg = Math.max(10, Math.round(p1.scaledPrimaryDamage * 1.48));
    this.audio.playUltimate();
    this.screenShake = Math.max(this.screenShake, 0.14);
    this.spawnMagicCircle(tx, ty, 42, c1, c2, 0.7);
    this.spawnShockwave(tx, ty, 44, c1, c2);
    this.spawnBurst(tx, ty, c1, c2, 22);

    if (style === 'geyser_ring') {
      this.spawnHazard('water', 'p1', el, tx, ty, 34, 3.8);
      this.applyAreaDamageAround(tx, ty, 64, Math.round(dmg * 0.72), el, 145);
      for (let i = 0; i < 6; i++) {
        const a = angle + (Math.PI * 2 * i) / 6;
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: el,
            style: i % 2 === 0 ? 'fireball' : 'water_wave',
            x: sx,
            y: sy,
            vx: Math.cos(a) * 205,
            vy: Math.sin(a) * 205,
            radius: 7,
            damage: Math.round(dmg * 0.44),
            life: 1.7,
          })
        );
      }
    } else if (style === 'magma_meteor') {
      this.spawnHazard('fire', 'p1', el, tx, ty, 38, 4.2);
      p1.addShield(Math.round(16 + p1.maxHp * 0.06));
      [-0.28, 0, 0.28].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: el,
            style: 'plasma_orb',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 215,
            vy: Math.sin(angle + o) * 215,
            radius: 9,
            damage: Math.round(dmg * 0.56),
            life: 2.1,
          })
        )
      );
    } else if (style === 'fire_tornado') {
      this.spawnHazard('gravity', 'p1', el, tx, ty, 40, 3.6);
      this.spawnHazard('fire', 'p1', el, tx, ty, 30, 3.6);
      [-0.35, -0.12, 0.12, 0.35].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: el,
            style: 'wind_blade',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 265,
            vy: Math.sin(angle + o) * 265,
            radius: 6,
            damage: Math.round(dmg * 0.45),
            life: 2.1,
            bouncesLeft: 2,
          })
        )
      );
    } else if (style === 'plasma_beam') {
      this.fireBeam(p1, angle, Math.round(dmg * 0.88), c1, '#ffffff', 7);
      this.fireBeam(p1, angle + 0.14, Math.round(dmg * 0.45), c2, '#ffffff', 4);
      this.fireBeam(p1, angle - 0.14, Math.round(dmg * 0.45), c2, '#ffffff', 4);
      this.fireDirectionalLightning(p1, angle, Math.round(dmg * 0.5), false);
    } else if (style === 'storm_deluge') {
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: el,
          style: 'water_wave',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 225,
          vy: Math.sin(angle) * 225,
          radius: 12,
          damage: Math.round(dmg * 0.65),
          life: 2.2,
          knockback: 140,
        })
      );
      for (let i = 0; i < 3; i++) {
        this.delayedActions.push({
          timer: 0.14 + i * 0.16,
          run: () => {
            if (p1.alive) {
              this.fireDirectionalLightning(p1, p1.aimAngle, Math.round(dmg * 0.5), false);
            }
          },
        });
      }
    } else if (style === 'blizzard_spiral') {
      [-0.4, -0.2, 0, 0.2, 0.4].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: 'agua',
            style: 'ice_shard',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 245,
            vy: Math.sin(angle + o) * 245,
            radius: 6,
            damage: Math.round(dmg * 0.42),
            life: 2.0,
          })
        )
      );
    } else if (style === 'crystal_prison') {
      const sh = p1.addShield(Math.round(24 + p1.maxHp * 0.1));
      if (sh > 0) this.spawnFloat(p1.x, p1.y - 12, `+${sh} ESC`, c1);
      [-0.32, -0.16, 0, 0.16, 0.32].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: el,
            style: 'crystal_shard',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 240,
            vy: Math.sin(angle + o) * 240,
            radius: 6,
            damage: Math.round(dmg * 0.42),
            life: 2.0,
          })
        )
      );
    } else if (style === 'eclipse_judgment') {
      this.spawnHazard('gravity', 'p1', 'sombra', tx, ty, 38, 3.6);
      this.fireBeam(p1, angle - 0.08, Math.round(dmg * 0.65), c1, '#ffffff', 5);
      this.fireBeam(p1, angle + 0.08, Math.round(dmg * 0.65), c2, '#ffffff', 5);
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: 'sombra',
          style: 'singularity',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 145,
          vy: Math.sin(angle) * 145,
          radius: 11,
          damage: Math.round(dmg * 0.7),
          life: 2.8,
        })
      );
    } else if (style === 'plague_vortex') {
      this.spawnHazard('gravity', 'p1', el, tx, ty, 38, 3.6);
      this.spawnHazard('acid', 'p1', 'veneno', tx, ty, 34, 4.0);
      [-0.22, 0.22].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: 'veneno',
            style: 'acid_glob',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 200,
            vy: Math.sin(angle + o) * 200,
            radius: 8,
            damage: Math.round(dmg * 0.55),
            life: 2.2,
          })
        )
      );
    } else if (style === 'magnetic_collapse') {
      this.spawnHazard('gravity', 'p1', el, tx, ty, 44, 3.2);
      this.applyAreaDamageAround(tx, ty, 66, Math.round(dmg * 0.7), el, -120);
      this.fireDirectionalLightning(p1, angle, Math.round(dmg * 0.65), false);
    } else if (style === 'abyssal_pyre') {
      this.spawnHazard('fire', 'p1', 'fogo', tx, ty, 34, 3.8);
      this.spawnHazard('void', 'p1', 'sombra', tx, ty, 36, 3.8);
      [-0.2, 0, 0.2].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: 'sombra',
            style: 'void_orb',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 185,
            vy: Math.sin(angle + o) * 185,
            radius: 8,
            damage: Math.round(dmg * 0.52),
            life: 2.5,
          })
        )
      );
    } else {
      // phoenix_nova
      const h = p1.heal(Math.round(p1.maxHp * 0.12));
      if (h > 0) this.spawnFloat(p1.x, p1.y - 12, `+${h} HP`, '#56c473');
      [-0.28, 0, 0.28].forEach((o) => this.fireBeam(p1, angle + o, Math.round(dmg * 0.58), c1, '#ffffff', 5));
    }
  }

  private executeSkill3Signature(
    p1: CasterBall,
    angle: number,
    sx: number,
    sy: number,
    tx: number,
    ty: number
  ): void {
    const el = p1.elementId;
    // Balanceado: ~1.35x dividido em controle/área (100% direcional!)
    const dmg = Math.max(8, Math.round(p1.scaledPrimaryDamage * 1.35));
    this.audio.playCast(el);
    this.screenShake = Math.max(this.screenShake, 0.1);

    if (el === 'fogo') {
      // Chama Purgatória: arco de chamas + 1 esfera solar lenta de alto impacto em linha reta
      this.spawnSlashArc(p1.x, p1.y, 50, angle - 1.2, angle + 1.2, '#feae34', '#ffffff', 8, 0.3);
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: 'fogo',
          style: 'plasma_orb',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 155,
          vy: Math.sin(angle) * 155,
          radius: 9,
          damage: dmg,
          life: 2.4,
        })
      );
    } else if (el === 'agua') {
      // Prisão Glacial: 3 lanças de gelo cadenciadas à frente na direção do giro!
      for (let i = 0; i < 3; i++) {
        this.delayedActions.push({
          timer: i * 0.22,
          run: () => {
            if (!p1.alive) return;
            const pt = this.projectPointInDirection(p1.x, p1.y, p1.aimAngle, 58 + i * 24);
            this.spawnSkyStrike(pt.x, pt.y, '#0095e9', '#73eff7', 'ice', 28);
            this.applyAreaDamageAround(pt.x, pt.y, 38, Math.round(dmg * 0.52), 'agua', 30);
            for (const m of this.mobs) {
              if (m.hp > 0 && Math.hypot(m.x - pt.x, m.y - pt.y) <= 38 + m.radius) {
                this.addMobStatus(m, 'freeze', 1.2);
              }
            }
          },
        });
      }
    } else if (el === 'terra') {
      // Égide de Cristal: 2 cristais orbitais protetores + escudo reforçado
      p1.addShield(Math.round(28 + p1.maxHp * 0.08));
      for (let i = 0; i < 2; i++) {
        this.orbitBlades.push({
          owner: 'p1',
          angle: i * Math.PI,
          radius: 30,
          speed: 5.2,
          damage: Math.max(6, Math.round(dmg * 0.44)),
          element: 'terra',
          color: '#2ce8f5',
          secondaryColor: '#e4a672',
          life: 5.0,
          maxLife: 5.0,
          hitCooldown: 0,
          style: 'rune',
        });
      }
    } else if (el === 'vento') {
      // Olho do Furacão: vórtice elegante à frente + corte aéreo
      this.spawnHazard('gravity', 'p1', 'vento', tx, ty, 30, 2.8);
      this.spawnSlashArc(tx, ty, 38, 0, Math.PI, '#7cf0a8', '#ffffff', 6, 0.28);
      this.applyAreaDamageAround(tx, ty, 46, Math.round(dmg * 0.8), 'vento', -65);
    } else if (el === 'raio') {
      // Julgamento Voltaico: 3 relâmpagos direcionais cadenciados conforme gira!
      for (let i = 0; i < 3; i++) {
        this.delayedActions.push({
          timer: i * 0.24,
          run: () => {
            if (!p1.alive) return;
            this.fireDirectionalLightning(p1, p1.aimAngle, Math.round(dmg * 0.56), true);
          },
        });
      }
    } else if (el === 'luz') {
      // Pilar Celestial descendo à frente + cura 10% HP!
      const h = p1.heal(Math.round(p1.maxHp * 0.1));
      if (h > 0) this.spawnFloat(p1.x, p1.y - 10, `+${h} HP`, '#56c473');
      this.spawnSkyStrike(tx, ty, '#ffcd75', '#ffffff', 'pillar', 34);
      this.applyAreaDamageAround(tx, ty, 48, dmg, 'luz', 50);
    } else if (el === 'sombra') {
      // Eclipse Silencioso: singularidade reta de alto impacto (sem teleguiado!)
      this.projectiles.push(
        new SpellProjectile({
          owner: 'p1',
          element: 'sombra',
          style: 'singularity',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 125,
          vy: Math.sin(angle) * 125,
          radius: 10,
          damage: dmg,
          life: 2.8,
        })
      );
    } else {
      // Poço de Esporos à frente + 2 orbes retos
      this.spawnHazard('acid', 'p1', 'veneno', tx, ty, 26, 2.8);
      [-0.18, 0.18].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: 'p1',
            element: 'veneno',
            style: 'spore_pod',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 145,
            vy: Math.sin(angle + o) * 145,
            radius: 7,
            damage: Math.round(dmg * 0.6),
            life: 2.3,
          })
        )
      );
    }
  }

  private applyAreaDamageAround(
    cx: number,
    cy: number,
    range: number,
    dmg: number,
    el: ElementId,
    kb: number
  ): void {
    if (this.mode === 'coliseum' && this.p2?.alive) {
      if (Math.hypot(this.p2.x - cx, this.p2.y - cy) <= range + this.p2.radius) {
        this.damageCaster(this.p1, this.p2, el, dmg, kb, false);
      }
    } else {
      for (const m of [...this.mobs]) {
        if (m.hp > 0 && Math.hypot(m.x - cx, m.y - cy) <= range + m.radius) {
          this.damageMob(m, dmg, el, false, this.p1);
        }
      }
    }
  }

  private pushEnemiesAway(cx: number, cy: number, range: number, force: number): void {
    if (this.mode === 'coliseum' && this.p2?.alive) {
      const dx = this.p2.x - cx;
      const dy = this.p2.y - cy;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d <= range) {
        this.p2.vx += (dx / d) * force;
        this.p2.vy += (dy / d) * force;
      }
    } else {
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
    this.showBanner(`ANDAR ${this.store.data.floor} · FARM PVE`, '#dfbe82', 1.1);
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
    const floor = this.store.data.floor;
    const hpScale = Math.pow(1.25, floor - 1);
    const dmgScale = Math.pow(1.16, floor - 1);
    const elements = ELEMENT_LIST.map((e) => e.id);
    const floorElement = elements[(floor - 1) % elements.length];

    const raceStats: Record<
      Exclude<MobKind, 'geode' | 'boss'>,
      { label: string; hp: number; radius: number; shield: number; ranged: boolean; castInt: number; goldMult: number; weaponKind: MobWeaponKind }
    > = {
      slime: { label: 'Slime Elemental', hp: 50, radius: 10, shield: 0, ranged: false, castInt: 3.4, goldMult: 0.95, weaponKind: 'spike' },
      goblin: { label: 'Goblin Saqueador', hp: 46, radius: 9, shield: 0, ranged: false, castInt: 99, goldMult: 1.05, weaponKind: 'dagger' },
      skeleton: { label: 'Esqueleto Arqueiro', hp: 44, radius: 9, shield: 0, ranged: true, castInt: 2.2, goldMult: 1.1, weaponKind: 'bow' },
      wolf: { label: 'Lobo Sombrio', hp: 48, radius: 10, shield: 0, ranged: false, castInt: 99, goldMult: 1.1, weaponKind: 'claws' },
      orc: { label: 'Orc Berserker', hp: 78, radius: 12, shield: 10, ranged: false, castInt: 99, goldMult: 1.3, weaponKind: 'axe' },
      cultist: { label: 'Cultista Arcano', hp: 52, radius: 10, shield: 12, ranged: true, castInt: 2.35, goldMult: 1.25, weaponKind: 'staff' },
      golem: { label: 'Golem Rúnico', hp: 86, radius: 13, shield: 28, ranged: false, castInt: 3.2, goldMult: 1.45, weaponKind: 'hammer' },
      demon: { label: 'Demônio Abissal', hp: 74, radius: 12, shield: 16, ranged: true, castInt: 2.1, goldMult: 1.5, weaponKind: 'trident' },
    };

    // Raças rotacionam conforme o Andar (progressão temática de RPG MMO!)
    const floorPools: Exclude<MobKind, 'geode' | 'boss'>[][] = [
      ['goblin', 'slime', 'wolf', 'skeleton'], // Andar 1, 5... (Floresta & Ruínas)
      ['skeleton', 'cultist', 'golem', 'wolf'], // Andar 2, 6... (Cripta Maldita)
      ['orc', 'goblin', 'demon', 'cultist'], // Andar 3, 7... (Fortaleza Orc & Abismo)
      ['demon', 'golem', 'orc', 'cultist', 'skeleton'], // Andar 4, 8... (Cidadela Dracônica)
    ];
    const pool = floorPools[(floor - 1) % floorPools.length];

    if (this.waveInFloor < 4) {
      // Progressivo: começa com 2-3 mobs limpos no Andar 1 e cresce gradualmente
      const count = Math.min(5, 2 + Math.floor((floor - 1 + this.waveInFloor) / 2));
      for (let i = 0; i < count; i++) {
        const kind = pool[(i + this.waveInFloor - 1) % pool.length];
        const st = raceStats[kind];
        const el = i % 3 === 0 ? elements[Math.floor(Math.random() * elements.length)] : floorElement;
        const angle = (Math.PI * 2 * i) / count;
        const spawnX = ARENA_W * 0.5 + Math.cos(angle) * 66;
        const spawnY = 74 + Math.sin(angle) * 32 + (Math.random() - 0.5) * 14;

        const launchAng = Math.random() * Math.PI * 2;
        const baseCruise =
          kind === 'wolf' ? 66 : kind === 'goblin' ? 58 : kind === 'golem' ? 40 : 50;
        const mobSpin = st.ranged ? Math.min(2.9, 5.2 / Math.max(1.5, st.castInt)) : kind === 'goblin' || kind === 'wolf' ? 2.5 : 1.9;
        // Armas dos mobs crescem conforme a dificuldade (Andar)!
        const mobWeaponScale = Number((1.0 + Math.min(0.68, (floor - 1) * 0.068)).toFixed(2));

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
          contactDamage: Math.max(6, Math.round((kind === 'orc' ? 10 : 8) * dmgScale)),
          spellDamage: st.ranged ? Math.max(7, Math.round(9 * dmgScale)) : 0,
          castTimer: Math.random() * 1.4,
          castInterval: st.castInt,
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
      const bossDefs: { arch: BossArchetype; name: string; race: string; weaponKind: MobWeaponKind }[] = [
        { arch: 'orc_king', name: `Rei Orc A${floor}`, race: 'Chefe Orc', weaponKind: 'axe' },
        { arch: 'lich', name: `Lich Supremo A${floor}`, race: 'Chefe Morto-Vivo', weaponKind: 'scythe' },
        { arch: 'demon_lord', name: `Senhor Demônio A${floor}`, race: 'Chefe Abissal', weaponKind: 'greatsword' },
        { arch: 'dragon', name: `Dragão Ancião A${floor}`, race: 'Chefe Dragão', weaponKind: 'trident' },
      ];
      const bDef = bossDefs[(floor - 1) % bossDefs.length];
      const bossHp = Math.round(230 * hpScale);
      const bossAng = Math.random() * Math.PI * 2;
      const bossWeaponScale = Number((1.2 + Math.min(0.58, (floor - 1) * 0.058)).toFixed(2));
      this.mobs.push({
        id: `boss_${nextMobId++}`,
        kind: 'boss',
        raceLabel: bDef.race,
        bossArchetype: bDef.arch,
        weaponKind: bDef.weaponKind,
        weaponScale: bossWeaponScale,
        element: floorElement,
        name: bDef.name,
        x: ARENA_W * 0.5,
        y: 66,
        vx: Math.cos(bossAng) * 56,
        vy: Math.sin(bossAng) * 56,
        radius: 17,
        hp: bossHp,
        maxHp: bossHp,
        shield: Math.round(52 * hpScale),
        maxShield: Math.round(52 * hpScale),
        contactDamage: Math.round(13 * dmgScale),
        spellDamage: Math.round(15 * dmgScale),
        castTimer: 0.5,
        castInterval: 1.65,
        aimAngle: Math.random() * Math.PI * 2,
        spinSpeed: 2.35,
        spinDir: Math.random() < 0.5 ? 1 : -1,
        castFlash: 0,
        hitFlash: 0,
        scaleX: 1,
        scaleY: 1,
        statuses: [],
        goldBase: Math.round(36 + floor * 16),
      });
      this.audio.setIntenseMode(true);
      this.spawnMagicCircle(ARENA_W * 0.5, 66, 48, '#e43b44', '#dfbe82', 0.9);
      this.showBanner(`${bDef.name.toUpperCase()}`, '#dfbe82', 1.4);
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
        if (this.skillCooldowns[i] <= 0) {
          if (this.triggerActiveSkill(i as 0 | 1 | 2)) {
            this.autoCastGap = 1.65;
            break;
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
      if (this.respawnTimer <= 0) {
        this.p1.fullRestore();
        this.p1.x = ARENA_W * 0.5;
        this.p1.y = ARENA_H - 64;
        this.spawnShockwave(this.p1.x, this.p1.y, 40, '#73eff7', '#ffffff');
        this.waveInFloor = 1;
        this.audio.setIntenseMode(false);
        this.mobs = [];
        this.projectiles = [];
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
          this.p1.heal(Math.round(this.p1.maxHp * 0.45));
          this.p1.addShield(18);
          this.waveInFloor = 1;
          this.spawnFarmWave();
          this.showBanner(`ANDAR ${res.newFloor} ALCANÇADO`, '#dfbe82', 1.3);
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
          const count = m.kind === 'boss' ? 3 : m.kind === 'demon' ? 2 : 1;
          const projStyle =
            m.kind === 'skeleton'
              ? 'crystal_shard'
              : m.kind === 'demon' || m.kind === 'boss'
              ? 'fireball'
              : 'void_orb';
          for (let k = 0; k < count; k++) {
            const spread = count === 3 ? (k - 1) * 0.24 : count === 2 ? (k === 0 ? -0.16 : 0.16) : 0;
            const ang = a + spread;
            this.projectiles.push(
              new SpellProjectile({
                owner: 'p2',
                element: m.element,
                style: projStyle,
                x: m.x + Math.cos(ang) * (m.radius + 4),
                y: m.y + Math.sin(ang) * (m.radius + 4),
                vx: Math.cos(ang) * (m.kind === 'skeleton' ? 168 : m.kind === 'boss' ? 156 : 132),
                vy: Math.sin(ang) * (m.kind === 'skeleton' ? 168 : m.kind === 'boss' ? 156 : 132),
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
    this.respawnTimer = 1.25;
    this.screenShake = 0.22;
    this.spawnShockwave(this.p1.x, this.p1.y, 44, '#e43b44', '#ffffff');
    this.showBanner('RECONJURANDO NO ANDAR', '#dfbe82', 1.2);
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
      } else if (ball.side === 'p2' && cls === 'atirador') {
        // Oponente Atirador no Coliseu dispara sua skill direcional de flechas periodicamente
        ball.castProgress += dt / 3.4;
        if (ball.castProgress >= 1.0) {
          ball.castProgress = 0;
          const a = ball.aimAngle;
          const sx = ball.x + Math.cos(a) * (ball.radius + 6);
          const sy = ball.y + Math.sin(a) * (ball.radius + 6);
          this.audio.playCast(ball.elementId);
          [-0.2, 0, 0.2].forEach((off) =>
            this.projectiles.push(
              new SpellProjectile({
                owner: 'p2',
                element: ball.elementId,
                style: 'crystal_shard',
                x: sx,
                y: sy,
                vx: Math.cos(a + off) * 235,
                vy: Math.sin(a + off) * 235,
                radius: 5,
                damage: Math.max(6, Math.round(ball.scaledPrimaryDamage * 0.58)),
                life: 2.0,
              })
            )
          );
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
  private resolveFarmWeaponPhysics(): void {
    const p1 = this.p1;
    if (!p1.alive) return;

    const p1Blades = p1.getSpinningWeaponHitboxes();
    this.deflectProjectilesWithShields(p1, p1Blades);

    const el = p1.elementId;
    const wCol = p1.loadout.weaponColor ?? '#ffe07d';
    const oCol = p1.loadout.offhandColor ?? '#73eff7';
    const heroHitCd = Math.max(0.22, 0.48 / Math.max(0.6, p1.loadout.castSpeedMult));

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
        this.bladeHitCooldowns.set(key, 0.44);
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
    const sx = caster.x + Math.cos(angle) * (caster.radius + 6);
    const sy = caster.y + Math.sin(angle) * (caster.radius + 6);

    caster.castFlash = isUlt ? 0.32 : 0.18;
    caster.triggerSquash(Math.cos(angle), Math.sin(angle), isUlt ? 0.3 : 0.16);
    this.spawnBurst(sx, sy, pal.highlight, pal.light, isUlt ? 10 : 5);

    if (isUlt) {
      caster.ultCharge = 0;
      this.audio.playUltimate();
      this.screenShake = Math.max(this.screenShake, 0.14);
      this.spawnShockwave(caster.x, caster.y, 38, pal.light, pal.mid);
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
    isUlt: boolean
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
      color: isUlt ? '#73eff7' : '#fee761',
      coreColor: '#ffffff',
      life: 0.22,
      maxLife: 0.22,
      width: isUlt ? 3 : 2,
    });
    this.audio.playCast('raio');

    const hitPad = isUlt ? 11 : 9;
    if (this.mode === 'coliseum' && this.p2) {
      const opp = caster.side === 'p1' ? this.p2 : this.p1;
      if (opp.alive && this.distPointToSegment(opp.x, opp.y, caster.x, caster.y, x2, y2) <= opp.radius + hitPad) {
        this.damageCaster(caster, opp, 'raio', damage, 65, isUlt);
      }
    } else {
      for (const m of [...this.mobs]) {
        if (m.hp > 0 && this.distPointToSegment(m.x, m.y, caster.x, caster.y, x2, y2) <= m.radius + hitPad) {
          this.damageMob(m, damage, 'raio', isUlt, caster);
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
    width: number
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
        this.damageCaster(caster, opp, 'luz', damage, 55, false);
      }
    } else {
      for (const m of [...this.mobs]) {
        if (m.hp > 0 && hitDist(m.x, m.y) <= m.radius + width + 4) {
          this.damageMob(m, damage, 'luz', false, caster);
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
          if (Math.hypot(this.p2.x - p.x, this.p2.y - p.y) <= this.p2.radius + p.radius) {
            this.onSpellHitCaster(p, this.p1, this.p2);
            this.projectiles.splice(i, 1);
            continue;
          }
        } else {
          let hit = false;
          for (const m of [...this.mobs]) {
            if (m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) <= m.radius + p.radius) {
              this.onSpellHitMob(p, m);
              hit = true;
              break;
            }
          }
          if (hit) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      } else {
        if (this.p1.alive && Math.hypot(this.p1.x - p.x, this.p1.y - p.y) <= this.p1.radius + p.radius) {
          if (this.mode === 'coliseum' && this.p2) {
            this.onSpellHitCaster(p, this.p2, this.p1);
          } else {
            const res = this.p1.takeDamage(p.damage);
            this.spawnFloat(this.p1.x, this.p1.y - 14, `-${p.damage}`, '#f6757a');
            if (res.defeated) this.handleFarmPlayerDeath();
          }
          this.projectiles.splice(i, 1);
          continue;
        }
      }
    }
  }

  private onSpellHitMob(p: SpellProjectile, mob: MobEntity): void {
    const pal = getElement(p.element).palette;
    this.spawnImpact(p.x, p.y, p.isUltimate ? 'burst' : 'hit', pal.light, pal.highlight, p.isUltimate ? 0.28 : 0.2);

    this.damageMob(mob, p.damage, p.element, p.isUltimate, this.p1);

    if (p.style === 'fireball' || p.style === 'plasma_orb') {
      this.addMobStatus(mob, 'burn', 2.4);
      this.spawnHazard('fire', 'p1', 'fogo', mob.x, mob.y, 24, 2.8);
    } else if (p.style === 'ice_shard') {
      this.addMobStatus(mob, 'freeze', 1.4);
    } else if (p.style === 'acid_glob' || p.style === 'spore_pod') {
      this.addMobStatus(mob, 'poison', 2.6);
      this.spawnHazard('acid', 'p1', 'veneno', mob.x, mob.y, 24, 3.0);
    } else if (p.style === 'singularity') {
      this.spawnShockwave(p.x, p.y, 50, '#d16ba5', '#4a235a');
      for (const other of [...this.mobs]) {
        if (other.id !== mob.id && Math.hypot(other.x - p.x, other.y - p.y) < 58) {
          this.damageMob(other, Math.round(p.damage * 0.7), 'sombra', true, this.p1);
        }
      }
    }
  }

  private addMobStatus(mob: MobEntity, kind: MobEntity['statuses'][number]['kind'], dur: number): void {
    const ex = mob.statuses.find((s) => s.kind === kind);
    if (ex) ex.duration = Math.max(ex.duration, dur);
    else mob.statuses.push({ kind, duration: dur, tickTimer: 0.65, stacks: 1 });
  }

  private damageMob(mob: MobEntity, rawDmg: number, el: ElementId, isUlt: boolean, caster?: CasterBall): void {
    if (mob.hp <= 0) return;
    const counter = evaluateCounter(el, mob.element);
    const isCrit = caster ? Math.random() < caster.loadout.critChance : false;
    const dmg = Math.max(1, Math.round(rawDmg * counter.multiplier * (isCrit ? 1.55 : 1.0)));

    let rem = dmg;
    if (!counter.ignoreShield && mob.shield > 0) {
      const sh = Math.min(mob.shield, rem);
      mob.shield -= sh;
      rem -= sh;
    }
    mob.hp -= rem;
    mob.hitFlash = 0.14;
    mob.scaleX = 1.24;
    mob.scaleY = 0.78;

    if (caster && caster.loadout.lifesteal > 0) {
      caster.heal(Math.max(1, Math.round(dmg * caster.loadout.lifesteal)));
    }

    this.audio.playHit(isCrit || isUlt);
    if (isCrit) {
      this.spawnImpact(mob.x, mob.y, 'crit', '#fee761', '#ffffff', 0.24);
    }
    this.spawnFloat(mob.x, mob.y - mob.radius - 4, isCrit ? `${dmg}!` : `-${dmg}`, isCrit ? '#fee761' : '#ffffff', isCrit || isUlt);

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
      this.applyAreaDamageAround(tx, ty, 44, procDmg, caster.elementId, 45);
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
      this.applyAreaDamageAround(caster.x, caster.y, 48, Math.round(procDmg * 0.7), caster.elementId, 40);
    }
  }

  private onMobKilled(mob: MobEntity): void {
    this.mobs = this.mobs.filter((m) => m.id !== mob.id);
    const pal = getElement(mob.element).palette;
    this.spawnShockwave(mob.x, mob.y, mob.kind === 'boss' ? 48 : 26, pal.light, '#ffffff');
    this.spawnBurst(mob.x, mob.y, '#fee761', pal.light, mob.kind === 'boss' ? 24 : 11);
    this.p1.addUltCharge(10);

    if (mob.isGemMob) {
      const dust = 5 + Math.floor(Math.random() * 5);
      this.store.addGemDust(dust);
      this.gemMineDustEarned += dust;
      this.spawnFloat(mob.x, mob.y - 14, `+${dust} FRAG`, '#73eff7', true);
      if (Math.random() < 0.26) {
        const gem = this.store.grantRandomGem();
        this.gemMineGemsDropped += 1;
        this.spawnFloat(mob.x, mob.y - 24, 'GEMA!', '#fee761', true);
        this.callbacks.onLootNotify?.(`Gema obtida: ${gem.kind.toUpperCase()}!`);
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
    }

    if (Math.random() < (mob.kind === 'boss' ? 1.0 : 0.18)) {
      this.store.addGemDust(mob.kind === 'boss' ? 10 : 2);
    }
  }

  private onSpellHitCaster(p: SpellProjectile, attacker: CasterBall, target: CasterBall): void {
    const pal = getElement(p.element).palette;
    this.spawnImpact(p.x, p.y, p.isUltimate ? 'burst' : 'hit', pal.light, pal.highlight, p.isUltimate ? 0.28 : 0.2);
    this.damageCaster(attacker, target, p.element, p.damage, p.knockback, p.isUltimate);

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
    isUlt: boolean
  ): void {
    const counter = evaluateCounter(el, target.elementId, target.hasStatus('wet'));
    const isCrit = Math.random() < attacker.loadout.critChance;
    const dmg = Math.max(1, Math.round(rawDmg * counter.multiplier * (isCrit ? 1.5 : 1.0)));
    const res = target.takeDamage(dmg, counter.ignoreShield);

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
    target.triggerSquash(dx / dist, dy / dist, isUlt || isCrit ? 0.3 : 0.2);

    this.audio.playHit(isCrit || isUlt || counter.multiplier >= 1.35);
    if (isUlt || isCrit) {
      this.hitStopTimer = 0.036;
      this.screenShake = Math.max(this.screenShake, 0.15);
    }

    this.spawnFloat(
      target.x,
      target.y - 16,
      isCrit ? `CRIT -${dmg}!` : `-${dmg}`,
      isCrit || counter.multiplier >= 1.35 ? '#fee761' : '#ffffff',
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
      if (b.life <= 0 || !this.p1?.alive) {
        this.orbitBlades.splice(i, 1);
        continue;
      }
      if (b.hitCooldown <= 0) {
        const bx = this.p1.x + Math.cos(b.angle) * b.radius;
        const by = this.p1.y + Math.sin(b.angle) * b.radius;
        for (const m of [...this.mobs]) {
          if (Math.hypot(m.x - bx, m.y - by) <= m.radius + 11) {
            b.hitCooldown = 0.24;
            this.spawnBurst(bx, by, b.color, '#ffffff', 6);
            this.damageMob(m, b.damage, b.element, false, this.p1);
            break;
          }
        }
        if (this.mode === 'coliseum' && this.p2 && this.p2.alive && b.hitCooldown <= 0) {
          if (Math.hypot(this.p2.x - bx, this.p2.y - by) <= this.p2.radius + 11) {
            b.hitCooldown = 0.28;
            this.spawnBurst(bx, by, b.color, '#ffffff', 6);
            this.damageCaster(this.p1, this.p2, b.element, b.damage, 45, false);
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
