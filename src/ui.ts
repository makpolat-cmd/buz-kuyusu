const STORAGE_HIGH_SCORE = 'buz_kuyusu_en_yuksek_skor';
const STORAGE_LEVEL = 'buz_kuyusu_bolum';
const STORAGE_MUTED = 'buz_kuyusu_ses_kapali';

export class UIManager {
  private elLevel: HTMLElement;
  private elBest: HTMLElement;
  private elScore: HTMLElement;
  private elProgCur: HTMLElement;
  private elProgNext: HTMLElement;
  private elProgFill: HTMLElement;
  private elStreakMeter: HTMLElement;
  private elStreakLabel: HTMLElement;
  private elStreakPips: HTMLElement[];
  private elPopupLayer: HTMLElement;
  private elDragHint: HTMLElement;

  private elGameOverModal: HTMLElement;
  private elGoScore: HTMLElement;
  private elGoBest: HTMLElement;
  private elGoLevel: HTMLElement;
  private elGoRecord: HTMLElement;
  private btnRetry: HTMLButtonElement;

  private elLevelClearModal: HTMLElement;
  private elLcTitle: HTMLElement;
  private elLcScore: HTMLElement;
  private elLcBest: HTMLElement;
  private btnNextLevel: HTMLButtonElement;

  private btnSound: HTMLButtonElement;
  private iconSoundOn: HTMLElement;
  private iconSoundOff: HTMLElement;

  private hintHidden = false;
  private bumpTimer: number | null = null;

  constructor(callbacks: {
    onRetry: () => void;
    onNextLevel: () => void;
    onToggleMute: () => boolean;
  }) {
    this.elLevel = this.mustGet('hud-level');
    this.elBest = this.mustGet('hud-best');
    this.elScore = this.mustGet('hud-score');
    this.elProgCur = this.mustGet('progress-cur');
    this.elProgNext = this.mustGet('progress-next');
    this.elProgFill = this.mustGet('progress-fill');
    this.elStreakMeter = this.mustGet('streak-meter');
    this.elStreakLabel = this.mustGet('streak-label');
    this.elStreakPips = Array.from(
      this.elStreakMeter.querySelectorAll<HTMLElement>('.streak-pip')
    );
    this.elPopupLayer = this.mustGet('popup-layer');
    this.elDragHint = this.mustGet('drag-hint');

    this.elGameOverModal = this.mustGet('gameover-modal');
    this.elGoScore = this.mustGet('go-score');
    this.elGoBest = this.mustGet('go-best');
    this.elGoLevel = this.mustGet('go-level');
    this.elGoRecord = this.mustGet('gameover-record');
    this.btnRetry = this.mustGet('btn-retry') as HTMLButtonElement;

    this.elLevelClearModal = this.mustGet('levelclear-modal');
    this.elLcTitle = this.mustGet('lc-title');
    this.elLcScore = this.mustGet('lc-score');
    this.elLcBest = this.mustGet('lc-best');
    this.btnNextLevel = this.mustGet('btn-next-level') as HTMLButtonElement;

    this.btnSound = this.mustGet('btn-sound') as HTMLButtonElement;
    this.iconSoundOn = this.mustGet('icon-sound-on');
    this.iconSoundOff = this.mustGet('icon-sound-off');

    this.btnRetry.addEventListener('click', () => {
      callbacks.onRetry();
    });

    this.btnNextLevel.addEventListener('click', () => {
      callbacks.onNextLevel();
    });

    this.btnSound.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.saveMuted(muted);
      this.updateSoundIcon(muted);
    });

    // Klavye ile hızlı yeniden başlatma / sonraki bölüm (Space / Enter)
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (!this.elGameOverModal.classList.contains('hidden')) {
        e.preventDefault();
        callbacks.onRetry();
      } else if (!this.elLevelClearModal.classList.contains('hidden')) {
        e.preventDefault();
        callbacks.onNextLevel();
      }
    });

    this.updateSoundIcon(this.loadMuted());
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Arayüz öğesi bulunamadı: #${id}`);
    }
    return el;
  }

  public loadHighScore(): number {
    try {
      const raw = localStorage.getItem(STORAGE_HIGH_SCORE);
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  public saveHighScore(score: number): void {
    try {
      localStorage.setItem(STORAGE_HIGH_SCORE, String(Math.floor(score)));
    } catch {
      // Safari gizli sekme vb. durumlarda sessizce geç
    }
  }

  public loadSavedLevel(): number {
    try {
      const raw = localStorage.getItem(STORAGE_LEVEL);
      const parsed = raw ? parseInt(raw, 10) : 1;
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    } catch {
      return 1;
    }
  }

  public saveLevel(level: number): void {
    try {
      localStorage.setItem(STORAGE_LEVEL, String(Math.max(1, Math.floor(level))));
    } catch {
      // Yoksay
    }
  }

  public loadMuted(): boolean {
    try {
      return localStorage.getItem(STORAGE_MUTED) === '1';
    } catch {
      return false;
    }
  }

  public saveMuted(muted: boolean): void {
    try {
      localStorage.setItem(STORAGE_MUTED, muted ? '1' : '0');
    } catch {
      // Yoksay
    }
  }

  public updateSoundIcon(muted: boolean): void {
    this.iconSoundOn.classList.toggle('hidden', muted);
    this.iconSoundOff.classList.toggle('hidden', !muted);
  }

  public hideDragHint(): void {
    if (this.hintHidden) return;
    this.hintHidden = true;
    this.elDragHint.classList.add('fade-out');
  }

  public updateHUD(score: number, highScore: number, level: number): void {
    this.elScore.textContent = String(score);
    this.elBest.textContent = String(highScore);
    this.elLevel.textContent = String(level);
    this.elProgCur.textContent = String(level);
    this.elProgNext.textContent = String(level + 1);
  }

  public bumpScore(): void {
    this.elScore.classList.add('bump');
    if (this.bumpTimer !== null) {
      window.clearTimeout(this.bumpTimer);
    }
    this.bumpTimer = window.setTimeout(() => {
      this.elScore.classList.remove('bump');
    }, 110);
  }

  public updateProgress(ratio: number): void {
    const pct = Math.max(0, Math.min(100, ratio * 100));
    this.elProgFill.style.width = `${pct.toFixed(1)}%`;
  }

  public updateStreak(streak: number): void {
    const charged = streak >= 3;
    this.elStreakMeter.classList.toggle('charged', charged);
    this.elStreakPips.forEach((pip, idx) => {
      pip.classList.toggle('active', streak >= idx + 1);
    });
    this.elStreakLabel.textContent = charged
      ? streak > 3
        ? `BUZ KIRAN ×${streak}`
        : 'BUZ KIRAN HAZIR!'
      : 'BUZ KIRAN';
  }

  public spawnPopup(text: string, isSmash = false): void {
    const item = document.createElement('div');
    item.className = isSmash ? 'floating-popup smash' : 'floating-popup';
    item.textContent = text;
    this.elPopupLayer.appendChild(item);

    // Çok fazla öğe birikmesini önle
    while (this.elPopupLayer.children.length > 4) {
      this.elPopupLayer.removeChild(this.elPopupLayer.firstChild!);
    }

    window.setTimeout(() => {
      if (item.parentNode === this.elPopupLayer) {
        this.elPopupLayer.removeChild(item);
      }
    }, 880);
  }

  public showGameOver(
    score: number,
    highScore: number,
    level: number,
    isNewRecord: boolean
  ): void {
    this.elGoScore.textContent = String(score);
    this.elGoBest.textContent = String(highScore);
    this.elGoLevel.textContent = String(level);
    this.elGoRecord.classList.toggle('hidden', !isNewRecord);
    this.elGameOverModal.classList.remove('hidden');
  }

  public showLevelComplete(level: number, score: number, highScore: number): void {
    this.elLcTitle.textContent = `Bölüm ${level} Tamamlandı!`;
    this.elLcScore.textContent = String(score);
    this.elLcBest.textContent = String(highScore);
    this.elLevelClearModal.classList.remove('hidden');
  }

  public hideModals(): void {
    this.elGameOverModal.classList.add('hidden');
    this.elLevelClearModal.classList.add('hidden');
  }
}
