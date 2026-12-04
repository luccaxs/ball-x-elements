import { ARENA_H, ARENA_W, BOUNDS, GameEngine } from '../core/GameEngine';
import { CasterBall } from '../core/CasterBall';
import { getElement } from '../core/ElementData';
import { SpellProjectile } from '../core/SpellSystem';
import { GroundHazard, MobEntity } from '../core/types';
import {
  drawElementEmblem,
  drawPixelCircleOutline,
  drawPixelDisc,
  drawPixelLine,
  drawShadedOrb,
  px,
} from './PixelArt';

/**
 * Renderizador 16-bit de Fantasia Elemental com 3 ambientes vivos:
 * - Santuário (Farm Infinito contra mobs e chefes)
 * - Mina Cristalina (Farm de Gemas)
 * - Coliseu Dourado (Duelo 1x1)
 */
export class ArenaRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private animTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = ARENA_W;
    canvas.height = ARENA_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Falha ao obter contexto 2D.');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
  }

  public render(engine: GameEngine, dt: number): void {
    this.animTime += dt;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    ctx.save();
    if (engine.screenShake > 0) {
      const mag = Math.ceil(engine.screenShake * 10);
      ctx.translate(
        Math.round((Math.random() - 0.5) * 2 * mag),
        Math.round((Math.random() - 0.5) * 2 * mag)
      );
    }

    this.drawArenaBackdrop(ctx, engine);
    this.drawHazards(ctx, engine.hazards);
    for (const mob of engine.mobs) {
      this.drawMob(ctx, mob);
    }
    this.drawCaster(ctx, engine.p1, false);
    if (engine.p2) this.drawCaster(ctx, engine.p2, engine.coliseumIsBoss);

    this.drawProjectiles(ctx, engine.projectiles);
    this.drawBeams(ctx, engine);
    this.drawLightningBolts(ctx, engine);
    this.drawShockwaves(ctx, engine);
    this.drawParticles(ctx, engine);
    this.drawFloatingNumbers(ctx, engine);
    this.drawBanner(ctx, engine);

    ctx.restore();
  }

  private drawArenaBackdrop(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { left, right, top, bottom } = BOUNDS;
    const innerW = right - left;
    const innerH = bottom - top;
    const cx = Math.round(ARENA_W * 0.5);
    const cy = Math.round(ARENA_H * 0.5);

    if (engine.mode === 'coliseum') {
      // === TEMA COLISEU 1x1 (MÁRMORE & AREIA DOURADA) ===
      px(ctx, 0, 0, ARENA_W, ARENA_H, '#1a120d');
      px(ctx, left - 8, top - 8, innerW + 16, innerH + 16, '#5c4330');
      px(ctx, left - 6, top - 6, innerW + 12, innerH + 12, '#8c6b4f');
      px(ctx, left - 5, top - 5, innerW + 10, 2, '#d4b483');
      px(ctx, left - 2, top - 2, innerW + 4, innerH + 4, '#2b1d14');

      // Estandartes carmesim nas paredes do Coliseu
      px(ctx, cx - 32, top - 6, 64, 4, '#9e2835');
      px(ctx, cx - 28, top - 5, 56, 2, '#ffcd75');
      px(ctx, cx - 32, bottom + 2, 64, 4, '#124e89');
      px(ctx, cx - 28, bottom + 3, 56, 2, '#73eff7');

      // Piso de areia batida pixelada
      px(ctx, left, top, innerW, innerH, '#3b2b1e');
      const tile = 16;
      for (let y = top; y < bottom; y += tile) {
        for (let x = left; x < right; x += tile) {
          const tx = Math.floor((x - left) / tile);
          const ty = Math.floor((y - top) / tile);
          if ((tx + ty) % 2 === 0) {
            px(ctx, x, y, Math.min(tile, right - x), Math.min(tile, bottom - y), '#433122');
          }
          if ((tx * 5 + ty * 9) % 7 === 0) {
            px(ctx, x + 5, y + 7, 2, 1, '#57412e');
          }
        }
      }

      // Círculo central de gladiadores do Coliseu
      drawPixelCircleOutline(ctx, cx, cy, 56, '#6e523a', false);
      drawPixelCircleOutline(ctx, cx, cy, 48, '#543d2a', true, this.animTime * 1.5);
      drawPixelCircleOutline(ctx, cx, cy, 20, '#6e523a', false);
      for (let x = left + 8; x < right - 8; x += 6) {
        if (Math.abs(x - cx) > 58) px(ctx, x, cy, 3, 1, '#5c4430');
      }
    } else if (engine.mode === 'gem_mine') {
      // === TEMA MINA DE GEMAS (CAVERNA CRISTALINA) ===
      px(ctx, 0, 0, ARENA_W, ARENA_H, '#090b17');
      px(ctx, left - 8, top - 8, innerW + 16, innerH + 16, '#1c2447');
      px(ctx, left - 6, top - 6, innerW + 12, innerH + 12, '#2d3b70');
      px(ctx, left - 5, top - 5, innerW + 10, 2, '#73eff7');
      px(ctx, left - 2, top - 2, innerW + 4, innerH + 4, '#0f1329');

      px(ctx, left, top, innerW, innerH, '#121630');
      const tile = 16;
      for (let y = top; y < bottom; y += tile) {
        for (let x = left; x < right; x += tile) {
          const tx = Math.floor((x - left) / tile);
          const ty = Math.floor((y - top) / tile);
          if ((tx + ty) % 2 === 0) {
            px(ctx, x, y, Math.min(tile, right - x), Math.min(tile, bottom - y), '#161c3d');
          }
          if ((tx * 3 + ty * 7) % 10 === 0) {
            px(ctx, x + 6, y + 6, 2, 2, '#2ce8f5');
          }
        }
      }
      drawPixelCircleOutline(ctx, cx, cy, 46, '#284578', true, this.animTime * 3);
    } else {
      // === TEMA SANTUÁRIO DARK FANTASY (OBSIDIANA & BRONZE ANTIGO) ===
      px(ctx, 0, 0, ARENA_W, ARENA_H, '#110f10');
      px(ctx, left - 8, top - 8, innerW + 16, innerH + 16, '#231e1d');
      px(ctx, left - 6, top - 6, innerW + 12, innerH + 12, '#3c3229');
      px(ctx, left - 5, top - 5, innerW + 10, 1, '#b89c6f');
      px(ctx, left - 5, bottom + 4, innerW + 10, 1, '#786346');
      px(ctx, left - 2, top - 2, innerW + 4, innerH + 4, '#141111');

      px(ctx, left, top, innerW, innerH, '#181515');
      const tile = 16;
      for (let y = top; y < bottom; y += tile) {
        for (let x = left; x < right; x += tile) {
          const tx = Math.floor((x - left) / tile);
          const ty = Math.floor((y - top) / tile);
          if ((tx + ty) % 2 === 0) {
            px(ctx, x, y, Math.min(tile, right - x), Math.min(tile, bottom - y), '#1d1919');
          }
          if ((tx * 7 + ty * 13) % 11 === 0) {
            px(ctx, x + 3, y + 4, 3, 1, '#2a2422');
          }
        }
      }

      drawPixelCircleOutline(ctx, cx, cy, 42, '#332b24', true, this.animTime * 2);
      drawPixelCircleOutline(ctx, cx, cy, 24, '#3d332a', false);
    }

    // 4 Braseiros ou Cristais animados nos cantos
    const corners = [
      [left + 9, top + 9],
      [right - 10, top + 9],
      [left + 9, bottom - 10],
      [right - 10, bottom - 10],
    ];
    const flicker = Math.floor(this.animTime * 9);
    for (let i = 0; i < corners.length; i++) {
      const [bx, by] = corners[i];
      if (engine.mode === 'gem_mine') {
        drawPixelDisc(ctx, bx, by, 4, '#1f4e78', '#090b17');
        px(ctx, bx - 1, by - 4, 3, 5, '#2ce8f5');
        px(ctx, bx, by - 3, 1, 2, '#ffffff');
      } else {
        drawPixelDisc(ctx, bx, by, 4, engine.mode === 'coliseum' ? '#8c6b4f' : '#343c5c', '#0d0e16');
        ctx.save();
        ctx.globalAlpha = 0.12 + ((flicker + i) % 2) * 0.04;
        drawPixelDisc(ctx, bx, by, 18, '#c88032');
        ctx.globalAlpha = 0.22 + ((flicker + i) % 2) * 0.05;
        drawPixelDisc(ctx, bx, by, 10, '#feae34');
        ctx.restore();
        const fH = 2 + ((flicker + i) % 3);
        px(ctx, bx - 2, by - 1, 5, 2, '#e43b44');
        px(ctx, bx - 1, by - fH, 3, fH + 1, '#feae34');
        px(ctx, bx, by - fH + 1, 1, 2, '#fff3a1');
      }
    }

    // Cinzas e brasas flutuantes atmosféricas estilo Souls-like
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const seed = i * 37.7;
      const speed = 10 + (i % 4) * 4;
      const ex = left + 8 + ((seed * 13 + Math.sin(this.animTime * 0.9 + i) * 14) % (innerW - 16) + (innerW - 16)) % (innerW - 16);
      const ey = bottom - 6 - ((this.animTime * speed + seed * 9) % (innerH - 12));
      ctx.globalAlpha = 0.28 + ((i + flicker) % 3) * 0.14;
      px(
        ctx,
        ex,
        ey,
        i % 3 === 0 ? 2 : 1,
        i % 3 === 0 ? 2 : 1,
        engine.mode === 'gem_mine' ? '#73eff7' : i % 2 === 0 ? '#feae34' : '#c8ab78'
      );
    }
    ctx.restore();
  }

  private drawMob(ctx: CanvasRenderingContext2D, mob: MobEntity): void {
    const ix = Math.round(mob.x);
    const iy = Math.round(mob.y);
    const pal = getElement(mob.element).palette;

    // Sombra
    ctx.save();
    ctx.globalAlpha = 0.42;
    drawPixelDisc(ctx, ix + 1, iy + 4, Math.round(mob.radius * 0.9), '#06060b');
    ctx.restore();

    if (mob.kind === 'boss') {
      // Chefe do Andar: grande esfera sombreada + coroa dourada + anel vermelho
      drawPixelCircleOutline(ctx, ix, iy, mob.radius + 3, '#e43b44', true, -this.animTime * 6);
      drawShadedOrb(ctx, ix, iy, mob.radius, pal, mob.scaleX, mob.scaleY, mob.hitFlash > 0);
      if (mob.hitFlash <= 0) drawElementEmblem(ctx, ix, iy, mob.element, pal);
      // Coroa pixelada de chefe
      px(ctx, ix - 6, iy - mob.radius - 4, 13, 3, '#0d0e16');
      px(ctx, ix - 5, iy - mob.radius - 3, 11, 2, '#ffcd75');
      px(ctx, ix - 5, iy - mob.radius - 5, 2, 2, '#ffcd75');
      px(ctx, ix - 1, iy - mob.radius - 6, 3, 3, '#fee761');
      px(ctx, ix + 4, iy - mob.radius - 5, 2, 2, '#ffcd75');
    } else if (mob.kind === 'geode') {
      // Geodo da Mina de Gemas: cristal facetado brilhante!
      const c1 = mob.hitFlash > 0 ? '#ffffff' : '#2ce8f5';
      const c2 = mob.hitFlash > 0 ? '#ffffff' : '#c062d9';
      drawPixelDisc(ctx, ix, iy, mob.radius, '#262b44', '#090b17');
      px(ctx, ix - 4, iy - 6, 3, 8, c1);
      px(ctx, ix + 1, iy - 5, 3, 7, c2);
      px(ctx, ix - 1, iy - 8, 3, 9, '#ffffff');
    } else if (mob.kind === 'golem') {
      // Golem blindado
      drawShadedOrb(ctx, ix, iy, mob.radius, pal, mob.scaleX, mob.scaleY, mob.hitFlash > 0);
      if (mob.shield > 0) drawPixelCircleOutline(ctx, ix, iy, mob.radius + 2, '#73eff7', false);
      // Olhos brilhantes
      px(ctx, ix - 4, iy - 2, 3, 2, '#0d0e16');
      px(ctx, ix + 2, iy - 2, 3, 2, '#0d0e16');
      px(ctx, ix - 3, iy - 2, 2, 1, '#fee761');
      px(ctx, ix + 2, iy - 2, 2, 1, '#fee761');
    } else if (mob.kind === 'wisp') {
      // Fogo-Fátuo flutuante
      drawPixelCircleOutline(ctx, ix, iy, mob.radius + 2, pal.light, true, this.animTime * 9);
      drawShadedOrb(ctx, ix, iy, mob.radius, pal, mob.scaleX, mob.scaleY, mob.hitFlash > 0);
      px(ctx, ix - 2, iy - 1, 1, 2, '#ffffff');
      px(ctx, ix + 2, iy - 1, 1, 2, '#ffffff');
    } else {
      // Slime Elemental saltitante
      const bobY = Math.round(Math.sin(this.animTime * 8 + ix) * 1.2);
      drawShadedOrb(ctx, ix, iy + bobY, mob.radius, pal, mob.scaleX * 1.08, mob.scaleY * 0.9, mob.hitFlash > 0);
      px(ctx, ix - 3, iy + bobY - 1, 2, 2, '#0d0e16');
      px(ctx, ix + 2, iy + bobY - 1, 2, 2, '#0d0e16');
      px(ctx, ix - 3, iy + bobY - 1, 1, 1, '#ffffff');
      px(ctx, ix + 2, iy + bobY - 1, 1, 1, '#ffffff');
    }

    // Congelamento
    if (mob.statuses.some((s) => s.kind === 'freeze')) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      px(ctx, ix - mob.radius, iy - mob.radius, mob.radius * 2, mob.radius * 2, '#73eff7');
      ctx.restore();
    }

    // Barra de HP do mob
    const barW = mob.kind === 'boss' ? 34 : 18;
    const bx = ix - Math.floor(barW / 2);
    const by = iy + mob.radius + 4;
    px(ctx, bx - 1, by - 1, barW + 2, 4, '#0a0b10');
    const ratio = Math.max(0, mob.hp / mob.maxHp);
    px(ctx, bx, by, Math.ceil(barW * ratio), 2, mob.kind === 'boss' ? '#feae34' : '#e43b44');
    if (mob.shield > 0) {
      px(ctx, bx, by, Math.ceil(barW * Math.min(1, mob.shield / Math.max(10, mob.maxShield))), 1, '#73eff7');
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D, hazards: GroundHazard[]): void {
    const { left, right, top, bottom } = BOUNDS;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();

    for (const h of hazards) {
      const ix = Math.round(h.x);
      const iy = Math.round(h.y);
      const r = Math.round(h.radius);
      const fade = Math.min(1, h.life / 0.6);
      const step = Math.floor(h.pulse * 8);

      const colors: Record<GroundHazard['kind'], [string, string, string]> = {
        fire: ['#9e2835', '#e43b44', '#feae34'],
        water: ['#124e89', '#0095e9', '#73eff7'],
        acid: ['#25562e', '#468232', '#a7f070'],
        spore: ['#1e4a2c', '#5ab552', '#f6757a'],
        gravity: ['#2c1b47', '#7b53ad', '#2ce8f5'],
        void: ['#160a21', '#4a235a', '#d16ba5'],
      };
      const [cDark, cMid, cLight] = colors[h.kind];

      ctx.save();
      ctx.globalAlpha = 0.28 * fade;
      drawPixelDisc(ctx, ix, iy, r, cDark);
      ctx.globalAlpha = 0.42 * fade;
      drawPixelDisc(ctx, ix, iy, Math.max(4, Math.round(r * 0.72)), cMid);
      ctx.globalAlpha = 0.7 * fade;
      drawPixelCircleOutline(ctx, ix, iy, r, cLight, true, h.pulse * 8);
      ctx.restore();

      if (h.kind === 'fire') {
        for (let i = 0; i < 4; i++) {
          const a = i * 1.5 + step * 0.35;
          px(ctx, Math.round(ix + Math.cos(a) * r * 0.5), Math.round(iy + Math.sin(a) * r * 0.5 - ((step + i) % 4)), 2, 3, '#feae34');
        }
      } else if (h.kind === 'gravity') {
        const rr = Math.max(4, r - ((step * 3) % Math.max(6, r - 4)));
        drawPixelCircleOutline(ctx, ix, iy, rr, cLight, true, -step * 2);
      }
    }

    ctx.restore();
  }

  private drawCaster(ctx: CanvasRenderingContext2D, ball: CasterBall, isColiseumBoss = false): void {
    if (!ball.alive) return;

    const ix = Math.round(ball.x);
    const iy = Math.round(ball.y);
    const pal = ball.element.palette;

    if (isColiseumBoss) {
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 6, '#df4b4b', true, -this.animTime * 9);
    }

    ctx.save();
    ctx.globalAlpha = 0.48;
    drawPixelDisc(ctx, ix + 1, iy + 5, Math.round(ball.radius * ball.scaleX), '#06060b');
    ctx.restore();

    // Aura de prestígio para armas +6, +9 e +12!
    if (ball.loadout.weaponUpgrade >= 6) {
      const auraCol =
        ball.loadout.weaponUpgrade >= 12
          ? '#ffffff'
          : ball.loadout.weaponUpgrade >= 9
          ? '#fee761'
          : pal.light;
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 5, auraCol, true, this.animTime * 11);
    }

    if (ball.ultCharge >= 85) {
      const pulse = Math.sin(this.animTime * 12) * 1.5;
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 4 + pulse, '#fee761', !ball.isUltReady, this.animTime * 10);
    }

    const sideColor = ball.side === 'p1' ? '#73eff7' : '#f6757a';
    drawPixelCircleOutline(ctx, ix, iy, ball.radius + 2, sideColor, true, this.animTime * (ball.side === 'p1' ? 4 : -4));

    if (ball.isTelegraphingCast || ball.castFlash > 0) {
      const rx = Math.round(ball.x + Math.cos(ball.aimAngle) * (ball.radius + 7));
      const ry = Math.round(ball.y + Math.sin(ball.aimAngle) * (ball.radius + 7));
      drawPixelCircleOutline(ctx, rx, ry, ball.castFlash > 0 ? 7 : 5, pal.highlight, false);
      drawPixelDisc(ctx, rx, ry, 2, ball.isUltReady ? '#ffffff' : pal.light);
    }

    drawShadedOrb(ctx, ix, iy, ball.radius, pal, ball.scaleX, ball.scaleY, ball.hitFlash > 0);
    if (ball.hitFlash <= 0) drawElementEmblem(ctx, ix, iy, ball.elementId, pal);

    // Coroa sutil se arma for +12 ou Boss Final do Coliseu!
    if (ball.loadout.weaponUpgrade >= 12 || isColiseumBoss) {
      px(ctx, ix - 5, iy - ball.radius - 4, 11, 2, isColiseumBoss ? '#df4b4b' : '#fee761');
      px(ctx, ix - 2, iy - ball.radius - 6, 5, 2, '#dfbe82');
    }

    if (ball.shield > 0) {
      drawPixelCircleOutline(ctx, ix, iy, ball.radius + 3, '#73eff7', false);
    }

    if (ball.hasStatus('freeze')) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      px(ctx, ix - ball.radius - 1, iy - ball.radius - 1, ball.radius * 2 + 2, ball.radius * 2 + 2, '#73eff7');
      ctx.restore();
    }

    // Barra de conjuração sob o caster
    const barW = 24;
    const bx = ix - Math.floor(barW / 2);
    const by = iy + ball.radius + 5;
    px(ctx, bx - 1, by - 1, barW + 2, 4, '#0d0e16');
    px(ctx, bx, by, Math.round(barW * Math.min(1, ball.castProgress)), 2, ball.isUltReady ? '#fee761' : pal.light);
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: SpellProjectile[]): void {
    const tick = Math.floor(this.animTime * 16);

    for (const p of projectiles) {
      const ix = Math.round(p.x);
      const iy = Math.round(p.y);
      const pal = getElement(p.element).palette;
      const dx = Math.cos(p.angle);
      const dy = Math.sin(p.angle);

      if (p.style === 'fireball' || p.style === 'plasma_orb') {
        const r = Math.round(p.radius);
        for (let t = 1; t <= 3; t++) {
          drawPixelDisc(ctx, Math.round(ix - dx * t * 4), Math.round(iy - dy * t * 4), Math.max(2, r - t * 2), t === 1 ? '#feae34' : '#e43b44');
        }
        drawShadedOrb(
          ctx,
          ix,
          iy,
          r,
          p.style === 'plasma_orb'
            ? { outline: '#3b0926', dark: '#c22962', mid: '#ff5277', light: '#ffcd75', highlight: '#ffffff' }
            : pal
        );
      } else if (p.style === 'water_wave') {
        const pxDir = -dy;
        const pyDir = dx;
        for (let t = -7; t <= 7; t++) {
          const curve = -Math.abs(t) * 0.45;
          const wx = Math.round(ix + pxDir * t + dx * curve);
          const wy = Math.round(iy + pyDir * t + dy * curve);
          drawPixelDisc(ctx, wx, wy, 2, '#0095e9', '#124e89');
          px(ctx, Math.round(wx + dx * 2), Math.round(wy + dy * 2), 2, 2, '#e8ffff');
        }
      } else if (p.style === 'ice_shard' || p.style === 'crystal_shard') {
        const cCore = p.style === 'ice_shard' ? '#73eff7' : '#2ce8f5';
        const cEdge = p.style === 'ice_shard' ? '#124e89' : '#68386c';
        drawPixelLine(ctx, ix - dx * 6, iy - dy * 6, ix + dx * 7, iy + dy * 7, cEdge, 5);
        drawPixelLine(ctx, ix - dx * 5, iy - dy * 5, ix + dx * 6, iy + dy * 6, cCore, 3);
        drawPixelLine(ctx, ix - dx * 2, iy - dy * 2, ix + dx * 5, iy + dy * 5, '#ffffff', 1);
      } else if (p.style === 'wind_blade') {
        const spin = p.age * 16;
        const bx = Math.cos(spin) * 7;
        const by = Math.sin(spin) * 7;
        drawPixelLine(ctx, ix - bx, iy - by, ix + bx, iy + by, '#1e6f50', 4);
        drawPixelLine(ctx, ix - bx, iy - by, ix + bx, iy + by, '#a7f070', 2);
        px(ctx, ix, iy, 2, 2, '#ffffff');
      } else if (p.style === 'void_orb' || p.style === 'singularity') {
        const r = Math.round(p.radius);
        drawPixelCircleOutline(ctx, ix, iy, r + 2 + (tick % 2), '#d16ba5', true, tick);
        drawPixelDisc(ctx, ix, iy, r, '#4a235a', '#160a21');
        drawPixelDisc(ctx, ix, iy, Math.max(2, r - 3), '#090512');
        px(ctx, ix - 2, iy - 2, 2, 2, '#ffd4f0');
      } else {
        drawShadedOrb(ctx, ix, iy, Math.round(p.radius), pal);
      }
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const b of engine.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, b.life / b.maxLife);
      drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.color, b.width + 2);
      drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.coreColor, Math.max(1, b.width - 1));
      ctx.restore();
    }
  }

  private drawLightningBolts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const bolt of engine.lightningBolts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, bolt.life / bolt.maxLife);
      for (let i = 0; i < bolt.points.length - 1; i++) {
        const a = bolt.points[i];
        const b = bolt.points[i + 1];
        drawPixelLine(ctx, a.x, a.y, b.x, b.y, bolt.color, bolt.width + 2);
        drawPixelLine(ctx, a.x, a.y, b.x, b.y, bolt.coreColor, Math.max(1, bolt.width - 1));
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const s of engine.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      drawPixelCircleOutline(ctx, s.x, s.y, s.radius, s.color, false);
      if (s.secondaryColor && s.radius > 5) {
        drawPixelCircleOutline(ctx, s.x, s.y, s.radius - 2, s.secondaryColor, true, 0);
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const p of engine.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, p.life / p.maxLife);
      if (p.shape === 'diamond') {
        const ix = Math.round(p.x);
        const iy = Math.round(p.y);
        px(ctx, ix, iy - 1, 1, 3, p.color);
        px(ctx, ix - 1, iy, 3, 1, p.color);
      } else {
        px(ctx, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size, p.color);
      }
      ctx.restore();
    }
  }

  private drawFloatingNumbers(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of engine.floatingNumbers) {
      ctx.font = `bold ${f.big ? 9 : 7}px "Press Start 2P", monospace`;
      const x = Math.round(f.x);
      const y = Math.round(f.y);
      ctx.fillStyle = '#0a0b10';
      ctx.fillText(f.text, x + 1, y + 1);
      ctx.fillText(f.text, x - 1, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
    }
  }

  private drawBanner(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.bannerTimer <= 0 || !engine.bannerText) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, engine.bannerTimer * 2.6) * 0.94;
    px(ctx, 14, 24, ARENA_W - 28, 22, 'rgba(17,15,16,0.88)');
    px(ctx, 24, 24, ARENA_W - 48, 1, '#7a6446');
    px(ctx, 54, 24, ARENA_W - 108, 1, '#dfbe82');
    px(ctx, 24, 45, ARENA_W - 48, 1, '#7a6446');
    px(ctx, 54, 45, ARENA_W - 108, 1, '#dfbe82');
    ctx.font = '700 10px "Cinzel", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090808';
    ctx.fillText(engine.bannerText, ARENA_W * 0.5 + 1, 36);
    ctx.fillStyle = engine.bannerColor || '#dfbe82';
    ctx.fillText(engine.bannerText, ARENA_W * 0.5, 35);
    ctx.restore();
  }
}
