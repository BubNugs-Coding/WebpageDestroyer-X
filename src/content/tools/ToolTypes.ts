import type { ParticleSystem } from '../effects/ParticleSystem';
import type { CaptureStatus, QualityMode } from '../OverlayManager';

export interface OverlayDebugConfig {
  screenShake: boolean;
  particleMultiplier: number;
}

export interface OverlayStateSnapshot {
  qualityMode: QualityMode;
  captureStatus: CaptureStatus;
  muted: boolean;
  toolId: string | null;
}

export interface ToolContext {
  focusOverlay: () => void;
  requestCapture: () => Promise<boolean>;
  releaseCapture: () => Promise<void>;
  particles: ParticleSystem;
  effectCanvas: HTMLCanvasElement;
  effectContext: CanvasRenderingContext2D;
  particleCanvas: HTMLCanvasElement;
  particleContext: CanvasRenderingContext2D;
  svgRoot: SVGSVGElement;
  applyScreenShake: (intensity: number, duration: number) => void;
  playSound: (id: string) => void;
  flashScreen: (options?: { color?: string; duration?: number }) => void;
  chromatic: (duration?: number) => void;
  getState: () => OverlayStateSnapshot;
  getDebugConfig: () => OverlayDebugConfig;
  updateDebugConfig: (next: Partial<OverlayDebugConfig>) => void;
  isMuted: () => boolean;
}

export interface PointerEventPayload {
  pointerId: number;
  clientX: number;
  clientY: number;
  buttons: number;
  pressure: number;
  type: 'down' | 'move' | 'up';
  originalEvent: PointerEvent;
}

export interface ITool {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly cursor: string;

  onActivate(ctx: ToolContext): Promise<void> | void;
  onDeactivate(): Promise<void> | void;

  onPointerDown(event: PointerEventPayload): void;
  onPointerMove(event: PointerEventPayload): void;
  onPointerUp(event: PointerEventPayload): void;

  tick(delta: number): void;
  cleanup(): void;
}
