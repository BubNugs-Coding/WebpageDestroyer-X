interface ShakeOptions {
  intensity: number;
  duration: number;
}

interface FlashOptions {
  duration?: number;
  color?: string;
}

const DEFAULT_FLASH_DURATION = 180;

export class ScreenFX {
  private readonly root: HTMLElement;
  private shakeTimeRemaining = 0;
  private shakeTotalDuration = 0;
  private shakeIntensity = 0;
  private shakeSeed = Math.random() * Math.PI * 2;
  private flashTimeout: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  shake(options: ShakeOptions): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, options.intensity);
    this.shakeTimeRemaining = Math.max(this.shakeTimeRemaining, options.duration);
    this.shakeTotalDuration = Math.max(this.shakeTotalDuration, options.duration);
  }

  flash(options: FlashOptions = {}): void {
    const color = options.color ?? 'rgba(255,255,255,0.35)';
    const duration = options.duration ?? DEFAULT_FLASH_DURATION;

    if (this.flashTimeout !== null) {
      window.clearTimeout(this.flashTimeout);
    }

    this.root.classList.add('wm-screenfx-flash');
    this.root.style.setProperty('--wm-flash-color', color);

    this.flashTimeout = window.setTimeout(() => {
      this.root.classList.remove('wm-screenfx-flash');
      this.flashTimeout = null;
    }, duration);
  }

  chromatic(duration = 180): void {
    this.root.classList.add('wm-screenfx-chroma');
    window.setTimeout(() => {
      this.root.classList.remove('wm-screenfx-chroma');
    }, duration);
  }

  update(deltaMs: number): void {
    if (this.shakeTimeRemaining <= 0 || this.shakeTotalDuration <= 0) {
      this.resetShake();
      return;
    }

    this.shakeTimeRemaining = Math.max(this.shakeTimeRemaining - deltaMs, 0);

    const progress = this.shakeTimeRemaining / this.shakeTotalDuration;
    const fade = Math.pow(progress, 2);
    const intensity = this.shakeIntensity * fade * 0.5;

    const angle = this.shakeSeed + performance.now() * 0.008;
    const offsetX = Math.cos(angle) * intensity;
    const offsetY = Math.sin(angle * 1.3) * intensity;

    this.root.style.transform = `translate3d(${offsetX.toFixed(2)}px, ${offsetY.toFixed(
      2
    )}px, 0)`;

    if (this.shakeTimeRemaining === 0) {
      this.resetShake();
    }
  }

  dispose(): void {
    this.resetShake();
    if (this.flashTimeout !== null) {
      window.clearTimeout(this.flashTimeout);
      this.flashTimeout = null;
    }
    this.root.classList.remove('wm-screenfx-flash', 'wm-screenfx-chroma');
  }

  private resetShake(): void {
    this.root.style.transform = 'translate3d(0, 0, 0)';
    this.shakeTimeRemaining = 0;
    this.shakeTotalDuration = 0;
    this.shakeIntensity = 0;
    this.shakeSeed = Math.random() * Math.PI * 2;
  }
}
