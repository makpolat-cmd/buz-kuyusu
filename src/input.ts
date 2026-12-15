export class InputController {
  private isDragging = false;
  private lastX = 0;
  private pendingDeltaAngle = 0;
  private angularVelocity = 0;
  private keyLeft = false;
  private keyRight = false;
  private interacted = false;
  private onFirstInteract: () => void;

  constructor(canvas: HTMLCanvasElement, onFirstInteract: () => void) {
    this.onFirstInteract = onFirstInteract;
    this.bindEvents(canvas);
  }

  private markInteracted(): void {
    if (!this.interacted) {
      this.interacted = true;
    }
    // iOS Safari'de her kullanıcı etkileşiminde ses bağlamının uyanık kalmasını sağla
    this.onFirstInteract();
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    // iPhone Safari sayfa kaydırma, lastik sekme ve kıstırarak yakınlaştırma engellemesi
    document.addEventListener(
      'touchmove',
      (e) => {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('.shop-list, .map-scroll-viewport')) {
          return;
        }
        if (e.cancelable) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    const blockGesture = (e: Event): void => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });
    document.addEventListener('dblclick', blockGesture, { passive: false });

    // Pointer Events (hem dokunmatik ekran hem masaüstü fare ile tekil ve düşük gecikmeli kontrol)
    canvas.addEventListener('pointerdown', (e: PointerEvent) => {
      this.isDragging = true;
      this.lastX = e.clientX;
      this.angularVelocity = 0;
      this.markInteracted();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Bazı mobil WebView ortamlarında pointerCapture desteklenmeyebilir
      }
    });

    window.addEventListener('pointermove', (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;

      const refWidth = Math.min(window.innerWidth || 390, 440);
      const deltaAngle = (dx / refWidth) * Math.PI * 2.55;
      this.pendingDeltaAngle += deltaAngle;
      this.angularVelocity = deltaAngle * 42;
    });

    const endDrag = (): void => {
      this.isDragging = false;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    // Masaüstü için ek klavye desteği (Sol/Sağ Ok veya A/D)
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.keyLeft = true;
        this.markInteracted();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.keyRight = true;
        this.markInteracted();
      }
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.keyLeft = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.keyRight = false;
      }
    });
  }

  public resetMomentum(): void {
    this.pendingDeltaAngle = 0;
    this.angularVelocity = 0;
  }

  /**
   * Her karede kulenin ne kadar döneceğini (radyan) hesaplar.
   */
  public consumeRotationDelta(dt: number, enabled: boolean): number {
    if (!enabled) {
      this.pendingDeltaAngle = 0;
      this.angularVelocity = 0;
      return 0;
    }

    let delta = this.pendingDeltaAngle;
    this.pendingDeltaAngle = 0;

    if (!this.isDragging && Math.abs(this.angularVelocity) > 0.001) {
      delta += this.angularVelocity * dt * 0.22;
      this.angularVelocity *= Math.exp(-18 * dt);
    } else if (this.isDragging) {
      this.angularVelocity *= Math.exp(-22 * dt);
    }

    const keyDir = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
    if (keyDir !== 0) {
      delta += keyDir * 3.8 * dt;
    }

    return delta;
  }
}
