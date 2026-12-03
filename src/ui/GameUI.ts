import { ELEMENT_LIST, getElement } from '../core/ElementData';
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
  SKILL_TREE,
} from '../core/ItemDatabase';
import { GEM_CRAFT_COST, getXpForNextLevel, ProgressStore } from '../core/ProgressStore';
import {
  ChestCategory,
  ElementId,
  EquipSlot,
  OwnedItem,
  Side,
  SkillId,
} from '../core/types';
import { PixelAudio } from '../audio/PixelAudio';
import { ArenaRenderer } from '../render/ArenaRenderer';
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
  private selectedSkillId: SkillId = 'power';
  private shopSubTab: 'chests' | 'weapons' = 'chests';
  private coliseumRivalElem: ElementId = 'raio';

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
      onColiseumFinish: (winner, ranked) => {
        window.setTimeout(() => this.showColiseumResultModal(winner, ranked), 780);
      },
    });

    this.store.onChange(() => {
      this.syncTopHud();
      if (this.openDrawer) this.renderDrawer();
    });

    this.mountShell();
    this.startLoop();
    mountBootSequence(this.shell, this.audio, () => {
      this.syncTopHud();
    });
  }

  private get shell(): HTMLElement {
    return document.getElementById('phone-shell')!;
  }

  private mountShell(): void {
    this.root.innerHTML = `
      <div class="phone-shell" id="phone-shell">
        <div class="top-hud">
          <div class="hud-main-row">
            <div class="portrait-cluster">
              <div class="portrait-box df-frame" id="btn-portrait-status" title="Abrir Status">
                <div class="portrait-orb" id="hud-portrait-orb"></div>
                <span class="portrait-lvl" id="hud-hero-lvl">Nv.1</span>
              </div>
              <div class="tapered-bars">
                <div class="tbar-row">
                  <span class="tbar-ico" style="color:#d94646">♥</span>
                  <div class="tbar-track w-hp"><div class="tbar-fill hp" id="bar-hp" style="width:100%"></div></div>
                </div>
                <div class="tbar-row">
                  <span class="tbar-ico" style="color:#468ce0">✦</span>
                  <div class="tbar-track w-mana"><div class="tbar-fill mana" id="bar-ult" style="width:0%"></div></div>
                </div>
                <div class="tbar-row">
                  <span class="tbar-ico" style="color:#4fb86c">❖</span>
                  <div class="tbar-track w-xp"><div class="tbar-fill xp" id="bar-xp" style="width:0%"></div></div>
                </div>
              </div>
            </div>

            <div class="hud-right-col">
              <div class="page-plaque df-frame" id="hud-stage-plaque">ANDAR 1</div>
              <div class="hud-sub-tools">
                <span class="res-badge" id="hud-gold">🪙 0</span>
                <span class="res-badge gem" id="hud-dust">💎 0</span>
                <span class="res-badge sp" id="hud-sp">⭐ 0</span>
                <button class="tiny-tool" id="btn-speed">1x</button>
                <button class="tiny-tool" id="btn-mute">🔊</button>
                <button class="tiny-tool hidden" id="btn-exit-mode" style="color:#d94646;border-color:#8e2323">↩</button>
              </div>
            </div>
          </div>

          <div class="hud-meta-strip" id="hud-meta-strip"></div>
        </div>

        <div class="arena-stage">
          <canvas id="live-canvas"></canvas>
        </div>

        <div class="drawer-sheet hidden" id="drawer-sheet">
          <div class="drawer-header">
            <span class="drawer-title" id="drawer-title">STATUS</span>
            <button class="df-btn small crimson" id="btn-close-drawer">✕</button>
          </div>
          <div class="drawer-body" id="drawer-body"></div>
        </div>

        <div class="bottom-dock">
          <button class="dock-btn" data-drawer="status">
            <span class="ico">📜</span><span>STATUS</span>
          </button>
          <button class="dock-btn" data-drawer="build">
            <span class="ico">⚔️</span><span>BUILD</span>
          </button>
          <button class="dock-btn" data-drawer="gems">
            <span class="ico">💎</span><span>GEMAS</span>
          </button>
          <button class="dock-btn" data-drawer="skills" id="dock-skills">
            <span class="ico">🌿</span><span>SKILLS</span>
          </button>
          <button class="dock-btn" data-drawer="shop">
            <span class="ico">🏛️</span><span>LOJA</span>
          </button>
          <button class="dock-btn" data-drawer="coliseum">
            <span class="ico">👑</span><span>COLISEU</span>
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
      if (b) b.textContent = this.audio.muted ? '🔇' : '🔊';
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

    this.syncTopHud();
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

  // === SINCRONIZAÇÃO DO TOP HUD DARK FANTASY ===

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
    setTxt('hud-gold', `🪙${d.gold}`);
    setTxt('hud-dust', `💎${d.gemDust}`);
    setTxt('hud-sp', `⭐${d.skillPoints}`);

    setW('bar-hp', (p1.hp / p1.maxHp) * 100);
    setW('bar-ult', p1.ultCharge);
    setW('bar-xp', (d.heroXp / getXpForNextLevel(d.heroLevel)) * 100);

    const plaque = document.getElementById('hud-stage-plaque');
    const exitBtn = document.getElementById('btn-exit-mode');
    if (plaque) {
      if (this.engine.mode === 'coliseum') {
        plaque.textContent = `COLISEU R${d.coliseumRank}`;
      } else if (this.engine.mode === 'gem_mine') {
        plaque.textContent = `MINA · ${Math.ceil(Math.max(0, this.engine.gemMineTimer))}s`;
      } else {
        plaque.textContent = `ANDAR ${d.floor}`;
      }
    }
    if (exitBtn) exitBtn.classList.toggle('hidden', this.engine.mode === 'farm');

    // Badge verde em SKILLS se tiver ponto livre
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

    // Faixa inferior do Top HUD (arma + progresso de ondas OU rival do Coliseu)
    const meta = document.getElementById('hud-meta-strip');
    if (!meta) return;

    if (this.engine.mode === 'coliseum' && this.engine.p2) {
      const p2 = this.engine.p2;
      const p2Pct = Math.round((p2.hp / p2.maxHp) * 100);
      meta.innerHTML = `
        <span style="color:${pal.light}">${p1.loadout.weaponName} +${p1.loadout.weaponUpgrade} (${p1.hp})</span>
        <div style="display:flex;align-items:center;gap:5px">
          <span style="color:#d94646">Rival ${p2.element.shortName} (${p2.hp})</span>
          <div style="width:58px;height:6px;background:#0d0b0b;border:1px solid #4c3f30">
            <div style="height:100%;width:${p2Pct}%;background:#d94646"></div>
          </div>
        </div>
      `;
    } else {
      const w = this.engine.waveInFloor;
      const pips = [1, 2, 3, 4]
        .map(
          (n) =>
            `<span class="wave-pip ${n === 4 ? 'boss' : ''} ${w >= n ? 'done' : ''}"></span>`
        )
        .join('');
      meta.innerHTML = `
        <span style="color:${pal.light}">${p1.loadout.weaponName} +${p1.loadout.weaponUpgrade} · ⚡${this.store.getBuildPower()}</span>
        <div class="wave-pips">
          <span>${this.engine.mode === 'gem_mine' ? 'GEODOS' : w === 4 ? 'CHEFE' : `ONDA ${w}/3`}</span>
          ${this.engine.mode === 'farm' ? pips : ''}
        </div>
      `;
    }
  }

  // === DESPACHO DAS 6 GAVETAS ===

  private renderDrawer(): void {
    const titleEl = document.getElementById('drawer-title')!;
    const body = document.getElementById('drawer-body')!;

    if (this.openDrawer === 'status') {
      titleEl.textContent = '📜 STATUS & EQUIPAMENTOS';
      this.renderStatusDrawer(body);
    } else if (this.openDrawer === 'build') {
      titleEl.textContent = '⚔️ ARSENAL & FORJA (+12)';
      this.renderBuildDrawer(body);
    } else if (this.openDrawer === 'gems') {
      titleEl.textContent = '💎 GEMAS & MINA CRISTALINA';
      this.renderGemsDrawer(body);
    } else if (this.openDrawer === 'skills') {
      titleEl.textContent = '🌿 ÁRVORE DE HABILIDADES';
      this.renderSkillsDrawer(body);
    } else if (this.openDrawer === 'shop') {
      titleEl.textContent = '🏛️ MERCADOR & BAÚS';
      this.renderShopDrawer(body);
    } else if (this.openDrawer === 'coliseum') {
      titleEl.textContent = '👑 COLISEU 1x1';
      this.renderColiseumDrawer(body);
    }
  }

  // --- GAVETA 1: ABA STATUS (PAPERDOLL EM CRUZ + FICHA COMPLETA) ---

  private renderStatusDrawer(body: HTMLElement): void {
    const d = this.store.data;
    const l = this.store.computePlayerLoadout();
    const el = getElement(l.elementId);
    const eq = d.equipped;

    const wItem = this.store.getItem(eq.weaponUid);
    const aItem = this.store.getItem(eq.armorUid);
    const rItem = this.store.getItem(eq.ringUid);
    const mItem = this.store.getItem(eq.amuletUid);

    const renderSlot = (slot: EquipSlot, label: string, item: OwnedItem | null, emptyIco: string) => {
      const col = item ? RARITY_META[item.rarity].color : '#4c3f30';
      return `
        <button class="pd-slot df-frame" style="border-color:${col}" data-jump-slot="${slot}" title="Trocar ${label}">
          <span class="pd-slot-ico">${item ? item.icon : emptyIco}</span>
          <span class="pd-slot-lvl" style="color:${col}">${item ? `+${item.upgrade}` : '—'}</span>
          <span class="pd-slot-lbl">${label}</span>
        </button>
      `;
    };

    const gemSocketsHtml: string[] = [];
    if (wItem) {
      for (let i = 0; i < wItem.gemSlots; i++) {
        const gUid = wItem.socketedGemUids[i];
        const gem = gUid ? this.store.getGem(gUid) : null;
        gemSocketsHtml.push(
          `<button class="pd-gem-mini df-frame" style="border-color:${gem ? GEM_CATALOG[gem.kind].color : '#4c3f30'};cursor:pointer" data-jump-gems="1">${
            gem ? GEM_CATALOG[gem.kind].icon : '◇'
          }</button>`
        );
      }
    }

    const nextXp = getXpForNextLevel(d.heroLevel);

    body.innerHTML = `
      <div class="df-frame paperdoll-stage">
        <div style="font-size:8px;color:#cfc6b8;line-height:1.5">
          <div class="df-serif" style="font-size:10px;color:#e8cfa0;font-weight:700">Conjurador</div>
          <div>Nível <strong style="color:#dfbe82">${d.heroLevel}</strong></div>
          <div>XP ${d.heroXp}/${nextXp}</div>
          <div>Poder <strong style="color:#7cc5f5">⚡${this.store.getBuildPower()}</strong></div>
          <div style="margin-top:4px;color:${el.palette.light}">${el.name}</div>
          <div style="font-size:7px;color:#9e9384">${el.spellName}</div>
        </div>

        <!-- Cruz de Equipamentos estilo Dark Fantasy Pack -->
        <div>
          <div class="cross-grid">
            <div></div>
            ${renderSlot('armor', 'ARMAD.', aItem, '🛡️')}
            <div></div>
            ${renderSlot('weapon', 'ARMA', wItem, '🪄')}
            <div class="pd-slot df-frame center-orb">
              <div class="portrait-orb" style="width:26px;height:26px;background:radial-gradient(circle at 32% 30%,${el.palette.highlight},${el.palette.mid} 55%,${el.palette.dark})"></div>
            </div>
            ${renderSlot('ring', 'ANEL', rItem, '💍')}
            <div></div>
            ${renderSlot('amulet', 'AMUL.', mItem, '📿')}
            <div></div>
          </div>
          <div class="pd-gem-strip">${gemSocketsHtml.join('')}</div>
        </div>

        <div style="font-size:8px;color:#cfc6b8;line-height:1.5;text-align:right">
          <div class="df-serif" style="font-size:9px;color:#e8cfa0;font-weight:700">Progresso</div>
          <div>Andar <strong>${d.floor}</strong></div>
          <div>Máx <strong>A${d.maxFloor}</strong></div>
          <div>Coliseu <strong>R${d.coliseumRank}</strong></div>
          <div>Abates <strong>${d.totalKills}</strong></div>
          ${
            d.maxFloor > 1
              ? `<div style="display:flex;justify-content:flex-end;gap:3px;margin-top:4px">
                   <button class="tiny-tool" id="btn-floor-prev">◀</button>
                   <button class="tiny-tool" id="btn-floor-next">▶</button>
                 </div>`
              : ''
          }
        </div>
      </div>

      <div class="df-rule"></div>

      <div class="df-frame stats-ledger">
        <div class="ledger-row"><span>HP Máximo</span><strong>${el.maxHp + l.bonusHp}</strong></div>
        <div class="ledger-row"><span>Escudo Inicial</span><strong>${el.startShield + l.bonusShield}</strong></div>
        <div class="ledger-row"><span>Dano Mágico</span><strong>${Math.round(l.damageMult * 100)}%</strong></div>
        <div class="ledger-row"><span>Vel. Ataque</span><strong>${Math.round(l.castSpeedMult * 100)}%</strong></div>
        <div class="ledger-row"><span>Projéteis</span><strong>${1 + l.extraProjectiles}x</strong></div>
        <div class="ledger-row"><span>Chance Crítica</span><strong>${Math.round(l.critChance * 100)}%</strong></div>
        <div class="ledger-row"><span>Roubo de Vida</span><strong>${Math.round(l.lifesteal * 100)}%</strong></div>
        <div class="ledger-row"><span>Carga Supremo</span><strong>${Math.round(l.ultChargeMult * 100)}%</strong></div>
        <div class="ledger-row"><span>Vel. Arena</span><strong>${Math.round(l.moveSpeedMult * 100)}%</strong></div>
        <div class="ledger-row"><span>Bônus Farm</span><strong>${Math.round(l.goldMult * 100)}%</strong></div>
      </div>

      <div style="font-size:8px;color:#9e9384;text-align:center">
        Toque em qualquer slot da cruz acima para trocar ou forjar o equipamento.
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

    body.querySelector('#btn-floor-prev')?.addEventListener('click', () => {
      this.store.setFloor(this.store.data.floor - 1);
      this.engine.startInfiniteFarm();
    });

    body.querySelector('#btn-floor-next')?.addEventListener('click', () => {
      this.store.setFloor(this.store.data.floor + 1);
      this.engine.startInfiniteFarm();
    });
  }

  // --- GAVETA 2: BUILD (ARMAS +12 & INVENTÁRIO) ---

  private renderBuildDrawer(body: HTMLElement): void {
    const eq = this.store.data.equipped;
    const slots: { slot: EquipSlot; lbl: string; item: OwnedItem | null; defIcon: string }[] = [
      { slot: 'weapon', lbl: 'ARMA', item: this.store.getItem(eq.weaponUid), defIcon: '🪄' },
      { slot: 'armor', lbl: 'ARMADURA', item: this.store.getItem(eq.armorUid), defIcon: '🛡️' },
      { slot: 'ring', lbl: 'ANEL', item: this.store.getItem(eq.ringUid), defIcon: '💍' },
      { slot: 'amulet', lbl: 'AMULETO', item: this.store.getItem(eq.amuletUid), defIcon: '📿' },
    ];

    const items = this.store.getItemsBySlot(this.buildSlotFilter);
    let sel = this.store.getItem(this.selectedItemUid);
    if (!sel || sel.slot !== this.buildSlotFilter) {
      sel = items[0] ?? null;
      this.selectedItemUid = sel?.uid ?? null;
    }

    const inspectorHtml = sel
      ? this.buildItemInspectorHtml(sel)
      : `<div class="df-frame inspector"><div class="inspector-desc">Sem itens neste slot. Abra Baús no Mercador ou derrote Chefes!</div></div>`;

    body.innerHTML = `
      <div class="slots-4">
        ${slots
          .map((s) => {
            const col = s.item ? RARITY_META[s.item.rarity].color : '#4c3f30';
            return `
              <button class="df-frame slot-tile ${this.buildSlotFilter === s.slot ? 'active' : ''}" style="border-color:${col}" data-b-slot="${s.slot}">
                <span style="font-size:15px">${s.item ? s.item.icon : s.defIcon}</span>
                <span style="font-size:7px;color:#9e9384">${s.lbl}</span>
                <span style="font-size:7px;color:${col}">${s.item ? `+${s.item.upgrade}` : 'Vazio'}</span>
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
              : `${rar.label} · +${it.upgrade}`;
            return `
              <button class="df-frame item-card ${isSel ? 'sel' : ''}" style="border-color:${rar.color}" data-b-item="${it.uid}">
                ${isEq ? `<span class="eq-tag">EQ</span>` : ''}
                <div class="item-ico">${it.icon}</div>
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
      this.audio.playHeal();
      this.showToast(
        it?.element
          ? `Elemento ativo: ${getElement(it.element).name.toUpperCase()}`
          : 'Equipamento ativado'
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

    const elemLine = it.element
      ? `Elemento: <strong style="color:${getElement(it.element).palette.light}">${getElement(it.element).name}</strong> · Gemas: ${it.socketedGemUids.length}/${it.gemSlots}<br/>`
      : '';

    return `
      <div class="df-frame inspector" style="border-color:${rar.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${rar.color}">${it.icon} ${it.name} +${it.upgrade}/${MAX_WEAPON_UPGRADE}</span>
          <span style="font-size:8px;color:${rar.color}">${rar.label.toUpperCase()}</span>
        </div>
        <div class="inspector-desc">${elemLine}${parts.join(' · ')}</div>
        <div class="inspector-btns">
          ${!isEq ? `<button class="df-btn small emerald" id="btn-b-equip">EQUIPAR</button>` : `<button class="df-btn small" disabled>EQUIPADO</button>`}
          <button class="df-btn small gold" id="btn-b-upg" ${it.upgrade >= MAX_WEAPON_UPGRADE || this.store.data.gold < upgCost ? 'disabled' : ''}>
            FORJAR +1 (${upgCost}🪙)
          </button>
          ${!isEq ? `<button class="df-btn small crimson" id="btn-b-sell">+${sellVal}🪙</button>` : ''}
        </div>
      </div>
    `;
  }

  // --- GAVETA 3: GEMAS ---

  private renderGemsDrawer(body: HTMLElement): void {
    const weapon = this.store.getEquippedWeapon();
    const rar = RARITY_META[weapon.rarity];

    const socketsHtml: string[] = [];
    for (let i = 0; i < weapon.gemSlots; i++) {
      const gUid = weapon.socketedGemUids[i];
      const gem = gUid ? this.store.getGem(gUid) : null;
      if (gem) {
        const gm = GEM_CATALOG[gem.kind];
        socketsHtml.push(`
          <button class="df-frame gem-socket" style="border-color:${gm.color}" data-unsocket="${i}">
            <div style="font-size:16px">${gm.icon}</div>
            <div style="color:${gm.color}">${gm.name} T${gem.tier}</div>
            <div style="font-size:7px;color:#9e9384">${formatGemBonus(gem)}</div>
          </button>
        `);
      } else {
        socketsHtml.push(`
          <div class="df-frame gem-socket" style="opacity:0.6">
            <div style="font-size:14px">◇</div>
            <div style="color:#9e9384">Slot ${i + 1}</div>
          </div>
        `);
      }
    }

    const gemsGridHtml = this.store.data.gems
      .map((g) => {
        const gm = GEM_CATALOG[g.kind];
        const host = this.store.isGemSocketedAnywhere(g.uid);
        return `
          <button class="df-frame item-card" style="border-color:${gm.color}" data-socket-gem="${g.uid}">
            ${host ? `<span class="eq-tag">${host.uid === weapon.uid ? 'ARMA' : 'OUTRA'}</span>` : ''}
            <div class="item-ico">${gm.icon}</div>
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
          <span style="font-size:19px">⛏️</span>
          <div>
            <div class="row-title">Mina Cristalina (20s)</div>
            <div class="row-sub">Farme Geodos para 💎 Fragmentos e Gemas!</div>
          </div>
        </div>
        <button class="df-btn small royal" id="btn-start-mine" ${this.engine.mode === 'gem_mine' ? 'disabled' : ''}>
          ${this.engine.mode === 'gem_mine' ? 'ATIVO' : 'ENTRAR'}
        </button>
      </div>

      <div class="df-frame row-card">
        <div class="row-left">
          <span style="font-size:18px">✨</span>
          <div>
            <div class="row-title">Lapidar Gema</div>
            <div class="row-sub">Fragmentos disponíveis: 💎 ${this.store.data.gemDust}</div>
          </div>
        </div>
        <button class="df-btn small gold" id="btn-craft-gem" ${this.store.data.gemDust < GEM_CRAFT_COST ? 'disabled' : ''}>
          💎 ${GEM_CRAFT_COST}
        </button>
      </div>

      <div style="font-size:8px;color:${rar.color}">Slots em ${weapon.icon} ${weapon.name} (${weapon.socketedGemUids.length}/${weapon.gemSlots})</div>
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

  // --- GAVETA 4: ÁRVORE DE HABILIDADES DINÂMICA EM GRAFO SVG ---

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

    // Linhas SVG conectando nós pais -> filhos
    const linesSvg = SKILL_TREE.filter((n) => n.requires)
      .map((n) => {
        const parent = getSkillNode(n.requires!.id);
        const active = this.store.isSkillUnlocked(n.id);
        const invested = (this.store.data.skills[n.id] ?? 0) > 0;
        const stroke = invested ? '#e8cfa0' : active ? '#9a8058' : '#3d332a';
        return `<line x1="${parent.gx}%" y1="${parent.gy}%" x2="${n.gx}%" y2="${n.gy}%" stroke="${stroke}" stroke-width="${invested ? 2.5 : 1.5}" stroke-dasharray="${active ? '' : '4 3'}" />`;
      })
      .join('');

    const nodesHtml = SKILL_TREE.map((n) => {
      const lvl = this.store.data.skills[n.id] ?? 0;
      const unlocked = this.store.isSkillUnlocked(n.id);
      const isSel = n.id === selected.id;
      const cls = [
        'skill-node-btn',
        unlocked ? 'unlocked' : 'locked',
        lvl > 0 ? 'invested' : '',
        isSel ? 'selected' : '',
      ].join(' ');
      return `
        <button
          class="${cls}"
          style="left:${n.gx}%;top:${n.gy}%;border-color:${lvl > 0 ? n.color : unlocked ? '#c8ab78' : '#4c3f30'}"
          data-pick-skill="${n.id}"
        >
          <span class="skill-node-ico">${n.icon}</span>
          <span class="skill-node-lvl">${lvl}/${n.maxLevel}</span>
        </button>
      `;
    }).join('');

    const reqText =
      !selUnlocked && selected.requires
        ? `<span style="color:#d94646">Bloqueado — Requer ${getSkillNode(selected.requires.id).shortName} Nv.${selected.requires.minLevel}</span>`
        : selected.descPerLevel;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:8px">
        <span style="color:#72db8e">⭐ Pontos Grátis: <strong>${sp}</strong></span>
        <span style="color:#9e9384">Toque nos nós da Árvore para evoluir</span>
      </div>

      <div class="branch-labels">
        <span style="color:#df4b4b">DESTRUIÇÃO</span>
        <span style="color:#4990e2">ARCANO</span>
        <span style="color:#56c473">BASTIÃO</span>
      </div>

      <div class="df-frame skill-graph-wrap">
        <svg class="skill-svg">${linesSvg}</svg>
        ${nodesHtml}
      </div>

      <div class="df-frame inspector" style="border-color:${selected.color}">
        <div class="inspector-top">
          <span class="df-serif" style="color:${selected.color}">${selected.icon} ${selected.name}</span>
          <span style="color:#e8cfa0">Nv. ${selLvl} / ${selected.maxLevel}</span>
        </div>
        <div class="inspector-desc">${reqText}</div>
        <button class="df-btn ${useFreeSp ? 'emerald' : 'gold'}" id="btn-upgrade-skill" ${!canBuy ? 'disabled' : ''}>
          ${
            selMaxed
              ? 'DOMÍNIO MÁXIMO'
              : !selUnlocked
              ? 'BLOQUEADO'
              : useFreeSp
              ? '⭐ EVOLUIR GRÁTIS (+1)'
              : `EVOLUIR (${selCost}🪙)`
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
            <span style="font-size:20px">${c.icon}</span>
            <div>
              <div class="row-title" style="color:${c.color}">${c.name}</div>
              <div class="row-sub">${c.oddsText}</div>
            </div>
          </div>
          <button class="df-btn small gold" data-open-chest="${c.id}" data-cost="${c.cost}" ${gold < c.cost ? 'disabled' : ''}>
            🪙 ${c.cost}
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
              <span style="font-size:19px">${tpl.icon}</span>
              <div>
                <div class="row-title" style="color:${rar.color}">${tpl.name}</div>
                <div class="row-sub">${rar.label}${el ? ` · ${el.name}` : ''} · ${rar.gemSlots} slot(s) gema</div>
              </div>
            </div>
            <button class="df-btn small royal" data-buy-offer="${off.id}" ${off.purchased || gold < off.price ? 'disabled' : ''}>
              ${off.purchased ? 'PAGO' : `🪙 ${off.price}`}
            </button>
          </div>
        `;
      })
      .join('');

    body.innerHTML = `
      <div class="subtabs">
        <button class="df-btn small ${this.shopSubTab === 'chests' ? 'gold' : ''}" id="tab-chests">🎁 BAÚS</button>
        <button class="df-btn small ${this.shopSubTab === 'weapons' ? 'gold' : ''}" id="tab-weapons">🪄 ARMAS</button>
      </div>
      ${
        this.shopSubTab === 'chests'
          ? `<div class="list-stack">${chestsHtml}</div>`
          : `
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:8px;color:#9e9384">Estoque do Mercador</span>
              <button class="df-btn small" id="btn-refresh-shop" ${gold < 40 ? 'disabled' : ''}>↻ Reabastecer (40🪙)</button>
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

  // --- GAVETA 6: COLISEU 1x1 ---

  private renderColiseumDrawer(body: HTMLElement): void {
    const rank = this.store.data.coliseumRank;
    const rankedElem = ELEMENT_LIST[(rank - 1) % ELEMENT_LIST.length];
    const pLoadout = this.store.computePlayerLoadout();
    const pEl = getElement(pLoadout.elementId);

    body.innerHTML = `
      <div class="df-frame row-card" style="border-color:#c8ab78">
        <div class="row-left">
          <span style="font-size:21px">👑</span>
          <div>
            <div class="row-title">Coliseu Ranqueado · Rank ${rank}</div>
            <div class="row-sub">Campeão: ${rankedElem.name} · 🪙${85 + rank * 35} + 💎${15 + rank * 4}</div>
          </div>
        </div>
        <button class="df-btn small gold" id="btn-col-ranked">DESAFIAR</button>
      </div>

      <div style="font-size:8px;color:#cfc6b8">
        Build Atual: <strong style="color:${pEl.palette.light}">${pLoadout.weaponName} +${pLoadout.weaponUpgrade} (${pEl.name})</strong>
      </div>
      <div class="df-rule"></div>

      <div style="font-size:8px;color:#9e9384">Duelo 1x1 Livre no Coliseu:</div>
      <div class="elem-grid-4">
        ${ELEMENT_LIST.map(
          (e) => `
            <button class="df-frame elem-mini ${e.id === this.coliseumRivalElem ? 'sel' : ''}" data-col-rival="${e.id}">
              <div class="swatch" style="background:linear-gradient(135deg,${e.palette.light},${e.palette.mid})"></div>
              <span>${e.shortName}</span>
            </button>
          `
        ).join('')}
      </div>

      <button class="df-btn royal" style="width:100%" id="btn-col-free">
        DUELO 1x1 (VS ${getElement(this.coliseumRivalElem).name.toUpperCase()})
      </button>
    `;

    body.querySelectorAll<HTMLButtonElement>('[data-col-rival]').forEach((b) => {
      b.addEventListener('click', () => {
        this.coliseumRivalElem = b.dataset.colRival as ElementId;
        this.audio.playClick();
        this.renderDrawer();
      });
    });

    body.querySelector('#btn-col-ranked')?.addEventListener('click', () => {
      this.audio.playUltimate();
      this.engine.startColiseum(rankedElem.id, true);
      this.toggleDrawer(null);
      this.syncTopHud();
    });

    body.querySelector('#btn-col-free')?.addEventListener('click', () => {
      this.audio.playClick();
      this.engine.startColiseum(this.coliseumRivalElem, false);
      this.toggleDrawer(null);
      this.syncTopHud();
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
        <div style="font-size:30px">${item.icon}</div>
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
      this.audio.playHeal();
      overlay.remove();
      this.showToast(`${item.name} equipado!`);
    });
    overlay.querySelector('#rev-ok')?.addEventListener('click', () => overlay.remove());
    this.shell.appendChild(overlay);
  }

  private showColiseumResultModal(winner: Side, ranked: boolean): void {
    if (this.engine.mode !== 'coliseum') return;
    const won = winner === 'p1';
    let detail = 'O gladiador resistiu. Melhore sua Arma, Gemas ou Árvore de Skills.';
    if (won) {
      const rew = this.store.recordColiseumVictory(ranked);
      detail = `Prêmio: <strong style="color:#dfbe82">🪙 +${rew.gold}</strong> · <strong style="color:#7cc5f5">💎 +${rew.gemDust}</strong>${
        ranked ? `<br/>Novo Rank no Coliseu: <strong>Rank ${rew.newRank}</strong>` : ''
      }`;
    }

    const overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.innerHTML = `
      <div class="df-frame modal-card">
        <h2 class="modal-title" style="color:${won ? '#56c473' : '#d94646'}">
          ${won ? 'VITÓRIA NO COLISEU' : 'DERROTA NO COLISEU'}
        </h2>
        <div class="df-rule"></div>
        <div style="font-size:9px;color:#cfc6b8;line-height:1.5">${detail}</div>
        <div style="display:flex;gap:6px;width:100%;margin-top:4px">
          <button class="df-btn gold" style="flex:1" id="col-again">NOVO DUELO</button>
          <button class="df-btn royal" style="flex:1" id="col-farm">VOLTAR AO FARM</button>
        </div>
      </div>
    `;
    overlay.querySelector('#col-again')?.addEventListener('click', () => {
      overlay.remove();
      const nextElem = ranked
        ? ELEMENT_LIST[(this.store.data.coliseumRank - 1) % ELEMENT_LIST.length].id
        : this.coliseumRivalElem;
      this.engine.startColiseum(nextElem, ranked);
      this.syncTopHud();
    });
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
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
