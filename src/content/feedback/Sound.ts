import { createLogger } from '../../shared/logger';

type SoundMap = Map<string, AudioBuffer>;

interface PlayOptions {
  volume?: number;
  detune?: number;
}

export class SoundManager {
  private readonly logger = createLogger('sound');
  private context: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private sounds: SoundMap = new Map();
  private muted = false;
  private volume = 1;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.bindUnlockGesture();
  }

  async preload(name: string, url: string): Promise<void> {
    await this.ensureContext();
    if (!this.context) {
      return;
    }

    if (this.sounds.has(name)) {
      return;
    }

    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const buffer = await this.context.decodeAudioData(arrayBuffer);
      this.sounds.set(name, buffer);
    } catch (error) {
      this.logger.warn('Failed to preload sound', { name, error });
    }
  }

  async registerProcedural(
    name: string,
    generator: (context: AudioContext) => AudioBuffer | Promise<AudioBuffer>
  ): Promise<void> {
    await this.ensureContext();
    if (!this.context) {
      return;
    }

    if (this.sounds.has(name)) {
      return;
    }

    try {
      const buffer = await generator(this.context);
      this.sounds.set(name, buffer);
    } catch (error) {
      this.logger.warn('Failed to register procedural sound', { name, error });
    }
  }

  async play(name: string, options: PlayOptions = {}): Promise<void> {
    if (this.muted) {
      return;
    }

    await this.ensureContext();
    if (!this.context || !this.gainNode) {
      return;
    }

    const buffer = this.sounds.get(name);
    if (!buffer) {
      this.logger.debug('Sound not found, skipping play.', { name });
      return;
    }

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    if (typeof source.detune !== 'undefined' && options.detune !== undefined) {
      source.detune.value = options.detune;
    }

    const gain = this.context.createGain();
    gain.gain.value = (options.volume ?? 1) * this.volume;
    gain.connect(this.gainNode);
    source.connect(gain);

    source.start(0);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gainNode) {
      this.gainNode.gain.value = muted ? 0 : this.volume;
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.min(Math.max(volume, 0), 1);
    if (!this.muted && this.gainNode) {
      this.gainNode.gain.value = this.volume;
    }
  }

  getVolume(): number {
    return this.volume;
  }

  private async ensureContext(): Promise<void> {
    if (this.context && this.gainNode) {
      return;
    }

    if (!this.initPromise) {
      this.initPromise = this.initializeContext();
    }

    await this.initPromise;
  }

  private async initializeContext(): Promise<void> {
    if (this.context) {
      return;
    }

    try {
      const AudioCtor = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) as
        | typeof AudioContext
        | undefined;

      if (!AudioCtor) {
        this.logger.warn('AudioContext is not supported in this environment.');
        return;
      }

      this.context = new AudioCtor();
      this.gainNode = this.context.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
      this.gainNode.connect(this.context.destination);
    } catch (error) {
      this.logger.warn('Failed to initialize AudioContext.', error);
    }
  }

  private bindUnlockGesture(): void {
    const unlock = async () => {
      await this.ensureContext();
      if (this.context?.state === 'suspended') {
        await this.context.resume().catch((error) => {
          this.logger.warn('Failed to resume AudioContext.', error);
        });
      }
      window.removeEventListener('pointerdown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
  }
}
