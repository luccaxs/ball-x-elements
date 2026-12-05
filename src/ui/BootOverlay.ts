import { PixelAudio } from '../audio/PixelAudio';
import { uiIco } from '../render/PixelIcons';

const ASSET_URLS = [
  './assets/axio-logo.png',
  './assets/game-icon.png',
  './assets/loading-art.jpg',
  './assets/game-logo.png',
];

const SOULS_TIPS = [
  '« A arma equipada desperta o elemento e os poderes da esfera »',
  '« Reforce armas até +12 para liberar Aura, Crítico e Multidisparo »',
  '« Na Mina Cristalina, geodos concedem Gemas para os slots da arma »',
  '« No Torneio do Coliseu, vença 5 rodadas para ganhar XP e Almas Lendárias »',
];

function preloadImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = url;
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

/**
 * Sequência de Inicialização de Estúdio:
 * 1) Splash AXIO Solutions (logo oficial)
 * 2) Tela de Carregamento Souls-like (arte de catedral + logo BALL x ELEMENTS + pré-carregamento real)
 */
export function mountBootSequence(
  shell: HTMLElement,
  audio: PixelAudio,
  onEnterGame: () => void
): void {
  const overlay = document.createElement('div');
  overlay.className = 'boot-overlay';
  overlay.id = 'boot-overlay';

  const tip = SOULS_TIPS[Math.floor(Math.random() * SOULS_TIPS.length)];

  overlay.innerHTML = `
    <!-- FASE 1: SPLASH AXIO SOLUTIONS -->
    <div class="boot-axio-stage" id="boot-axio-stage">
      <div class="boot-axio-inner">
        <img src="./assets/axio-logo.png" alt="AXIO Solutions" class="boot-axio-logo" />
        <div class="df-rule" style="margin:14px 0 10px"></div>
        <div class="boot-presents df-serif">PRESENTS</div>
      </div>
    </div>

    <!-- FASE 2: TELA DE CARREGAMENTO SOULS-LIKE -->
    <div class="boot-souls-stage hidden" id="boot-souls-stage">
      <img src="./assets/loading-art.jpg" alt="Santuário Elemental" class="boot-bg-art" />
      <div class="boot-vignette"></div>

      <div class="boot-content">
        <div class="boot-logo-wrap">
          <img src="./assets/game-logo.png" alt="Ball x Elements" class="boot-game-logo" />
        </div>

        <div class="boot-bottom-panel">
          <div class="boot-tip df-serif">${tip}</div>

          <div class="boot-progress-block" id="boot-progress-block">
            <div class="boot-status-row">
              <span id="boot-status-text">Despertando o Santuário...</span>
              <span id="boot-status-pct">0%</span>
            </div>
            <div class="boot-bar-track df-frame">
              <div class="boot-bar-fill" id="boot-bar-fill" style="width:0%"></div>
            </div>
          </div>

          <button class="df-btn gold boot-enter-btn hidden" id="boot-enter-btn">
            ${uiIco('tab_build', 16)} TOQUE PARA DESPERTAR
          </button>

          <div class="boot-footer">
            <img src="./assets/game-icon.png" alt="Ball x Elements" class="boot-mini-ico" />
            <span>AXIO SOLUTIONS · BALL x ELEMENTS</span>
          </div>
        </div>
      </div>
    </div>
  `;

  shell.appendChild(overlay);

  const axioStage = overlay.querySelector('#boot-axio-stage') as HTMLElement;
  const soulsStage = overlay.querySelector('#boot-souls-stage') as HTMLElement;
  const barFill = overlay.querySelector('#boot-bar-fill') as HTMLElement;
  const statusText = overlay.querySelector('#boot-status-text') as HTMLElement;
  const statusPct = overlay.querySelector('#boot-status-pct') as HTMLElement;
  const progressBlock = overlay.querySelector('#boot-progress-block') as HTMLElement;
  const enterBtn = overlay.querySelector('#boot-enter-btn') as HTMLButtonElement;

  let skippedSplash = false;
  axioStage.addEventListener('click', () => {
    skippedSplash = true;
  });

  const setProgress = (pct: number, label: string) => {
    barFill.style.width = `${pct}%`;
    statusPct.textContent = `${pct}%`;
    statusText.textContent = label;
  };

  const runSequence = async () => {
    // Pré-carrega arte de fundo enquanto mostra splash AXIO
    const artPreload = Promise.all(ASSET_URLS.map(preloadImage));

    // Aguarda 1.45s no splash AXIO (ou pular ao tocar)
    const start = performance.now();
    while (!skippedSplash && performance.now() - start < 1450) {
      await wait(50);
    }

    // Cross-fade para tela Souls-like
    axioStage.classList.add('fade-out');
    soulsStage.classList.remove('hidden');
    await wait(320);
    axioStage.classList.add('hidden');

    // Passos reais de carregamento dos sistemas e assets
    setProgress(22, 'Carregando Relíquias Visuais...');
    await artPreload;
    await wait(240);

    setProgress(52, 'Carregando Runas & Tipografia...');
    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, wait(800)]);
    }
    await wait(220);

    setProgress(78, 'Forjando Arsenal, Gemas e Árvore...');
    await wait(260);

    setProgress(100, 'Sintonizando Ecos da Catedral...');
    await wait(280);

    progressBlock.classList.add('hidden');
    enterBtn.classList.remove('hidden');
  };

  let entered = false;
  const enterGame = () => {
    if (entered) return;
    entered = true;
    audio.unlock();
    audio.playUltimate();
    overlay.classList.add('fade-out');
    onEnterGame();
    window.setTimeout(() => overlay.remove(), 460);
  };

  enterBtn.addEventListener('click', enterGame);
  soulsStage.addEventListener('click', () => {
    if (!enterBtn.classList.contains('hidden')) enterGame();
  });

  runSequence();
}
