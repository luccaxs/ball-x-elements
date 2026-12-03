import {
  BeamFX,
  CombatLoadout,
  ElementId,
  FloatingNumber,
  GroundHazard,
  LightningBoltFX,
  LiveMode,
  MobEntity,
  MobKind,
  PixelParticle,
  ShockwaveRing,
  Side,
} from './types';
import { CasterBall } from './CasterBall';
import { ELEMENT_LIST, getElement } from './ElementData';
import { evaluateCounter } from './ElementMatrix';
import { SpellProjectile } from './SpellSystem';
import { ProgressStore } from './ProgressStore';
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
  onColiseumFinish?: (winner: Side, ranked: boolean) => void;
  onGemMineFinish?: (dustEarned: number, gemsDropped: number) => void;
  onLootNotify?: (text: string) => void;
}

/**
 * Motor Unificado em Tempo Real:
 * - 'farm': Farm PvE infinito rodando desde a abertura contra ondas de mobs e chefes
 * - 'gem_mine': Corrida de 20s na Mina de Gemas contra geodos cristalinos
 * - 'coliseum': Duelo 1x1 intenso na arena do Coliseu
 */
export class GameEngine {
  public mode: LiveMode = 'farm';
  public p1!: CasterBall;
  public p2: CasterBall | null = null; // Ativo apenas no Coliseu 1x1
  public mobs: MobEntity[] = [];

  public projectiles: SpellProjectile[] = [];
  public hazards: GroundHazard[] = [];
  public particles: PixelParticle[] = [];
  public shockwaves: ShockwaveRing[] = [];
  public lightningBolts: LightningBoltFX[] = [];
  public beams: BeamFX[] = [];
  public floatingNumbers: FloatingNumber[] = [];

  public waveInFloor = 1; // 1..3 mobs, 4 = Chefe do Andar!
  public waveTransitionTimer = 0;
  public respawnTimer = 0;

  // Mina de Gemas
  public gemMineTimer = 0;
  public gemMineSpawnTimer = 0;
  public gemMineDustEarned = 0;
  public gemMineGemsDropped = 0;

  // Coliseu 1x1
  public coliseumRanked = true;
  public coliseumWinner: Side | null = null;
  public coliseumElapsed = 0;

  public speedMultiplier = 1.0;
  public hitStopTimer = 0;
  public screenShake = 0;
  public koSlowMoTimer = 0;

  public bannerText = '';
  public bannerColor = '#ffcd75';
  public bannerTimer = 0;

  private delayedActions: DelayedAction[] = [];

  constructor(
    public readonly store: ProgressStore,
    public readonly audio: PixelAudio,
    private readonly callbacks: EngineCallbacks = {}
  ) {
    this.startInfiniteFarm();
  }

  public syncLiveBuild(): void {
    if (!this.p1) return;
    const loadout = this.store.computePlayerLoadout();
    const prevEl = this.p1.elementId;
    this.p1.applyLiveLoadout(loadout);
    const pal = this.p1.element.palette;
    this.spawnShockwave(this.p1.x, this.p1.y, 34, pal.light, '#ffffff');
    this.spawnBurst(this.p1.x, this.p1.y, pal.highlight, pal.light, 12);
    if (prevEl !== loadout.elementId) {
      this.spawnFloat(this.p1.x, this.p1.y - 20, this.p1.element.shortName + '!', pal.light, true);
    }
  }

  // === MODOS DE JOGO ===

  public startInfiniteFarm(): void {
    this.mode = 'farm';
    this.audio.setIntenseMode(false);
    this.clearArenaObjects();
    this.p2 = null;
    this.coliseumWinner = null;
    this.waveInFloor = 1;
    this.respawnTimer = 0;

    this.p1 = new CasterBall({
      side: 'p1',
      loadout: this.store.computePlayerLoadout(),
      x: ARENA_W * 0.5,
      y: ARENA_H - 68,
    });

    this.spawnFarmWave();
    this.showBanner(`ANDAR ${this.store.data.floor} • FARM INFINITO`, '#73eff7', 1.1);
  }

  public startGemMine(): void {
    this.mode = 'gem_mine';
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
    this.showBanner('💎 MINA DE GEMAS (20s)!', '#73eff7', 1.2);
  }

  public startColiseum(rivalElement: ElementId, ranked: boolean): void {
    this.mode = 'coliseum';
    this.audio.setIntenseMode(true);
    this.clearArenaObjects();
    this.coliseumRanked = ranked;
    this.coliseumWinner = null;
    this.coliseumElapsed = 0;

    const p1Loadout = this.store.computePlayerLoadout();
    const p2Loadout = this.store.buildColiseumGladiator(rivalElement, ranked);

    this.p1 = new CasterBall({
      side: 'p1',
      loadout: p1Loadout,
      x: ARENA_W * 0.5,
      y: ARENA_H - 58,
    });
    this.p2 = new CasterBall({
      side: 'p2',
      loadout: p2Loadout,
      x: ARENA_W * 0.5,
      y: 58,
    });

    this.showBanner(
      ranked ? `COLISEU • RANK ${this.store.data.coliseumRank}` : 'COLISEU 1x1!',
      '#ffcd75',
      1.1
    );
  }

  private clearArenaObjects(): void {
    this.mobs = [];
    this.projectiles = [];
    this.hazards = [];
    this.particles = [];
    this.shockwaves = [];
    this.lightningBolts = [];
    this.beams = [];
    this.floatingNumbers = [];
    this.delayedActions = [];
    this.hitStopTimer = 0;
    this.koSlowMoTimer = 0;
  }

  // === GERAÇÃO DE ONDAS E MOBS INFINITOS ===

  private spawnFarmWave(): void {
    const floor = this.store.data.floor;
    const scale = Math.pow(1.17, floor - 1);
    const elements = ELEMENT_LIST.map((e) => e.id);
    const floorElement = elements[(floor - 1) % elements.length];

    if (this.waveInFloor < 4) {
      // Ondas 1 a 3: múltiplos mobs simultâneos (3 a 6 inimigos!)
      const count = Math.min(6, 3 + Math.floor((floor + this.waveInFloor) / 2));
      for (let i = 0; i < count; i++) {
        const kind: MobKind =
          i === 0 && this.waveInFloor >= 2
            ? 'golem'
            : i % 2 === 0
            ? 'slime'
            : 'wisp';
        const el = i % 3 === 0 ? elements[Math.floor(Math.random() * elements.length)] : floorElement;
        const radius = kind === 'golem' ? 12 : kind === 'wisp' ? 8 : 10;
        const baseHp = kind === 'golem' ? 58 : kind === 'wisp' ? 32 : 42;
        const angle = (Math.PI * 2 * i) / count;
        const spawnX = ARENA_W * 0.5 + Math.cos(angle) * 62;
        const spawnY = 74 + Math.sin(angle) * 32 + (Math.random() - 0.5) * 16;

        this.mobs.push({
          id: `mob_${nextMobId++}`,
          kind,
          element: el,
          name: kind === 'golem' ? 'Golem' : kind === 'wisp' ? 'Fogo-Fátuo' : 'Slime',
          x: Math.max(BOUNDS.left + 16, Math.min(BOUNDS.right - 16, spawnX)),
          y: Math.max(BOUNDS.top + 16, Math.min(BOUNDS.bottom - 95, spawnY)),
          vx: (Math.random() - 0.5) * 85,
          vy: (Math.random() - 0.5) * 85,
          radius,
          hp: Math.round(baseHp * scale),
          maxHp: Math.round(baseHp * scale),
          shield: kind === 'golem' ? Math.round(14 * scale) : 0,
          maxShield: kind === 'golem' ? Math.round(14 * scale) : 0,
          contactDamage: Math.max(4, Math.round(6 * Math.pow(1.12, floor - 1))),
          spellDamage: Math.max(5, Math.round(7 * Math.pow(1.12, floor - 1))),
          castTimer: Math.random() * 1.6,
          castInterval: kind === 'wisp' ? 2.5 : 3.2,
          hitFlash: 0,
          scaleX: 1,
          scaleY: 1,
          statuses: [],
          goldValue: Math.round((8 + floor * 3) * (kind === 'golem' ? 1.4 : 1.0)),
          xpValue: Math.round((10 + floor * 4) * (kind === 'golem' ? 1.5 : 1.0)),
        });
      }
    } else {
      // Onda 4: CHEFE DO ANDAR!
      const bossHp = Math.round(165 * scale);
      this.mobs.push({
        id: `boss_${nextMobId++}`,
        kind: 'boss',
        element: floorElement,
        name: `Guardião A${floor}`,
        x: ARENA_W * 0.5,
        y: 66,
        vx: (Math.random() < 0.5 ? -1 : 1) * 95,
        vy: 60,
        radius: 17,
        hp: bossHp,
        maxHp: bossHp,
        shield: Math.round(35 * scale),
        maxShield: Math.round(35 * scale),
        contactDamage: Math.round(10 * Math.pow(1.12, floor - 1)),
        spellDamage: Math.round(12 * Math.pow(1.13, floor - 1)),
        castTimer: 0.6,
        castInterval: 1.85,
        hitFlash: 0,
        scaleX: 1,
        scaleY: 1,
        statuses: [],
        goldValue: Math.round(40 + floor * 18),
        xpValue: Math.round(52 + floor * 22),
      });
      this.audio.setIntenseMode(true);
      this.showBanner(`CHEFE DO ANDAR ${floor}`, '#dfbe82', 1.3);
    }
  }

  private spawnGeodeMob(): void {
    const floor = this.store.data.maxFloor;
    const hp = Math.round(34 * Math.pow(1.12, floor - 1));
    const elPool: ElementId[] = ['terra', 'agua', 'luz', 'raio', 'sombra'];
    const el = elPool[Math.floor(Math.random() * elPool.length)];
    this.mobs.push({
      id: `geo_${nextMobId++}`,
      kind: 'geode',
      element: el,
      name: 'Geodo',
      x: BOUNDS.left + 22 + Math.random() * (BOUNDS.right - BOUNDS.left - 44),
      y: BOUNDS.top + 22 + Math.random() * 140,
      vx: (Math.random() - 0.5) * 75,
      vy: (Math.random() - 0.5) * 75,
      radius: 10,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      contactDamage: 2,
      spellDamage: 0,
      castTimer: 99,
      castInterval: 99,
      hitFlash: 0,
      scaleX: 1,
      scaleY: 1,
      statuses: [],
      goldValue: 6 + floor * 2,
      xpValue: 8 + floor * 3,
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

    // Farm Infinito ou Mina de Gemas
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
        this.showBanner(`💎 +${dust} FRAG. | +${gems} GEMAS!`, '#73eff7', 1.6);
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
        this.mobs = [];
        this.projectiles = [];
        this.spawnFarmWave();
      }
      return;
    }

    if (this.mode === 'farm' && this.mobs.length === 0) {
      this.waveTransitionTimer += dt;
      if (this.waveTransitionTimer >= 0.45) {
        this.waveTransitionTimer = 0;
        if (this.waveInFloor < 4) {
          this.waveInFloor += 1;
          this.spawnFarmWave();
        } else {
          // Andar completo! Avança infinito!
          const res = this.store.advanceInfiniteFloor();
          this.p1.heal(Math.round(this.p1.maxHp * 0.45));
          this.p1.addShield(20);
          this.waveInFloor = 1;
          this.spawnFarmWave();
          this.showBanner(`▲ ANDAR ${res.newFloor}! +1⭐ SKILL`, '#ffcd75', 1.3);
          if (res.droppedItem) {
            this.callbacks.onLootNotify?.(`Drop do Chefe: ${res.droppedItem.icon} ${res.droppedItem.name}!`);
          }
        }
      }
    }

    const sub = dt / 2;
    this.stepFarm(sub);
    this.stepFarm(sub);
  }

  // === PASSO FÍSICO: FARM INFINITO & MINA DE GEMAS ===

  private stepFarm(dt: number): void {
    const p1 = this.p1;
    if (!p1.alive) return;

    p1.updateVisualTimers(dt);
    this.updateCasterMovement(p1, dt);

    // Mira sempre no inimigo mais próximo
    const nearest = this.findNearestMob(p1.x, p1.y);
    if (nearest) {
      p1.aimAngle = Math.atan2(nearest.y - p1.y, nearest.x - p1.x);
      p1.castProgress += dt / p1.effectiveCastInterval;
      p1.addUltCharge(dt * 8.5);
      if (p1.castProgress >= 1.0) {
        p1.castProgress = 0;
        this.castPlayerSpellAtTarget(p1, nearest.x, nearest.y, nearest);
      }
    }

    // Atualiza Mobs
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      m.scaleX += (1 - m.scaleX) * Math.min(1, dt * 12);
      m.scaleY += (1 - m.scaleY) * Math.min(1, dt * 12);

      // Status DoT nos mobs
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
        // Movimento dinâmico suave (persegue levemente no farm ou quica na mina)
        const dx = p1.x - m.x;
        const dy = p1.y - m.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const pull = m.kind === 'geode' ? -18 : m.kind === 'boss' ? 42 : 34;
        m.vx += (dx / d) * pull * dt;
        m.vy += (dy / d) * pull * dt;

        const maxSpd = m.kind === 'wisp' ? 112 : m.kind === 'boss' ? 105 : 88;
        const spd = Math.hypot(m.vx, m.vy);
        if (spd > maxSpd) {
          m.vx = (m.vx / spd) * maxSpd;
          m.vy = (m.vy / spd) * maxSpd;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }

      // Paredes dos mobs
      if (m.x - m.radius < BOUNDS.left) {
        m.x = BOUNDS.left + m.radius;
        m.vx = Math.abs(m.vx);
      } else if (m.x + m.radius > BOUNDS.right) {
        m.x = BOUNDS.right - m.radius;
        m.vx = -Math.abs(m.vx);
      }
      if (m.y - m.radius < BOUNDS.top) {
        m.y = BOUNDS.top + m.radius;
        m.vy = Math.abs(m.vy);
      } else if (m.y + m.radius > BOUNDS.bottom) {
        m.y = BOUNDS.bottom - m.radius;
        m.vy = -Math.abs(m.vy);
      }

      // Colisão física Mob vs Jogador
      const cdx = m.x - p1.x;
      const cdy = m.y - p1.y;
      const cdist = Math.hypot(cdx, cdy);
      const minD = m.radius + p1.radius;
      if (cdist < minD && cdist > 0.001) {
        const nx = cdx / cdist;
        const ny = cdy / cdist;
        const ov = minD - cdist;
        m.x += nx * ov * 0.7;
        m.y += ny * ov * 0.7;
        p1.x -= nx * ov * 0.3;
        p1.y -= ny * ov * 0.3;
        m.vx += nx * 95;
        m.vy += ny * 95;
        p1.vx -= nx * 55;
        p1.vy -= ny * 55;
        p1.triggerSquash(nx, ny, 0.22);
        this.audio.playBounce();

        // Troca de dano de contato
        const res = p1.takeDamage(m.contactDamage);
        this.damageMob(m, Math.max(4, Math.round(p1.scaledPrimaryDamage * 0.35)), p1.elementId, false);
        if (res.defeated) {
          this.handleFarmPlayerDeath();
          return;
        }
      }

      // Disparo de projéteis de Wisps/Chefes contra o jogador
      if (m.spellDamage > 0 && !frozen) {
        m.castTimer += dt;
        if (m.castTimer >= m.castInterval) {
          m.castTimer = 0;
          const a = Math.atan2(p1.y - m.y, p1.x - m.x);
          const count = m.kind === 'boss' ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const ang = a + (count === 2 ? (k === 0 ? -0.16 : 0.16) : 0);
            this.projectiles.push(
              new SpellProjectile({
                owner: 'p2',
                element: m.element,
                style: m.kind === 'boss' ? 'fireball' : 'void_orb',
                x: m.x + Math.cos(ang) * (m.radius + 4),
                y: m.y + Math.sin(ang) * (m.radius + 4),
                vx: Math.cos(ang) * (m.kind === 'boss' ? 148 : 122),
                vy: Math.sin(ang) * (m.kind === 'boss' ? 148 : 122),
                radius: m.kind === 'boss' ? 6 : 5,
                damage: m.spellDamage,
                life: 2.3,
              })
            );
          }
        }
      }
    }

    this.updateHazardsInFarm(dt);
    this.updateProjectilesUnified(dt);
  }

  private handleFarmPlayerDeath(): void {
    this.respawnTimer = 1.25;
    this.screenShake = 0.22;
    this.spawnShockwave(this.p1.x, this.p1.y, 44, '#e43b44', '#ffffff');
    this.showBanner('RECONJURANDO NO ANDAR...', '#feae34', 1.2);
  }

  private findNearestMob(x: number, y: number): MobEntity | null {
    let best: MobEntity | null = null;
    let bestD = Infinity;
    for (const m of this.mobs) {
      if (m.hp <= 0) continue;
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  // === PASSO FÍSICO: COLISEU 1x1 ===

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
      const opp = ball.side === 'p1' ? p2 : p1;
      ball.aimAngle = Math.atan2(opp.y - ball.y, opp.x - ball.x);
      ball.castProgress += dt / ball.effectiveCastInterval;
      ball.addUltCharge(dt * 8.0);
      if (ball.castProgress >= 1.0) {
        ball.castProgress = 0;
        this.castPlayerSpellAtTarget(ball, opp.x, opp.y, undefined, opp);
        if (this.coliseumWinner) return;
      }
    }

    // Colisão direta P1 vs P2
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
      p1.triggerSquash(nx, ny, 0.28);
      p2.triggerSquash(nx, ny, 0.28);
      this.audio.playSpellClash();
      this.spawnShockwave((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, 22, '#ffcd75', '#ffffff');
    }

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
    this.showBanner(winner === 'p1' ? '🏆 VITÓRIA NO COLISEU!' : '💀 DERROTA NO COLISEU', '#ffcd75', 2.0);
    this.callbacks.onColiseumFinish?.(winner, this.coliseumRanked);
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
      const isUpgradedGlow = ball.loadout.weaponUpgrade >= 6;
      this.particles.push({
        x: ball.x + (Math.random() - 0.5) * 8,
        y: ball.y + (Math.random() - 0.5) * 8,
        vx: -ball.vx * 0.12,
        vy: -ball.vy * 0.12,
        color: isUpgradedGlow && Math.random() < 0.35 ? '#fee761' : ball.element.palette.light,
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

  private castPlayerSpellAtTarget(
    caster: CasterBall,
    tx: number,
    ty: number,
    mobTarget?: MobEntity,
    casterTarget?: CasterBall
  ): void {
    const isUlt = caster.isUltReady;
    const angle = Math.atan2(ty - caster.y, tx - caster.x);
    const pal = caster.element.palette;
    const sx = caster.x + Math.cos(angle) * (caster.radius + 6);
    const sy = caster.y + Math.sin(angle) * (caster.radius + 6);

    caster.castFlash = isUlt ? 0.32 : 0.18;
    caster.triggerSquash(Math.cos(angle), Math.sin(angle), isUlt ? 0.3 : 0.16);
    this.spawnBurst(sx, sy, pal.highlight, pal.light, isUlt ? 14 : 6);

    if (isUlt) {
      caster.ultCharge = 0;
      this.audio.playUltimate();
      this.screenShake = Math.max(this.screenShake, 0.16);
      this.spawnShockwave(caster.x, caster.y, 40, pal.light, pal.mid);
      this.castUlt(caster, angle, sx, sy, mobTarget, casterTarget);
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
      this.strikeLightning(caster, tx, ty, dmg, false, mobTarget, casterTarget);
      if (extra > 0) {
        const second = this.mobs.find((m) => m.id !== mobTarget?.id && m.hp > 0) ?? mobTarget;
        this.delayedActions.push({
          timer: 0.11,
          run: () => {
            if (!caster.alive) return;
            const rx = second ? second.x : casterTarget ? casterTarget.x : tx;
            const ry = second ? second.y : casterTarget ? casterTarget.y : ty;
            this.strikeLightning(caster, rx, ry, Math.round(dmg * 0.78), false, second, casterTarget);
          },
        });
      }
      return;
    }

    if (el === 'luz') {
      caster.addStatus('haste', 1.8);
      for (const a of angles) {
        this.fireBeam(caster, a, dmg, '#ffcd75', '#ffffff', 4);
      }
      return;
    }

    if (el === 'terra') {
      caster.addShield(10);
    }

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
      sombra: 155,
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
          homingStrength: el === 'sombra' ? 3.1 : 0,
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
    sy: number,
    mobTarget?: MobEntity,
    casterTarget?: CasterBall
  ): void {
    const dmg = caster.scaledUltDamage;
    const el = caster.elementId;

    if (el === 'fogo') {
      [-0.3, 0, 0.3].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: 'fogo',
            style: 'plasma_orb',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 210,
            vy: Math.sin(angle + o) * 210,
            radius: 9,
            damage: Math.round(dmg * 0.8),
            life: 2.3,
            isUltimate: true,
          })
        )
      );
    } else if (el === 'agua') {
      [-0.45, -0.22, 0, 0.22, 0.45].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: 'agua',
            style: 'ice_shard',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 235,
            vy: Math.sin(angle + o) * 235,
            radius: 6,
            damage: Math.round(dmg * 0.7),
            life: 2.2,
            isUltimate: true,
          })
        )
      );
    } else if (el === 'terra') {
      caster.addShield(34);
      for (let i = 0; i < 6; i++) {
        const a = angle + (i - 2.5) * 0.34;
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: 'terra',
            style: 'crystal_shard',
            x: caster.x + Math.cos(a) * 18,
            y: caster.y + Math.sin(a) * 18,
            vx: Math.cos(a) * 200,
            vy: Math.sin(a) * 200,
            radius: 7,
            damage: Math.round(dmg * 0.72),
            life: 2.2,
            bouncesLeft: 1,
            isUltimate: true,
          })
        );
      }
    } else if (el === 'vento') {
      const gx = mobTarget ? mobTarget.x : casterTarget ? casterTarget.x : ARENA_W * 0.5;
      const gy = mobTarget ? mobTarget.y : casterTarget ? casterTarget.y : ARENA_H * 0.4;
      this.spawnHazard('gravity', caster.side, 'vento', gx, gy, 48, 3.6);
      [-0.36, -0.12, 0.12, 0.36].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: 'vento',
            style: 'wind_blade',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 260,
            vy: Math.sin(angle + o) * 260,
            radius: 6,
            damage: Math.round(dmg * 0.65),
            life: 2.5,
            bouncesLeft: 2,
            isUltimate: true,
          })
        )
      );
    } else if (el === 'raio') {
      for (let b = 0; b < 3; b++) {
        this.delayedActions.push({
          timer: b * 0.16,
          run: () => {
            if (!caster.alive) return;
            const m = this.findNearestMob(caster.x, caster.y);
            const tx = m ? m.x : casterTarget ? casterTarget.x : ARENA_W * 0.5;
            const ty = m ? m.y : casterTarget ? casterTarget.y : 60;
            this.strikeLightning(caster, tx, ty, Math.round(dmg * 0.8), true, m ?? undefined, casterTarget);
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
        new SpellProjectile({
          owner: caster.side,
          element: 'sombra',
          style: 'singularity',
          x: sx,
          y: sy,
          vx: Math.cos(angle) * 115,
          vy: Math.sin(angle) * 115,
          radius: 11,
          damage: dmg,
          life: 3.0,
          homingStrength: 3.6,
          isUltimate: true,
        })
      );
    } else if (el === 'veneno') {
      const h = caster.heal(Math.round(28 * caster.loadout.damageMult));
      if (h > 0) this.spawnFloat(caster.x, caster.y - 20, `+${h} HP`, '#63c74d', true);
      [-0.32, 0, 0.32].forEach((o) =>
        this.projectiles.push(
          new SpellProjectile({
            owner: caster.side,
            element: 'veneno',
            style: 'spore_pod',
            x: sx,
            y: sy,
            vx: Math.cos(angle + o) * 170,
            vy: Math.sin(angle + o) * 170,
            radius: 8,
            damage: Math.round(dmg * 0.72),
            life: 2.3,
            isUltimate: true,
          })
        )
      );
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
    this.lightningBolts.push({
      points: pts,
      color: isUlt ? '#73eff7' : '#fee761',
      coreColor: '#ffffff',
      life: 0.22,
      maxLife: 0.22,
      width: isUlt ? 3 : 2,
    });
    this.audio.playCast('raio');

    if (mobTarget && mobTarget.hp > 0) {
      this.damageMob(mobTarget, damage, 'raio', isUlt, caster);
    } else if (casterTarget && casterTarget.alive) {
      this.damageCaster(caster, casterTarget, 'raio', damage, 65, isUlt);
    }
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

      if (p.homingStrength > 0) {
        const targetPos =
          p.owner === 'p1'
            ? this.mode === 'coliseum' && this.p2
              ? this.p2
              : this.findNearestMob(p.x, p.y)
            : this.p1;
        if (targetPos) {
          const desired = Math.atan2(targetPos.y - p.y, targetPos.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextA = cur + diff * Math.min(1, p.homingStrength * dt);
          const spd = Math.hypot(p.vx, p.vy);
          p.vx = Math.cos(nextA) * spd;
          p.vy = Math.sin(nextA) * spd;
        }
      }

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
        if (p.bouncesLeft > 0) {
          p.bouncesLeft -= 1;
        } else {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      // Colisão com alvos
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
    this.spawnShockwave(p.x, p.y, p.isUltimate ? 32 : 20, pal.light, pal.mid);
    this.spawnBurst(p.x, p.y, pal.highlight, pal.mid, p.isUltimate ? 14 : 8);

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

  private damageMob(
    mob: MobEntity,
    rawDmg: number,
    el: ElementId,
    isUlt: boolean,
    caster?: CasterBall
  ): void {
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
    this.spawnFloat(
      mob.x,
      mob.y - mob.radius - 4,
      isCrit ? `${dmg}!` : `-${dmg}`,
      isCrit ? '#fee761' : '#ffffff',
      isCrit || isUlt
    );

    if (mob.hp <= 0) {
      this.onMobKilled(mob);
    }
  }

  private onMobKilled(mob: MobEntity): void {
    this.mobs = this.mobs.filter((m) => m.id !== mob.id);
    const pal = getElement(mob.element).palette;
    this.spawnShockwave(mob.x, mob.y, mob.kind === 'boss' ? 48 : 26, pal.light, '#ffffff');
    this.spawnBurst(mob.x, mob.y, '#fee761', pal.light, mob.kind === 'boss' ? 24 : 11);

    const reward = this.store.addFarmReward(mob.goldValue, mob.xpValue);
    this.spawnFloat(mob.x, mob.y - 6, `+${reward.gold}🪙`, '#dfbe82');
    this.p1.addUltCharge(10);

    if (reward.leveledUp) {
      this.audio.playUltimate();
      this.p1.applyLiveLoadout(this.store.computePlayerLoadout());
      this.p1.fullRestore();
      this.spawnShockwave(this.p1.x, this.p1.y, 48, '#dfbe82', '#ffffff');
      this.showBanner(`NÍVEL ${reward.newLevel} ALCANÇADO`, '#dfbe82', 1.4);
      this.callbacks.onLootNotify?.(`Subiu para Nível ${reward.newLevel}! +1 Ponto de Habilidade`);
    }

    if (mob.isGemMob) {
      const dust = 5 + Math.floor(Math.random() * 5);
      this.store.addGemDust(dust);
      this.gemMineDustEarned += dust;
      this.spawnFloat(mob.x, mob.y - 16, `+${dust}💎`, '#73eff7', true);
      if (Math.random() < 0.24) {
        const gem = this.store.grantRandomGem();
        this.gemMineGemsDropped += 1;
        this.spawnFloat(mob.x, mob.y - 26, 'GEMA!', '#fee761', true);
        this.callbacks.onLootNotify?.(`Gema encontrada na Mina (${gem.kind.toUpperCase()})!`);
      }
    } else {
      // Chance de dropar fragmentos de gema ou equipamento dos mobs comuns
      if (Math.random() < (mob.kind === 'boss' ? 1.0 : 0.22)) {
        const dust = mob.kind === 'boss' ? 10 : 2;
        this.store.addGemDust(dust);
      }
      if (mob.kind !== 'boss' && Math.random() < 0.07) {
        const it = this.store.grantRandomMobDrop();
        this.callbacks.onLootNotify?.(`Drop de Mob: ${it.icon} ${it.name}!`);
      }
    }
  }

  private onSpellHitCaster(p: SpellProjectile, attacker: CasterBall, target: CasterBall): void {
    const pal = getElement(p.element).palette;
    this.spawnShockwave(p.x, p.y, p.isUltimate ? 34 : 22, pal.light, pal.mid);
    this.spawnBurst(p.x, p.y, pal.highlight, pal.mid, p.isUltimate ? 16 : 9);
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

    if (res.defeated) {
      this.finishColiseum(attacker.side);
    }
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
    if (this.hazards.length >= 4) this.hazards.shift();
    this.hazards.push({
      id: nextHazardId++,
      kind,
      owner,
      element,
      x: Math.max(BOUNDS.left + 12, Math.min(BOUNDS.right - 12, x)),
      y: Math.max(BOUNDS.top + 12, Math.min(BOUNDS.bottom - 12, y)),
      radius,
      life,
      maxLife: life,
      tickTimer: 0.25,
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

  // === FX ===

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
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life / s.maxLife);
      s.radius = s.maxRadius * (1 - (1 - t) * (1 - t));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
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
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color: i % 2 === 0 ? cA : cB,
        size: Math.random() < 0.5 ? 2 : 3,
        life: 0.22 + Math.random() * 0.24,
        maxLife: 0.46,
        shape: Math.random() < 0.35 ? 'diamond' : 'square',
      });
    }
  }

  public spawnShockwave(x: number, y: number, maxRadius: number, color: string, secondaryColor?: string): void {
    this.shockwaves.push({ x, y, radius: 4, maxRadius, color, secondaryColor, life: 0.26, maxLife: 0.26 });
  }

  public spawnFloat(x: number, y: number, text: string, color: string, big = false): void {
    this.floatingNumbers.push({
      x: Math.max(26, Math.min(ARENA_W - 26, x)),
      y: Math.max(22, Math.min(ARENA_H - 18, y)),
      vy: big ? -32 : -24,
      text,
      color,
      life: 0.8,
      maxLife: 0.8,
      big,
    });
  }

  public showBanner(text: string, color: string, duration: number): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }
}
