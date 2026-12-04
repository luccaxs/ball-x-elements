import { getElement } from '../core/ElementData';
import { GameEngine } from '../core/GameEngine';
import {
  CHEST_CATALOG,
  formatGemBonus,
  GEM_CATALOG,
  GEM_TIER_NAMES,
  getEffectiveItemStats,
  getSellValue,
  getSkillCost,
  getSkillNode,
  getTemplate,
  getUpgradeCost,
  MAX_WEAPON_UPGRADE,
  RARITY_META,
} from '../core/ItemDatabase';
import {
  COLISEUM_ROUNDS,
  GEM_CRAFT_COST,
  getXpForNextLevel,
  ProgressStore,
} from '../core/ProgressStore';
import {
  ChestCategory,
  EquipSlot,
  GemKind,
  OwnedItem,
  Side,
  SkillId,
} from '../core/types';
import { PixelAudio } from '../audio/PixelAudio';
import { ArenaRenderer } from '../render/ArenaRenderer';
import {
  activeSkillIco,
  chestIco,
  elemIco,
  gemIco,
  getActiveSkillIconUrl,
  getUiIconUrl,
  itemIco,
  slotPlaceholderIco,
  talentIco,
  uiIco,
} from '../render/PixelIcons';
import { mountBootSequence } from './BootOverlay';

type DrawerKind = null | 'status' | 'build' | 'gems' | 'skills' | 'shop' | 'coliseum';

export class GameUI {
  private readonly root: HTMLElement;
  private readonly audio = new PixelAudio();
  private readonly store = new ProgressStore();
  private readonly engine: GameEngine;
  private renderer!: ArenaRenderer;

  private openDrawer: DrawerKind = null;
  private buildSlotFilter: EquipSlot = 'weapon';
  private selectedItemUid: string | null = null;
  private selectedSkillId: SkillId = 'gold_harvest';
  private shopSubTab: 'chests' | 'weapons' = 'chests';

  private rafId: number | null = null;
  private lastTs = 0;
  private toastTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.selectedItemUid = this.store.data.equipped.weaponUid;

    this.engine = new GameEngine(this.store, this.audio, {
      onLootNotify: (txt) => this.showToast(txt),
      onGemMineFinish: (dust, gems) => {
        this.showToast(`Mina: +${dust} frag. e +${gems} gema(s)`);
        if (this.openDrawer) this.renderDrawer();
      },
      onColiseumFinish: (winner) => {
        window.setTimeout(() => this.showColiseumResultModal(winner), 780);
      },
    });

    this.store.onChange(() => {
      this.syncTopHud();
      this.renderSkillHotbar();
      if (this.openDrawer) this.renderDrawer();
    });

    this.mountShell();
    this.bindKeyboardHotkeys();
    this.startLoop();
    mountBootSequence(this.shell, this.audio, () => {
      this.syncTopHud();
      this.renderSkillHotbar();
    });
  }

  private get shell(): HTMLElement {
    return document.getElementById('phone-shell')!;
  }

  private bindKeyboardHotkeys(): void {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const slot = (Number(e.key) - 1) as 0 | 1 | 2;
        this.engine.triggerActiveSkill(slot);
        this.syncSkillCooldowns();
      } else if (e.key === '4' || e.key === 'a' || e.key === 'A') {
        const active = this.store.toggleAutoCast();
        this.audio.unlock();
        this.audio.playClick();
        this.showToast(active ? 'Auto-Cast ATIVADO' : 'Auto-Cast DESATIVADO');
      }
    });
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <div class="phone-shell" id="phone-shell">
        <div class="top-hud">
          <div class="hud-main-row">
            <div class="portrait-cluster">
              <div class="portrait-box df-frame" id="btn-portrait-status" title="Abrir Status e Equipamentos">
                <div class="portrait-orb" id="hud-portrait-orb"></div>
                <span class="portrait-lvl" id="hud-hero-lvl">Nv.1</span>
              </div>
              <div class="tapered-bars">
                <div class="tbar-row">
                  <span class="tbar-ico">${uiIco('hp', 10)}</span>
                  <div class="tbar-track w-hp"><div class="tbar-fill hp" id="bar-hp" style="width:100%"></div></div>
                </div>
                <div class="tbar-row">
                  <span class="tbar-ico">${uiIco('ult', 10)}</span>
                  <div class="tbar-track w-mana"><div class="tbar-fill mana" id="bar-ult" style="width:0%"></div></div>
                </div>
                <div class="tbar-row">
                  <span class="tbar-ico">${uiIco('xp', 10)}</span>
                  <div class="tbar-track w-xp"><div class="tbar-fill xp" id="bar-xp" style="width:0%"></div></div>
                </div>
              </div>
            </div>

            <div class="hud-right-col">
              <div class="page-plaque df-frame" id="hud-stage-plaque">ANDAR 1</div>
              <div class="hud-sub-tools">
                <span class="res-badge" id="hud-gold">${uiIco('gold', 11)}<span id="hud-gold-val">0</span></span>
                <span class="res-badge gem" id="hud-dust">${uiIco('shard', 11)}<span id="hud-dust-val">0</span></span>
                <span class="res-badge sp" id="hud-sp">${uiIco('sp', 11)}<span id="hud-sp-val">0</span></span>
                <button class="tiny-tool" id="btn-speed">1x</button>
                <button class="tiny-tool" id="btn-mute" title="Alternar Áudio">${uiIco('sound_on', 12)}</button>
                <button class="tiny-tool hidden" id="btn-exit-mode" title="Voltar ao Farm PvE" style="border-color:#8e2323">${uiIco('return', 12)}</button>
              </div>
            </div>
          </div>

          <div class="hud-meta-strip" id="hud-meta-strip"></div>
        </div>

        <div class="arena-stage">
          <canvas id="live-canvas"></canvas>
        </div>

        <!-- REFERÊNCIA #2: SKILL CASTING HUD PIXEL ART (1, 2, 3 + AUTO) -->
        <div class="skill-hotbar" id="skill-hotbar"></div>

        <div class="drawer-sheet hidden" id="drawer-sheet">
          <div class="drawer-header">
            <span class="drawer-title" id="drawer-title">STATUS</span>
            <button class="df-btn small crimson" id="btn-close-drawer">X</button>
          </div>
          <div class="drawer-body" id="drawer-body"></div>
        </div>

        <div class="bottom-dock">
          <button class="dock-btn" data-drawer="status">
            <span class="ico">${uiIco('tab_status', 16)}</span><span>STATUS</span>
          </button>
          <button class="dock-btn" data-drawer="build">
            <span class="ico">${uiIco('tab_build', 16)}</span><span>BUILD</span>
          </button>
          <button class="dock-btn" data-drawer="gems">
            <span class="ico">${uiIco('tab_gems', 16)}</span><span>GEMAS</span>
          </button>
          <button class="dock-btn" data-drawer="skills" id="dock-skills">
            <span class="ico">${uiIco('tab_skills', 16)}</span><span>SKILLS</span>
          </button>
          <button class="dock-btn" data-drawer="shop">
            <span class="ico">${uiIco('tab_shop', 16)}</span><span>LOJA</span>
          </button>
          <button class="dock-btn" data-drawer="coliseum">
            <span class="ico">${uiIco('tab_coliseum', 16)}</span><span>COLISEU</span>
          </button>
        </div>
      </div>
    `;

    const canvas = document.getElementById('live-canvas') as HTMLCanvasElement;
    this.renderer = new ArenaRenderer(canvas);

    document.getElementById('btn-portrait-status')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.toggleDrawer(this.openDrawer === 'status' ? null : 'status');
    });

    document.getElementById('btn-speed')?.addEventListener('click', () => {
      const next =
        this.engine.speedMultiplier === 1 ? 1.5 : this.engine.speedMultiplier === 1.5 ? 2 : 1;
      this.engine.speedMultiplier = next;
      const b = document.getElementById('btn-speed');
      if (b) b.textContent = `${next}x`;
    });

    document.getElementById('btn-mute')?.addEventListener('click', () => {
      this.audio.setMuted(!this.audio.muted);
      const b = document.getElementById('btn-mute');
      if (b) b.innerHTML = uiIco(this.audio.muted ? 'sound_off' : 'sound_on', 12);
    });

    document.getElementById('btn-exit-mode')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.engine.startInfiniteFarm();
      this.syncTopHud();
    });

    document.getElementById('btn-close-drawer')?.addEventListener('click', () => {
      this.toggleDrawer(null);
    });

    this.shell.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.drawer as DrawerKind;
        this.audio.unlock();
        this.audio.playClick();
        this.toggleDrawer(this.openDrawer === target ? null : target);
      });
    });

    this.renderSkillHotbar();
    this.syncTopHud();
  }

  // === REFERÊNCIA #2: BARRA DE 3 HABILIDADES ATIVAS PIXEL ART + AUTO ===

  private renderSkillHotbar(): void {
    const bar = document.getElementById('skill-hotbar');
    if (!bar) return;

    const skills = this.engine.getActiveSkills();
    const autoOn = this.store.data.autoCastSkills;

    bar.innerHTML = `
      ${skills
        .map(
          (sk, idx) => `
            <div class="skill-slot-wrap">
              <button class="active-skill-btn ready" id="sk-btn-${idx}" data-cast-skill="${idx}" title="${sk.name}: ${sk.description}">
                <div class="skill-art-clip">
                  <img class="skill-art-img" src="${getActiveSkillIconUrl(sk.id)}" alt="${sk.shortName}" draggable="false" />
                  <div class="skill-cd-mask" id="sk-mask-${idx}" style="height:0%"></div>
                  <span class="skill-cd-big" id="sk-cd-${idx}"></span>
                </div>
                <span class="skill-keybind">${idx + 1}</span>
              </button>
              <span class="skill-slot-lbl" style="color:${sk.color}">${sk.shortName}</span>
            </div>
          `
        )
        .join('')}
      <div class="skill-slot-wrap">
        <button class="auto-cast-btn ${autoOn ? 'on' : ''}" id="btn-auto-cast" title="Ativar/Desativar Auto-Cast (Tecla A)">
          <div class="skill-art-clip">
            <img class="skill-art-img" src="${getUiIconUrl(autoOn ? 'auto_on' : 'auto_off')}" alt="AUTO" draggable="false" />
          </div>
          <span class="skill-keybind" style="color:${autoOn ? '#82f5a0' : '#cfc6b8'}">A</span>
        </button>
        <span class="skill-slot-lbl" style="color:${autoOn ? '#56c473' : '#9e9384'}">${autoOn ? 'AUTO ON' : 'AUTO'}</span>
      </div>
    `;

    bar.querySelectorAll<HTMLButtonElement>('[data-cast-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.castSkill) as 0 | 1 | 2;
        this.engine.triggerActiveSkill(slot);
        this.syncSkillCooldowns();
      });
    });

    bar.querySelector('#btn-auto-cast')?.addEventListener('click', () => {
      const active = this.store.toggleAutoCast();
      this.audio.unlock();
      this.audio.playClick();
      this.showToast(active ? 'Auto-Cast ATIVADO' : 'Auto-Cast DESATIVADO');
    });

    this.syncSkillCooldowns();
  }

  private syncSkillCooldowns(): void {
    const skills = this.engine.getActiveSkills();
    for (let i = 0; i < 3; i++) {
      const rem = this.engine.skillCooldowns[i];
      const max = skills[i].cooldown;
      const btn = document.getElementById(`sk-btn-${i}`);
      const mask = document.getElementById(`sk-mask-${i}`);
      const cdTxt = document.getElementById(`sk-cd-${i}`);
      if (!btn || !mask || !cdTxt) continue;

      if (rem > 0.05) {
        btn.classList.remove('ready');
        btn.classList.add('on-cd');
        mask.style.height = `${Math.min(100, Math.round((rem / max) * 100))}%`;
        cdTxt.textContent = rem >= 1 ? `${Math.ceil(rem)}` : rem.toFixed(1);
      } else {
        btn.classList.add('ready');
        btn.classList.remove('on-cd');
        mask.style.height = '0%';
        cdTxt.textContent = '';
      }
    }
  }

  private toggleDrawer(kind: DrawerKind): void {
    this.openDrawer = kind;
    const sheet = document.getElementById('drawer-sheet')!;
    this.shell.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((b) => {
      b.classList.toggle('active', b.dataset.drawer === kind);
    });

    if (!kind) {
      sheet.classList.add('hidden');
      return;
    }

    sheet.classList.remove('hidden');
    this.renderDrawer();
  }

  private showToast(msg: string): void {
    const old = this.shell.querySelector('.toast-bar');
    if (old) old.remove();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);

    const el = document.createElement('div');
    el.className = 'toast-bar';
    el.textContent = msg;
    this.shell.appendChild(el);
    this.toastTimer = window.setTimeout(() => el.remove(), 2200);
  }

  // === TOP HUD SYNC ===

  private syncTopHud(): void {
    const d = this.store.data;
    const p1 = this.engine.p1;
    const pal = p1.element.palette;

    const orb = document.getElementById('hud-portrait-orb');
    if (orb) {
      orb.style.background = `radial-gradient(circle at 32% 30%, ${pal.highlight}, ${pal.mid} 55%, ${pal.dark})`;
    }

    const setTxt = (id: string, txt: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    const setW = (id: string, pct: number) => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    };

    setTxt('hud-hero-lvl', `Nv.${d.heroLevel}`);
    setTxt('hud-gold-val', `${d.gold}`);
    setTxt('hud-dust-val', `${d.gemDust}`);
    setTxt('hud-sp-val', `${d.skillPoints}`);

    setW('bar-hp', (p1.hp / p1.maxHp) * 100);
    setW('bar-ult', p1.ultCharge);
    setW('bar-xp', (d.heroXp / getXpForNextLevel(d.heroLevel)) * 100);

    const plaque = document.getElementById('hud-stage-plaque');
    const exitBtn = document.getElementById('btn-exit-mode');
    if (plaque) {
      if (this.engine.mode === 'coliseum') {
        const t = d.tournament;
        plaque.textContent = `COLISEU D${t.difficulty} · ${t.currentRound}/${COLISEUM_ROUNDS}`;
      } else if (this.engine.mode === 'gem_mine') {
        plaque.textContent = `MINA · ${Math.ceil(Math.max(0, this.engine.gemMineTimer))}s`;
      } else {
        plaque.textContent = `ANDAR ${d.floor}`;
      }
    }
    if (exitBtn) exitBtn.classList.toggle('hidden', this.engine.mode === 'farm');

    const skDock = document.getElementById('dock-skills');
    if (skDock) {
      const hasDot = skDock.querySelector('.dock-dot');
      if (d.skillPoints > 0 && !hasDot) {
        const dot = document.createElement('span');
        dot.className = 'dock-dot';
        skDock.appendChild(dot);
      } else if (d.skillPoints === 0 && hasDot) {
        hasDot.remove();
      }
    }

    const meta = document.getElementById('hud-meta-strip');
    if (!meta) return;

    if (this.engine.mode === 'coliseum' && this.engine.p2) {
      const p2 = this.engine.p2;
      const p2Pct = Math.round((p2.hp / p2.maxHp) * 100);
      meta.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;color:${pal.light}">
          ${elemIco(p1.elementId, 11)} ${p1.loadout.weaponName} +${p1.loadout.weaponUpgrade} (${p1.hp})
        </span>
        <div style="display:flex;align-items:center;gap:5px">
          <span style="display:inline-flex;align-items:center;gap:3px;color:${this.engine.coliseumIsBoss ? '#dfbe82' : '#d94646'}">
            ${this.engine.coliseumIsBoss ? uiIco('boss_skull', 11) : ''} ${this.engine.coliseumOpponentName} (${p2.hp})
          </span>
          <div style="width:48px;height:6px;background:#0d0b0b;border:1px solid #4c3f30">
            <div style="height:100%;width:${p2Pct}%;background:#d94646"></div>
          </div>
        </div>
      `;
    } else {
      const w = this.engine.waveInFloor;
      const pips = [1, 2, 3, 4]
        .map((n) => `<span class="wave-pip ${n === 4 ? 'boss' : ''} ${w >= n ? 'done' : ''}"></span>`)
        .join('');
      meta.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:4px;color:${pal.light}">
          ${elemIco(p1.elementId, 11)} ${p1.loadout.weaponName} +${p1.loadout.weaponUpgrade} · ${uiIco('power', 11)} ${this.store.getBuildPower()}
        </span>
        <div class="wave-pips">
          <span>${this.engine.mode === 'gem_mine' ? 'GEODOS' : w === 4 ? 'CHEFE' : `ONDA ${w}/3`}</span>
          ${this.engine.mode === 'farm' ? pips : ''}
        </div>
      `;
    }
  }

  // === GAVETAS ===

  private renderDrawer(): void {
    const titleEl = document.getElementById('drawer-title')!;
    const body = document.getElementById('drawer-body')!;

    if (this.openDrawer === 'status') {
      titleEl.innerHTML = `${uiIco('tab_status', 14)} STATUS & EQUIPAMENTOS`;
      this.renderStatusDrawer(body);
    } else if (this.openDrawer === 'build') {
      titleEl.innerHTML = `${uiIco('tab_build', 14)} ARSENAL, ALMAS & FORJA (+12)`;
      this.renderBuildDrawer(body);
    } else if (this.openDrawer === 'gems') {
      titleEl.innerHTML = `${uiIco('tab_gems', 14)} GEMAS, FUSÃO & MINA`;
      this.renderGemsDrawer(body);
    } else if (this.openDrawer === 'skills') {
      titleEl.innerHTML = `${uiIco('tab_skills', 14)} ÁRVORE DE TALENTOS`;
      this.renderSkillsDrawer(body);
    } else if (this.openDrawer === 'shop') {
      titleEl.innerHTML = `${uiIco('tab_shop', 14)} MERCADOR & BAÚS`;
      this.renderShopDrawer(body);
    } else if (this.openDrawer === 'coliseum') {
      titleEl.innerHTML = `${uiIco('tab_coliseum', 14)} TORNEIO DO COLISEU`;
      this.renderColiseumDrawer(body);
    }
  }

  // --- GAVETA 1: REFERÊNCIA #3 (PAPERDOLL MMORPG + BP + SLOTS +12 + SOC. + FICHA COMPLETA) ---

  private renderStatusDrawer(body: HTMLElement): void {
    const d = this.store.data;
    const l = this.store.computePlayerLoadout();
    const el = getElement(l.elementId);
    const eq = d.equipped;

    const wItem = this.store.getItem(eq.weaponUid);
    const aItem = this.store.getItem(eq.armorUid);
    const rItem = this.store.getItem(eq.ringUid);
    const mItem = this.store.getItem(eq.amuletUid);
    const sItem = this.store.getItem(eq.soulUid);

    const renderRpgSlot = (slot: EquipSlot, label: string, item: OwnedItem | null) => {
      const col = item ? RARITY_META[item.rarity].color : '#4c3f30';
      return `
        <button class="rpg-slot-box ${item ? '' : 'empty'}" style="border-color:${col}" data-jump-slot="${slot}" title="Abrir ${label}">
          ${item ? `<span class="rpg-plus-badge">+${item.upgrade}</span>` : ''}
          ${item ? itemIco(item, 26) : slotPlaceholderIco(slot, 22)}
          <span class="rpg-slot-tag">${label}</span>
        </button>
      `;
    };

    const socBoxes: string[] = [];
    if (wItem) {
      for (let i = 0; i < wItem.gemSlots; i++) {
        const gUid = wItem.socketedGemUids[i];
        const gem = gUid ? this.store.getGem(gUid) : null;
        socBoxes.push(`
          <button class="rpg-soc-box" style="border-color:${gem ? GEM_CATALOG[gem.kind].color : '#4c3f30'}" data-jump-gems="1" title="Abrir Gemas">
            ${gem ? gemIco(gem.kind, gem.tier, 14) : uiIco('socket_empty', 12)}
            <span>${gem ? `T${gem.tier}` : 'Soc.'}</span>
          </button>
        `);
      }
    }

    const activeSkills = this.engine.getActiveSkills();
    const nextXp = getXpForNextLevel(d.heroLevel);
    const bp = this.store.getBuildPower();

    body.innerHTML = `
      <div class="rpg-char-sheet">
        <!-- ESQUERDA: PAPERDOLL + BP + EQUIPAMENTOS COM +12 + SOC. -->
        <div class="rpg-paperdoll-pane df-frame">
          <div class="rpg-pd-topbar">
            <span class="bp-emblem">${uiIco('power', 11)} BP ${bp}</span>
            <span class="rpg-hero-title">Conjurador</span>
          </div>

          <div class="rpg-pd-body">
            <div class="rpg-pd-col">
              ${renderRpgSlot('weapon', 'ARMA', wItem)}
              ${renderRpgSlot('armor', 'ARMAD', aItem)}
              ${renderRpgSlot('ring', 'ANEL', rItem)}
            </div>

            <div class="rpg-hero-pedestal">
              <div class="rpg-hero-aura" style="background:radial-gradient(circle, ${el.palette.mid}44 0%, transparent 72%)">
                <div class="rpg-hero-sphere" style="background:radial-gradient(circle at 32% 30%,${el.palette.highlight},${el.palette.mid} 55%,${el.palette.dark})"></div>
              </div>
              <div class="rpg-pedestal-base"></div>
              <span class="rpg-elem-pill" style="border-color:${el.palette.mid}">
                ${elemIco(l.elementId, 11)}
                <span style="color:${el.palette.light}">${el.shortName}</span>
              </span>
              <span style="font-size:6.5px;color:#9e9384">${l.archetype.toUpperCase()}</span>
            </div>

            <div class="rpg-pd-col">
              ${renderRpgSlot('soul', 'ALMA', sItem)}
              ${renderRpgSlot('amulet', 'AMUL', mItem)}
              <button class="rpg-slot-box" style="border-color:#7f6849" data-jump-coliseum="1" title="Torneio do Coliseu">
                ${uiIco('tab_coliseum', 22)}
                <span class="rpg-slot-tag">D${d.tournament.difficulty}</span>
              </button>
            </div>
          </div>

          <div class="rpg-soc-row">
            ${socBoxes.join('')}
          </div>
        </div>

        <!-- DIREITA: FICHA DE ATRIBUTOS ESTILO MMORPG CLÁSSICO -->
        <div class="rpg-stats-pane df-frame">
          <div class="rpg-stats-head">
            <span>Nv.${d.heroLevel}</span>
            <span style="font-size:7px;color:#72db8e">XP ${d.heroXp}/${nextXp}</span>
          </div>

          <div class="rpg-stat-line"><span>HP Máx</span><strong>${el.maxHp + l.bonusHp}</strong></div>
          <div class="rpg-stat-line"><span>Escudo</span><strong>${el.startShield + l.bonusShield}</strong></div>
          <div class="rpg-stat-line"><span>Ataque</span><strong>${Math.round(l.damageMult * 100)}%</strong></div>
          <div class="rpg-stat-line"><span>Vel. Cast</span><strong>${Math.round(l.castSpeedMult * 100)}%</strong></div>
          <div class="rpg-stat-line"><span>Projéteis</span><strong>${1 + l.extraProjectiles}x</strong></div>

          <div class="rpg-stats-sep"></div>

          <div class="rpg-stat-line"><span>Crítico</span><strong style="color:#ffe07d">${Math.round(l.critChance * 100)}%</strong></div>
          <div class="rpg-stat-line"><span>Vampirismo</span><strong style="color:#ff8a95">${Math.round(l.lifesteal * 100)}%</strong></div>
          <div class="rpg-stat-line"><span>Vel. Arena</span><strong>${Math.round(l.moveSpeedMult * 100)}%</strong></div>
          <div class="rpg-stat-line"><span>Carga Ult</span><strong style="color:#7cc5f5">${Math.round(l.ultChargeMult * 100)}%</strong></div>

          <div class="rpg-stats-sep"></div>

          <div class="rpg-stat-line"><span>Ouro PvE</span><strong style="color:${l.mobGoldLevel > 0 ? '#dfbe82' : '#9e9384'}">${l.mobGoldLevel > 0 ? `Nv.${l.mobGoldLevel}` : 'Bloq.'}</strong></div>
          <div class="rpg-stat-line"><span>Baús PvE</span><strong style="color:${l.chestHunterLevel > 0 ? '#c47cf0' : '#9e9384'}">${l.chestHunterLevel > 0 ? `Nv.${l.chestHunterLevel}` : 'Chefe'}</strong></div>
          <div class="rpg-stat-line">
            <span>Andar ${d.floor}/${d.maxFloor}</span>
            ${
              d.maxFloor > 1
                ? `<span style="display:inline-flex;gap:3px">
                     <button class="tiny-tool" style="min-height:15px;padding:0 4px" id="btn-floor-prev">&lt;</button>
                     <button class="tiny-tool" style="min-height:15px;padding:0 4px" id="btn-floor-next">&gt;</button>
                   </span>`
                : `<strong>A1</strong>`
            }
          </div>
        </div>
      </div>

      <!-- SKILLS ATIVAS DA ARMA EQUIPADA -->
      <div class="df-frame" style="padding:6px 7px">
        <div style="font-size:7px;color:#dfbe82;margin-bottom:5px;display:flex;justify-content:space-between">
          <span>TECNICAS ATIVAS DA ARMA</span>
          <span style="color:#9e9384">TECLAS [1] [2] [3]</span>
        </div>
        <div class="rpg-skill-preview-row">
          ${activeSkills
            .map(
              (s, idx) => `
                <div class="rpg-skill-preview-card">
                  ${activeSkillIco(s.id, 24)}
                  <div style="min-width:0">
                    <div style="font-size:7px;color:${s.color};font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">[${idx + 1}] ${s.shortName}</div>
                    <div style="font-size:6.5px;color:#9e9384">CD ${s.cooldown}s</div>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-jump-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.buildSlotFilter = btn.dataset.jumpSlot as EquipSlot;
        this.selectedItemUid = null;
        this.audio.playClick();
        this.toggleDrawer('build');
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-jump-gems]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playClick();
        this.toggleDrawer('gems');
      });
    });

    body.querySelector('[data-jump-coliseum]')?.addEventListener('click', () => {
      this.audio.playClick();
      this.toggleDrawer('coliseum');
    });

    body.querySelector('#btn-floor-prev')?.addEventListener('click', () => {
      this.store.setFloor(this.store.data.floor - 1);
      this.engine.startInfiniteFarm();
    });

    body.querySelector('#btn-floor-next')?.addEventListener('click', () => {
      this.store.setFloor(this.store.data.floor + 1);
      this.engine.startInfiniteFarm();
    });
  }

  // --- GAVETA 2: BUILD (5 SLOTS: ARMA, ARMADURA, ANEL, AMULETO, ALMA) ---

  private renderBuildDrawer(body: HTMLElement): void {
    const eq = this.store.data.equipped;
    const slots: { slot: EquipSlot; lbl: string; item: OwnedItem | null }[] = [
      { slot: 'weapon', lbl: 'ARMA', item: this.store.getItem(eq.weaponUid) },
      { slot: 'armor', lbl: 'ARMAD', item: this.store.getItem(eq.armorUid) },
      { slot: 'ring', lbl: 'ANEL', item: this.store.getItem(eq.ringUid) },
      { slot: 'amulet', lbl: 'AMUL', item: this.store.getItem(eq.amuletUid) },
      { slot: 'soul', lbl: 'ALMA', item: this.store.getItem(eq.soulUid) },
    ];

    const items = this.store.getItemsBySlot(this.buildSlotFilter);
    let sel = this.store.getItem(this.selectedItemUid);
    if (!sel || sel.slot !== this.buildSlotFilter) {
      sel = items[0] ?? null;
      this.selectedItemUid = sel?.uid ?? null;
    }

    const emptyHint =
      this.buildSlotFilter === 'soul'
        ? 'Nenhuma Alma Lendária ainda! Conclua as 5 rodadas do Torneio do Coliseu para conquistar sua 1ª Alma.'
        : 'Sem itens neste slot. Abra Baús no Mercador ou evolua Caçador de Baús na Árvore!';

    const inspectorHtml = sel
      ? this.buildItemInspectorHtml(sel)
      : `<div class="df-frame inspector"><div class="inspector-desc">${emptyHint}</div></div>`;

    body.innerHTML = `
      <div class="slots-5">
        ${slots
          .map((s) => {
            const col = s.item ? RARITY_META[s.item.rarity].color : '#4c3f30';
            return `
              <button class="df-frame slot-tile ${this.buildSlotFilter === s.slot ? 'active' : ''}" style="border-color:${col}" data-b-slot="${s.slot}">
                ${s.item ? itemIco(s.item, 22) : slotPlaceholderIco(s.slot, 22)}
                <span style="font-size:6.5px;color:#9e9384">${s.lbl}</span>
                <span style="font-size:7px;color:${col}">${s.item ? `+${s.item.upgrade}` : '—'}</span>
              </button>
            `;
          })
          .join('')}
      </div>

      ${inspectorHtml}
      <div class="df-rule"></div>

      <div class="card-grid-2">
        ${items
          .map((it) => {
            const rar = RARITY_META[it.rarity];
            const isEq = this.store.isEquipped(it.uid);
            const isSel = sel?.uid === it.uid;
            const sub = it.element
              ? `<span style="color:${getElement(it.element).palette.light}">${getElement(it.element).shortName}</span> · +${it.upgrade}`
              : it.soulTier
              ? `Coliseu D${it.soulTier} · +${it.upgrade}`
              : `${rar.label} · +${it.upgrade}`;
            return `
              <button class="df-frame item-card ${isSel ? 'sel' : ''}" style="border-color:${rar.color}" data-b-item="${it.uid}">
                ${isEq ? `<span class="eq-tag">EQ</span>` : ''}
                <div class="item-ico">
                  ${itemIco(it, 22)}
                  ${it.upgrade > 0 ? `<span class="rpg-plus-badge">+${it.upgrade}</span>` : ''}
                </div>
                <div class="item-info">
                  <div class="item-name">${it.name}</div>
                  <div class="item-sub">${sub}</div>
                </div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-b-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.buildSlotFilter = b.dataset.bSlot as EquipSlot;
        this.selectedItemUid = null;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-b-item]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedItemUid = b.dataset.bItem!;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelector('#btn-b-equip')?.addEventListener('click', () => {
      if (!this.selectedItemUid) return;
      const it = this.store.getItem(this.selectedItemUid);
      this.store.equipItem(this.selectedItemUid);
      this.engine.syncLiveBuild();
      this.renderSkillHotbar();
      this.audio.playHeal();
      this.showToast(
        it?.element
          ? `Elemento e Skills atualizados: ${getElement(it.element).name.toUpperCase()}`
          : `${it?.name ?? 'Item'} equipado!`
      );
    });

    body.querySelector('#btn-b-upg')?.addEventListener('click', () => {
      if (!this.selectedItemUid) return;
      const res = this.store.upgradeItem(this.selectedItemUid);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.audio.playUltimate();
      }
      this.showToast(res.msg);
    });

    body.querySelector('#btn-b-sell')?.addEventListener('click', () => {
      if (!this.selectedItemUid) return;
      const res = this.store.sellItem(this.selectedItemUid);
      if (res.ok) {
        this.selectedItemUid = null;
        this.audio.playClick();
        this.showToast(`Vendido por +${res.gold} Ouro`);
      }
    });
  }

  private buildItemInspectorHtml(it: OwnedItem): string {
    const rar = RARITY_META[it.rarity];
    const st = getEffectiveItemStats(it);
    const isEq = this.store.isEquipped(it.uid);
    const upgCost = getUpgradeCost(it);
    const sellVal = getSellValue(it);

    const parts: string[] = [];
    if (st.bonusHp) parts.push(`+${st.bonusHp} HP`);
    if (st.bonusShield) parts.push(`+${st.bonusShield} Esc`);
    if (st.damageMult) parts.push(`+${Math.round(st.damageMult * 100)}% Dano`);
    if (st.castSpeedMult) parts.push(`+${Math.round(st.castSpeedMult * 100)}% Cast`);
    if (st.ultChargeMult) parts.push(`+${Math.round(st.ultChargeMult * 100)}% Ult`);
    if (st.lifesteal) parts.push(`+${Math.round(st.lifesteal * 100)}% Dreno`);
    if (st.critChance) parts.push(`+${Math.round(st.critChance * 100)}% Crit`);
    if (st.extraProjectiles) parts.push(`+${st.extraProjectiles} Proj`);

    const subLine = it.element
      ? `Elemento: <strong style="color:${getElement(it.element).palette.light}">${getElement(it.element).name}</strong> (${it.archetype}) · Gemas: ${it.socketedGemUids.length}/${it.gemSlots}<br/>`
      : it.slot === 'soul'
      ? `<strong style="color:#dfbe82">Relíquia Exclusiva do Coliseu (Dificuldade ${it.soulTier})</strong><br/>`
      : '';

    return `
      <div class="df-frame inspector" style="border-color:${rar.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${rar.color};display:inline-flex;align-items:center;gap:6px">
            ${itemIco(it, 20)} ${it.name} +${it.upgrade}/${MAX_WEAPON_UPGRADE}
          </span>
          <span style="font-size:8px;color:${rar.color}">${rar.label.toUpperCase()}</span>
        </div>
        <div class="inspector-desc">${subLine}${parts.join(' · ')}</div>
        <div class="inspector-btns">
          ${!isEq ? `<button class="df-btn small emerald" id="btn-b-equip">EQUIPAR</button>` : `<button class="df-btn small" disabled>EQUIPADO</button>`}
          <button class="df-btn small gold" id="btn-b-upg" ${it.upgrade >= MAX_WEAPON_UPGRADE || this.store.data.gold < upgCost ? 'disabled' : ''}>
            ${uiIco('anvil', 12)} FORJAR +1 (${upgCost} ${uiIco('gold', 10)})
          </button>
          ${!isEq && it.slot !== 'soul' ? `<button class="df-btn small crimson" id="btn-b-sell">+${sellVal} ${uiIco('gold', 10)}</button>` : ''}
        </div>
      </div>
    `;
  }

  // --- GAVETA 3: GEMAS + FUSÃO (3 -> PRÓXIMO TIER) + MINA ---

  private renderGemsDrawer(body: HTMLElement): void {
    const weapon = this.store.getEquippedWeapon();
    const rar = RARITY_META[weapon.rarity];
    const fusibles = this.store.getFusibleGemGroups();

    const socketsHtml: string[] = [];
    for (let i = 0; i < weapon.gemSlots; i++) {
      const gUid = weapon.socketedGemUids[i];
      const gem = gUid ? this.store.getGem(gUid) : null;
      if (gem) {
        const gm = GEM_CATALOG[gem.kind];
        socketsHtml.push(`
          <button class="df-frame gem-socket" style="border-color:${gm.color}" data-unsocket="${i}">
            <div>${gemIco(gem.kind, gem.tier, 22)}</div>
            <div style="color:${gm.color}">${gm.name} T${gem.tier}</div>
            <div style="font-size:7px;color:#9e9384">${formatGemBonus(gem)}</div>
          </button>
        `);
      } else {
        socketsHtml.push(`
          <div class="df-frame gem-socket" style="opacity:0.65">
            <div>${uiIco('socket_empty', 20)}</div>
            <div style="color:#9e9384">Slot ${i + 1}</div>
          </div>
        `);
      }
    }

    const fusionHtml =
      fusibles.length > 0
        ? `
          <div class="df-frame row-card" style="border-color:#dfbe82">
            <div class="row-left">
              ${uiIco('fuse', 24)}
              <div>
                <div class="row-title">Fusão de Gemas Disponível!</div>
                <div class="row-sub">Combine 3 gemas iguais para evoluir o Tier</div>
              </div>
            </div>
            <button class="df-btn small gold" data-fuse-kind="${fusibles[0].kind}" data-fuse-tier="${fusibles[0].tier}">
              3x ${gemIco(fusibles[0].kind, fusibles[0].tier, 13)} &gt; T${fusibles[0].tier + 1}
            </button>
          </div>
        `
        : '';

    const gemsGridHtml = this.store.data.gems
      .map((g) => {
        const gm = GEM_CATALOG[g.kind];
        const host = this.store.isGemSocketedAnywhere(g.uid);
        return `
          <button class="df-frame item-card" style="border-color:${gm.color}" data-socket-gem="${g.uid}">
            ${host ? `<span class="eq-tag">${host.uid === weapon.uid ? 'ARMA' : 'OUTRA'}</span>` : ''}
            <div class="item-ico">${gemIco(g.kind, g.tier, 22)}</div>
            <div class="item-info">
              <div class="item-name" style="color:${gm.color}">${gm.name} ${GEM_TIER_NAMES[g.tier]}</div>
              <div class="item-sub">${formatGemBonus(g)}</div>
            </div>
          </button>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="df-frame row-card">
        <div class="row-left">
          ${uiIco('pickaxe', 24)}
          <div>
            <div class="row-title">Mina Cristalina (20s)</div>
            <div class="row-sub">Farme Geodos para Fragmentos e Gemas</div>
          </div>
        </div>
        <button class="df-btn small royal" id="btn-start-mine" ${this.engine.mode === 'gem_mine' ? 'disabled' : ''}>
          ${this.engine.mode === 'gem_mine' ? 'ATIVO' : 'ENTRAR'}
        </button>
      </div>

      <div class="df-frame row-card">
        <div class="row-left">
          ${uiIco('shard', 24)}
          <div>
            <div class="row-title">Lapidar Gema</div>
            <div class="row-sub">Fragmentos: ${this.store.data.gemDust} · 3 iguais fundem p/ T2/T3</div>
          </div>
        </div>
        <button class="df-btn small gold" id="btn-craft-gem" ${this.store.data.gemDust < GEM_CRAFT_COST ? 'disabled' : ''}>
          ${uiIco('shard', 12)} ${GEM_CRAFT_COST}
        </button>
      </div>

      ${fusionHtml}

      <div style="font-size:8px;color:${rar.color};display:flex;align-items:center;gap:5px">
        ${itemIco(weapon, 16)} Slots em ${weapon.name} (${weapon.socketedGemUids.length}/${weapon.gemSlots})
      </div>
      <div class="gem-sockets-row">${socketsHtml.join('')}</div>
      <div class="df-rule"></div>
      <div class="card-grid-2">${gemsGridHtml || '<div class="row-sub">Nenhuma gema ainda.</div>'}</div>
    `;

    body.querySelector('#btn-start-mine')?.addEventListener('click', () => {
      this.audio.playUltimate();
      this.engine.startGemMine();
      this.toggleDrawer(null);
      this.syncTopHud();
    });

    body.querySelector('#btn-craft-gem')?.addEventListener('click', () => {
      const res = this.store.craftGem();
      this.audio.playHeal();
      this.showToast(res.msg);
    });

    body.querySelectorAll<HTMLButtonElement>('[data-fuse-kind]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.fuseGems(
          b.dataset.fuseKind as GemKind,
          Number(b.dataset.fuseTier) as 1 | 2
        );
        if (res.ok) {
          this.engine.syncLiveBuild();
          this.audio.playUltimate();
        }
        this.showToast(res.msg);
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-unsocket]').forEach((b) => {
      b.addEventListener('click', () => {
        this.store.unsocketGemFromEquippedWeapon(Number(b.dataset.unsocket));
        this.engine.syncLiveBuild();
        this.audio.playClick();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-socket-gem]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.socketGemIntoEquippedWeapon(b.dataset.socketGem!);
        if (res.ok) {
          this.engine.syncLiveBuild();
          this.audio.playHeal();
        }
        this.showToast(res.msg);
      });
    });
  }

  // --- GAVETA 4: REFERÊNCIA #1 (ÁRVORE DE TALENTOS EM 3 ESPECIALIZAÇÕES + RESET + SETAS METÁLICAS) ---

  private renderSkillsDrawer(body: HTMLElement): void {
    const sp = this.store.data.skillPoints;
    const gold = this.store.data.gold;
    const selected = getSkillNode(this.selectedSkillId);
    const selLvl = this.store.data.skills[selected.id] ?? 0;
    const selUnlocked = this.store.isSkillUnlocked(selected.id);
    const selMaxed = selLvl >= selected.maxLevel;
    const selCost = getSkillCost(selected, selLvl);
    const useFreeSp = sp > 0 && selected.id !== 'multishot' && !selMaxed && selUnlocked;
    const canBuy = selUnlocked && !selMaxed && (useFreeSp || gold >= selCost);

    const renderTalentButton = (id: SkillId, showLabel = true) => {
      const n = getSkillNode(id);
      const lvl = this.store.data.skills[id] ?? 0;
      const unlocked = this.store.isSkillUnlocked(id);
      const isSel = id === selected.id;
      const stateCls = !unlocked ? 'locked' : lvl > 0 ? 'invested' : 'avail';
      return `
        <div style="display:flex;flex-direction:column;align-items:center">
          <button class="talent-node ${stateCls} ${isSel ? 'selected' : ''}" data-pick-skill="${id}" title="${n.name}">
            ${talentIco(id, 34)}
            <span class="talent-rank-badge">${lvl}/${n.maxLevel}</span>
          </button>
          ${showLabel ? `<span class="talent-node-lbl">${n.shortName}</span>` : ''}
        </div>
      `;
    };

    const branches: {
      key: 'destruction' | 'arcane' | 'bastion';
      title: string;
      colCls: string;
      nodes: [SkillId, SkillId, SkillId];
    }[] = [
      { key: 'destruction', title: 'Fúria', colCls: 'col-destruction', nodes: ['power', 'crit_mastery', 'multishot'] },
      { key: 'arcane', title: 'Arcano', colCls: 'col-arcane', nodes: ['attack_speed', 'ult_fury', 'arcane_surge'] },
      { key: 'bastion', title: 'Bastião', colCls: 'col-bastion', nodes: ['vitality', 'gold_harvest', 'chest_hunter'] },
    ];

    const columnsHtml = branches
      .map((b) => {
        const spent = this.store.getBranchPointsSpent(b.key);
        const arrow1Lit = this.store.isSkillUnlocked(b.nodes[1]);
        const arrow2Lit = this.store.isSkillUnlocked(b.nodes[2]);
        return `
          <div class="talent-col ${b.colCls}">
            <div class="talent-col-head">
              <div>
                <div class="talent-col-title">${b.title}</div>
                <div class="talent-col-pts">${spent} pts</div>
              </div>
              <button class="talent-reset-btn" data-reset-branch="${b.key}" ${spent === 0 ? 'disabled' : ''}>Reset</button>
            </div>
            <div class="talent-col-body">
              ${renderTalentButton(b.nodes[0])}
              <div class="talent-arrow ${arrow1Lit ? 'lit' : ''}"></div>
              ${renderTalentButton(b.nodes[1])}
              <div class="talent-arrow ${arrow2Lit ? 'lit' : ''}"></div>
              ${renderTalentButton(b.nodes[2])}
            </div>
          </div>
        `;
      })
      .join('');

    const reqText =
      !selUnlocked && selected.requires
        ? `<span style="color:#d94646">Bloqueado — Requer ${getSkillNode(selected.requires.id).shortName} Nv.${selected.requires.minLevel}</span>`
        : selected.descPerLevel;

    body.innerHTML = `
      <div class="df-frame talent-apex-bar">
        <div class="talent-apex-left">
          ${renderTalentButton('root_awaken', false)}
          <div>
            <div class="df-serif" style="font-size:9px;color:#f0cf85;font-weight:700">Despertar Rúnico (Raiz)</div>
            <div style="font-size:7px;color:#9e9384">Ouro e Baús PvE desbloqueiam no ramo Bastião</div>
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:8px;color:#72db8e;display:inline-flex;align-items:center;gap:3px">
            ${uiIco('sp', 12)} <strong>${sp} pts</strong>
          </div>
          <div style="font-size:6.5px;color:#9e9384">via Coliseu</div>
        </div>
      </div>

      <div class="talent-columns-3">
        ${columnsHtml}
      </div>

      <div class="df-frame inspector" style="border-color:${selected.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${selected.color};display:inline-flex;align-items:center;gap:6px">
            ${talentIco(selected.id, 20)} ${selected.name}
          </span>
          <span style="color:#e8cfa0">Nv. ${selLvl} / ${selected.maxLevel}</span>
        </div>
        <div class="inspector-desc">${reqText}</div>
        <button class="df-btn ${useFreeSp ? 'emerald' : 'gold'}" id="btn-upgrade-skill" ${!canBuy ? 'disabled' : ''}>
          ${
            selMaxed
              ? 'DOMÍNIO MÁXIMO'
              : !selUnlocked
              ? `${uiIco('lock', 12)} BLOQUEADO`
              : useFreeSp
              ? `${uiIco('sp', 12)} EVOLUIR COM PONTO (+1)`
              : `EVOLUIR (${selCost} ${uiIco('gold', 11)})`
          }
        </button>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-pick-skill]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSkillId = b.dataset.pickSkill as SkillId;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-reset-branch]').forEach((b) => {
      b.addEventListener('click', () => {
        const br = b.dataset.resetBranch as 'destruction' | 'arcane' | 'bastion';
        const res = this.store.resetSkillBranch(br);
        if (res.ok) {
          this.engine.syncLiveBuild();
          this.audio.playClick();
        }
        this.showToast(res.msg);
      });
    });

    body.querySelector('#btn-upgrade-skill')?.addEventListener('click', () => {
      const res = this.store.upgradeSkill(this.selectedSkillId);
      if (res.ok) {
        this.engine.syncLiveBuild();
        this.audio.playHeal();
      }
      this.showToast(res.msg);
    });
  }

  // --- GAVETA 5: LOJA DE ARMAS & BAÚS ---

  private renderShopDrawer(body: HTMLElement): void {
    const gold = this.store.data.gold;

    const chestsHtml = CHEST_CATALOG.map(
      (c) => `
        <div class="df-frame row-card" style="border-color:${c.color}">
          <div class="row-left">
            ${chestIco(c.id, 28)}
            <div>
              <div class="row-title" style="color:${c.color}">${c.name}</div>
              <div class="row-sub">${c.oddsText}</div>
            </div>
          </div>
          <button class="df-btn small gold" data-open-chest="${c.id}" data-cost="${c.cost}" ${gold < c.cost ? 'disabled' : ''}>
            ${uiIco('gold', 11)} ${c.cost}
          </button>
        </div>
      `
    ).join('');

    const offersHtml = this.store.data.shopOffers
      .map((off) => {
        const tpl = getTemplate(off.templateId);
        const rar = RARITY_META[off.rarity];
        const el = tpl.element ? getElement(tpl.element) : null;
        return `
          <div class="df-frame row-card" style="border-color:${rar.color}">
            <div class="row-left">
              ${itemIco({ templateId: tpl.id, slot: tpl.slot, element: tpl.element, archetype: tpl.archetype }, 26)}
              <div>
                <div class="row-title" style="color:${rar.color}">${tpl.name}</div>
                <div class="row-sub">${rar.label}${el ? ` · ${el.name}` : ''} · ${rar.gemSlots} slot(s) gema</div>
              </div>
            </div>
            <button class="df-btn small royal" data-buy-offer="${off.id}" ${off.purchased || gold < off.price ? 'disabled' : ''}>
              ${off.purchased ? 'PAGO' : `${uiIco('gold', 11)} ${off.price}`}
            </button>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="subtabs">
        <button class="df-btn small ${this.shopSubTab === 'chests' ? 'gold' : ''}" id="tab-chests">${chestIco('lendario', 14)} BAÚS</button>
        <button class="df-btn small ${this.shopSubTab === 'weapons' ? 'gold' : ''}" id="tab-weapons">${uiIco('tab_build', 14)} ARMAS</button>
      </div>
      ${
        this.shopSubTab === 'chests'
          ? `<div class="list-stack">${chestsHtml}</div>`
          : `
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:8px;color:#9e9384">Estoque do Mercador</span>
              <button class="df-btn small" id="btn-refresh-shop" ${gold < 40 ? 'disabled' : ''}>Reabastecer (40 ${uiIco('gold', 10)})</button>
            </div>
            <div class="list-stack">${offersHtml}</div>
          `
      }
    `;

    body.querySelector('#tab-chests')?.addEventListener('click', () => {
      this.shopSubTab = 'chests';
      this.audio.playClick();
      this.renderDrawer();
    });
    body.querySelector('#tab-weapons')?.addEventListener('click', () => {
      this.shopSubTab = 'weapons';
      this.audio.playClick();
      this.renderDrawer();
    });

    body.querySelectorAll<HTMLButtonElement>('[data-open-chest]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.openChest(b.dataset.openChest as ChestCategory, Number(b.dataset.cost));
        if (res.ok && res.item) {
          this.audio.playUltimate();
          this.showItemRevealModal('RECOMPENSA DO BAÚ', res.item);
        } else {
          this.showToast(res.msg);
        }
      });
    });

    body.querySelectorAll<HTMLButtonElement>('[data-buy-offer]').forEach((b) => {
      b.addEventListener('click', () => {
        const res = this.store.buyShopOffer(b.dataset.buyOffer!);
        if (res.ok && res.item) {
          this.audio.playUltimate();
          this.showItemRevealModal('ARMA ADQUIRIDA', res.item);
        } else {
          this.showToast(res.msg);
        }
      });
    });

    body.querySelector('#btn-refresh-shop')?.addEventListener('click', () => {
      const res = this.store.refreshShop();
      this.audio.playClick();
      this.showToast(res.msg);
    });
  }

  // --- GAVETA 6: TORNEIO DO COLISEU (5 RODADAS + BOSS + XP + ALMA LENDÁRIA) ---

  private renderColiseumDrawer(body: HTMLElement): void {
    const t = this.store.data.tournament;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][t.difficulty - 1] ?? `${t.difficulty}`;
    const opp = this.store.buildTournamentOpponent();
    const oppEl = getElement(opp.loadout.elementId);
    const pLoadout = this.store.computePlayerLoadout();
    const pEl = getElement(pLoadout.elementId);

    const estXp = Math.round(
      (42 + t.currentRound * 22) * (1 + (t.difficulty - 1) * 0.45) * (opp.isBoss ? 1.8 : 1)
    );
    const estGold = Math.round(
      (45 + t.currentRound * 24) * (1 + (t.difficulty - 1) * 0.5) * (opp.isBoss ? 2.0 : 1)
    );

    const bracketHtml = t.roundElements
      .map((elId, idx) => {
        const rNum = idx + 1;
        const e = getElement(elId);
        const done = rNum < t.currentRound;
        const current = rNum === t.currentRound;
        const isBoss = rNum === COLISEUM_ROUNDS;
        return `
          <div class="df-frame bracket-node ${done ? 'done' : ''} ${current ? 'current' : ''} ${isBoss ? 'boss-round' : ''}">
            <div style="font-size:7.5px;color:${isBoss ? '#dfbe82' : '#cfc6b8'};display:inline-flex;align-items:center;gap:2px">
              ${isBoss ? uiIco('boss_skull', 11) : ''} ${isBoss ? 'BOSS' : `R${rNum}`}
            </div>
            <div>${elemIco(elId, 18)}</div>
            <div style="font-size:6.5px;color:${done ? '#56c473' : e.palette.light}">${done ? 'OK' : e.shortName}</div>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="df-frame row-card" style="border-color:#c8ab78">
        <div class="row-left">
          ${uiIco('tab_coliseum', 26)}
          <div>
            <div class="row-title">Torneio do Coliseu · Dificuldade ${roman}</div>
            <div class="row-sub">Fonte exclusiva de <strong>XP</strong> e <strong>Almas Lendárias</strong>!</div>
          </div>
        </div>
        <span style="font-size:8px;color:#dfbe82">Concl.: ${t.completions}</span>
      </div>

      <div class="bracket-row">${bracketHtml}</div>

      <div class="df-frame inspector" style="border-color:${opp.isBoss ? '#df4b4b' : '#c8ab78'}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${opp.isBoss ? '#df4b4b' : '#e8cfa0'};display:inline-flex;align-items:center;gap:5px">
            ${opp.isBoss ? uiIco('boss_skull', 14) : uiIco('tab_build', 14)} ${opp.name} (${oppEl.name})
          </span>
          <span style="font-size:8px;color:#9e9384">Rodada ${t.currentRound}/${COLISEUM_ROUNDS}</span>
        </div>
        <div class="inspector-desc">
          Escala com sua Build (<strong style="color:${pEl.palette.light}">${pLoadout.weaponName} +${pLoadout.weaponUpgrade}</strong>).<br/>
          Prêmio da Rodada: <strong style="color:#56c473">${uiIco('xp', 10)} +${estXp} XP</strong> · <strong style="color:#dfbe82">${uiIco('gold', 10)} +${estGold}</strong><br/>
          <span style="color:#dfbe82">${itemIco({ slot: 'soul', soulTier: t.difficulty }, 12)} Ao vencer o Boss Final (R5): <strong>ALMA LENDÁRIA TIER ${roman}</strong> + Reseta na Dificuldade ${t.difficulty + 1}!</span>
        </div>
        <div class="inspector-btns">
          <button class="df-btn ${opp.isBoss ? 'crimson' : 'gold'}" id="btn-col-fight" ${this.engine.mode === 'coliseum' ? 'disabled' : ''}>
            ${opp.isBoss ? `${uiIco('boss_skull', 13)} DESAFIAR BOSS FINAL` : `${uiIco('tab_build', 13)} LUTAR RODADA ${t.currentRound}/5`}
          </button>
          ${
            t.currentRound > 1
              ? `<button class="df-btn small" id="btn-col-reset" style="flex:0 0 auto">Reset</button>`
              : ''
          }
        </div>
      </div>
    `;

    body.querySelector('#btn-col-fight')?.addEventListener('click', () => {
      this.audio.playUltimate();
      this.engine.startColiseumTournament();
      this.toggleDrawer(null);
      this.syncTopHud();
      this.renderSkillHotbar();
    });

    body.querySelector('#btn-col-reset')?.addEventListener('click', () => {
      this.store.resetTournamentRound();
      this.audio.playClick();
      this.showToast('Chave do Torneio reiniciada na Rodada 1');
    });
  }

  // === MODAIS DARK FANTASY ===

  private showItemRevealModal(title: string, item: OwnedItem): void {
    const rar = RARITY_META[item.rarity];
    const elTxt = item.element ? ` · ${getElement(item.element).name}` : '';
    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.innerHTML = `
      <div class="df-frame modal-card" style="border-color:${rar.color}">
        <h2 class="modal-title" style="color:${rar.color}">${title}</h2>
        <div class="df-rule"></div>
        <div style="padding:4px">${itemIco(item, 44)}</div>
        <div class="df-serif" style="font-size:12px;font-weight:700;color:${rar.color}">${item.name}</div>
        <div style="font-size:8px;color:#cfc6b8">${rar.label.toUpperCase()}${elTxt}<br/>${item.description}</div>
        <div style="display:flex;gap:6px;width:100%;margin-top:4px">
          <button class="df-btn emerald" style="flex:1" id="rev-equip">EQUIPAR</button>
          <button class="df-btn" style="flex:1" id="rev-ok">GUARDAR</button>
        </div>
      </div>
    `;
    overlay.querySelector('#rev-equip')?.addEventListener('click', () => {
      this.store.equipItem(item.uid);
      this.engine.syncLiveBuild();
      this.renderSkillHotbar();
      this.audio.playHeal();
      overlay.remove();
      this.showToast(`${item.name} equipado!`);
    });
    overlay.querySelector('#rev-ok')?.addEventListener('click', () => overlay.remove());
    this.shell.appendChild(overlay);
  }

  private showColiseumResultModal(winner: Side): void {
    if (this.engine.mode !== 'coliseum') return;
    const won = winner === 'p1';
    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';

    if (won) {
      const rew = this.store.recordColiseumRoundVictory();
      const soul = rew.soulAwarded;

      const soulBlock = soul
        ? `
          <div class="df-frame" style="width:100%;padding:9px;border-color:#dfbe82;background:#1c1714">
            <div style="font-size:8px;color:#dfbe82;display:inline-flex;align-items:center;gap:4px">
              ${uiIco('tab_coliseum', 12)} RECOMPENSA DO BOSS FINAL
            </div>
            <div style="margin:6px 0">${itemIco(soul, 44)}</div>
            <div class="df-serif" style="font-size:11px;color:#e8cfa0;font-weight:700">${soul.name}</div>
            <div style="font-size:7.5px;color:#cfc6b8;margin-top:2px">${soul.description}</div>
            <button class="df-btn small emerald" id="col-equip-soul" style="margin-top:6px;width:100%">EQUIPAR ALMA AGORA</button>
          </div>
        `
        : '';

      overlay.innerHTML = `
        <div class="df-frame modal-card" style="border-color:${soul ? '#dfbe82' : '#56c473'}">
          <h2 class="modal-title" style="color:${soul ? '#dfbe82' : '#56c473'}">
            ${soul ? 'TORNEIO CONCLUÍDO!' : 'RODADA VENCIDA!'}
          </h2>
          <div class="df-rule"></div>
          <div style="font-size:9px;color:#cfc6b8;line-height:1.6">
            <strong style="color:#56c473">${uiIco('xp', 11)} +${rew.xpEarned} XP</strong> ·
            <strong style="color:#dfbe82">${uiIco('gold', 11)} +${rew.goldEarned}</strong> ·
            <strong style="color:#7cc5f5">${uiIco('shard', 11)} +${rew.gemDustEarned}</strong>
            ${rew.leveledUp ? `<br/><strong style="color:#e8cfa0">${uiIco('sp', 11)} SUBIU PARA NÍVEL ${rew.newLevel}! (+1 Ponto)</strong>` : ''}
            ${soul ? `<br/><span style="color:#dfbe82">Torneio reiniciado na Dificuldade ${rew.nextDifficulty}!</span>` : ''}
          </div>
          ${soulBlock}
          <div style="display:flex;gap:6px;width:100%;margin-top:4px">
            <button class="df-btn gold" style="flex:1" id="col-next">
              ${soul ? `COLISEU D${rew.nextDifficulty}` : `RODADA ${this.store.data.tournament.currentRound}/5`}
            </button>
            <button class="df-btn royal" style="flex:1" id="col-farm">${uiIco('return', 11)} FARM PVE</button>
          </div>
        </div>
      `;

      if (soul) {
        overlay.querySelector('#col-equip-soul')?.addEventListener('click', (ev) => {
          this.store.equipItem(soul.uid);
          this.engine.syncLiveBuild();
          this.audio.playHeal();
          const btn = ev.currentTarget as HTMLButtonElement;
          btn.textContent = 'ALMA EQUIPADA!';
          btn.disabled = true;
        });
      }

      overlay.querySelector('#col-next')?.addEventListener('click', () => {
        overlay.remove();
        this.engine.startColiseumTournament();
        this.syncTopHud();
      });
    } else {
      overlay.innerHTML = `
        <div class="df-frame modal-card" style="border-color:#d94646">
          <h2 class="modal-title" style="color:#d94646">DERROTA NO COLISEU</h2>
          <div class="df-rule"></div>
          <div style="font-size:9px;color:#cfc6b8;line-height:1.5">
            O adversário prevaleceu.<br/>
            Use as 3 habilidades da arma no momento certo, troque o elemento para counter ou reforce sua Build!
          </div>
          <div style="display:flex;gap:6px;width:100%;margin-top:4px">
            <button class="df-btn gold" style="flex:1" id="col-retry">TENTAR DE NOVO</button>
            <button class="df-btn royal" style="flex:1" id="col-farm">${uiIco('return', 11)} FARM PVE</button>
          </div>
        </div>
      `;
      overlay.querySelector('#col-retry')?.addEventListener('click', () => {
        overlay.remove();
        this.engine.startColiseumTournament();
        this.syncTopHud();
      });
    }

    overlay.querySelector('#col-farm')?.addEventListener('click', () => {
      overlay.remove();
      this.engine.startInfiniteFarm();
      this.syncTopHud();
    });

    this.shell.appendChild(overlay);
  }

  // === LOOP 60 FPS ===

  private startLoop(): void {
    this.lastTs = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;

      this.engine.update(dt);
      this.renderer.render(this.engine, dt);

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        this.syncTopHud();
        this.syncSkillCooldowns();
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
