import { createLogger } from '../shared/logger';
import { ParticleSystem, type ParticleSystemStats } from './effects/ParticleSystem';
import { SoundManager } from './feedback/Sound';
import { ScreenFX } from './feedback/ScreenFX';
import {
  type OverlayDebugConfig,
  type PointerEventPayload,
  type ToolContext
} from './tools/ToolTypes';
import { getToolManager, ToolManager } from './tools/ToolManager';
import { OverlayPalette, PALETTE_ACTIVE_CLASS, PALETTE_TOGGLE_ACTIVE_CLASS } from './ui/Palette';
import { DebugPanel } from './ui/DebugPanel';

export type QualityMode = 'auto' | 'high' | 'medium' | 'low';
export type CaptureStatus = 'inactive' | 'pending' | 'active';

export interface OverlayManagerState {
  enabled: boolean;
  currentToolId: string | null;
  qualityMode: QualityMode;
  captureStatus: CaptureStatus;
  muted: boolean;
}

export interface OverlayManagerOptions {
  onTeardown?: (reason?: string) => void;
}

const OVERLAY_Z_INDEX = 2147483640;
const DEBUG_TOGGLE_KEY = 'KeyD';

export class OverlayManager {
  private readonly logger = createLogger('overlay');
  private readonly options: OverlayManagerOptions;
  private readonly toolManager: ToolManager = getToolManager();
  private readonly soundManager = new SoundManager();

  private host: HTMLDivElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private rootContainer: HTMLDivElement | null = null;
  private eventSurface: HTMLDivElement | null = null;
  private uiLayer: HTMLDivElement | null = null;
  private effectCanvas: HTMLCanvasElement | null = null;
  private effectContext: CanvasRenderingContext2D | null = null;
  private particleCanvas: HTMLCanvasElement | null = null;
  private particleContext: CanvasRenderingContext2D | null = null;
  private svgLayer: SVGSVGElement | null = null;
  private webglLayer: HTMLCanvasElement | null = null;

  private palette: OverlayPalette | null = null;
  private debugPanel: DebugPanel | null = null;
  private particleSystem: ParticleSystem | null = null;
  private toolContext: ToolContext | null = null;
  private screenFX: ScreenFX | null = null;

  private rafHandle: number | null = null;
  private lastFrameTimestamp = 0;
  private destroyed = false;
  private teardownSignaled = false;

  private debugConfig: OverlayDebugConfig = {
    screenShake: true,
    particleMultiplier: 1
  };
  private debugPanelVisible = false;

  private stateInternal: OverlayManagerState = {
    enabled: false,
    currentToolId: null,
    qualityMode: 'auto',
    captureStatus: 'inactive',
    muted: false
  };
  private soundsPreloaded = false;

  constructor(options: OverlayManagerOptions = {}) {
    this.options = options;
  }

  get state(): Readonly<OverlayManagerState> {
    return this.stateInternal;
  }

  get isActive(): boolean {
    return this.stateInternal.enabled;
  }

  enable(): void {
    if (this.destroyed) {
      this.logger.warn('OverlayManager has been torn down. Enable ignored.');
      return;
    }

    if (this.stateInternal.enabled) {
      this.logger.info('Overlay already enabled, focusing UI.');
      this.focusUI();
      return;
    }

    this.mount();
    this.attachListeners();
    this.setupDrawingContexts();
    this.soundManager.setMuted(this.stateInternal.muted);
    void this.preloadSounds();

    this.stateInternal.enabled = true;
    this.stateInternal.captureStatus = 'inactive';
    this.stateInternal.currentToolId = this.stateInternal.currentToolId ?? 'hammer';

    this.lastFrameTimestamp = performance.now();

    this.toolContext = this.buildToolContext();
    this.toolManager.setContext(this.toolContext);
    this.initializePalette();
    this.initializeDebugPanel();
    this.applyToolSelection(this.stateInternal.currentToolId);

    this.startAnimationLoop();
    this.syncLayerSizes();
    this.notifyPalette();
    this.logger.info('Overlay enabled.');
  }

  disable(reason?: string): void {
    if (!this.stateInternal.enabled) {
      this.logger.debug('Disable requested but overlay is not enabled.');
      return;
    }

    this.stopAnimationLoop();
    this.detachListeners();
    this.toolManager.setActiveTool('null');

    this.palette?.destroy();
    this.palette = null;
    this.debugPanel?.destroy();
    this.debugPanel = null;
    this.debugPanelVisible = false;

    this.particleSystem?.clear();
    this.toolContext = null;

    this.screenFX?.dispose();
    this.screenFX = null;
    this.unmount();

    this.stateInternal.enabled = false;
    this.stateInternal.captureStatus = 'inactive';
    this.stateInternal.currentToolId = null;

    this.logger.info('Overlay disabled.', { reason });
  }

  teardown(reason?: string): void {
    if (this.destroyed) {
      return;
    }

    this.disable(reason);
    this.destroyed = true;

    if (!this.teardownSignaled) {
      this.teardownSignaled = true;
      this.options.onTeardown?.(reason);
    }

    this.logger.info('Overlay torn down.', { reason });
  }

  focusUI(): void {
    this.palette?.focus();
  }

  selectTool(toolId: string): void {
    this.stateInternal.currentToolId = toolId;
    if (!this.stateInternal.enabled) {
      return;
    }
    this.applyToolSelection(toolId);
  }

  updateState(partial: Partial<Omit<OverlayManagerState, 'enabled'>>): void {
    const next = {
      ...this.stateInternal,
      ...partial,
      enabled: this.stateInternal.enabled
    };

    this.stateInternal = next;
    this.soundManager.setMuted(next.muted);
    this.notifyPalette();
  }

  activateWebGLLayer(): void {
    if (!this.webglLayer) {
      return;
    }
    this.webglLayer.dataset.active = 'true';
  }

  deactivateWebGLLayer(): void {
    if (!this.webglLayer) {
      return;
    }
    delete this.webglLayer.dataset.active;
  }

  private attachListeners(): void {
    this.eventSurface?.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    this.eventSurface?.addEventListener('pointermove', this.onPointerMove, { passive: false });
    this.eventSurface?.addEventListener('pointerup', this.onPointerUp, { passive: false });
    this.eventSurface?.addEventListener('pointercancel', this.onPointerUp, { passive: false });
    this.eventSurface?.addEventListener('contextmenu', this.onContextMenu);

    window.addEventListener('keydown', this.onKeydown, true);
    window.addEventListener('resize', this.onResize);
  }

  private detachListeners(): void {
    this.eventSurface?.removeEventListener('pointerdown', this.onPointerDown);
    this.eventSurface?.removeEventListener('pointermove', this.onPointerMove);
    this.eventSurface?.removeEventListener('pointerup', this.onPointerUp);
    this.eventSurface?.removeEventListener('pointercancel', this.onPointerUp);
    this.eventSurface?.removeEventListener('contextmenu', this.onContextMenu);

    window.removeEventListener('keydown', this.onKeydown, true);
    window.removeEventListener('resize', this.onResize);
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    if (!this.stateInternal.enabled) {
      return;
    }
    event.preventDefault();
    this.eventSurface?.setPointerCapture(event.pointerId);
    this.toolManager.handlePointerDown(this.toPointerPayload(event, 'down'));
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (!this.stateInternal.enabled) {
      return;
    }
    event.preventDefault();
    this.toolManager.handlePointerMove(this.toPointerPayload(event, 'move'));
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    if (!this.stateInternal.enabled) {
      return;
    }
    event.preventDefault();
    try {
      this.eventSurface?.releasePointerCapture(event.pointerId);
    } catch {
      // ignore release errors
    }
    this.toolManager.handlePointerUp(this.toPointerPayload(event, 'up'));
  };

  private readonly onContextMenu = (event: MouseEvent) => {
    if (this.stateInternal.enabled) {
      event.preventDefault();
    }
  };

  private readonly onResize = () => {
    if (!this.stateInternal.enabled) {
      return;
    }
    this.syncLayerSizes();
  };

  private readonly onKeydown = (event: KeyboardEvent) => {
    if (!this.stateInternal.enabled) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.logger.info('Escape pressed, tearing down overlay.');
      this.teardown('escape');
      return;
    }

    if (event.code === DEBUG_TOGGLE_KEY && event.ctrlKey && event.shiftKey) {
      event.preventDefault();
      this.toggleDebugPanel();
    }
  };

  private readonly animationStep = (timestamp: number) => {
    if (!this.stateInternal.enabled) {
      return;
    }

    const delta = Math.min(timestamp - this.lastFrameTimestamp, 100);
    this.lastFrameTimestamp = timestamp;

    this.toolManager.tick(delta);
    this.particleSystem?.update(delta);
    this.particleSystem?.render();
    this.screenFX?.update(delta);
    this.debugPanel?.render();

    this.rafHandle = window.requestAnimationFrame(this.animationStep);
  };

  private startAnimationLoop(): void {
    if (this.rafHandle !== null) {
      return;
    }
    this.rafHandle = window.requestAnimationFrame(this.animationStep);
  }

  private stopAnimationLoop(): void {
    if (this.rafHandle !== null) {
      window.cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
  }

  private mount(): void {
    if (this.host) {
      return;
    }

    const parent = document.body ?? document.documentElement;
    if (!parent) {
      throw new Error('Unable to mount overlay: document not ready.');
    }

    const host = document.createElement('div');
    host.setAttribute('data-websmash-overlay-host', 'true');
    Object.assign(host.style, {
      position: 'fixed',
      inset: '0',
      zIndex: String(OVERLAY_Z_INDEX),
      pointerEvents: 'none'
    });

    const shadowRoot = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = this.buildStyles();

    const root = document.createElement('div');
    root.className = 'wm-overlay-root';

    const eventSurface = document.createElement('div');
    eventSurface.className = 'wm-event-surface';

    const effectCanvas = document.createElement('canvas');
    effectCanvas.className = 'wm-effect-layer';

    const svgLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgLayer.classList.add('wm-svg-layer');
    svgLayer.setAttribute('preserveAspectRatio', 'none');

    const particleCanvas = document.createElement('canvas');
    particleCanvas.className = 'wm-particle-layer';

    const webglLayer = document.createElement('canvas');
    webglLayer.className = 'wm-webgl-layer';

    const uiLayer = document.createElement('div');
    uiLayer.className = 'wm-ui-layer';

    root.append(eventSurface, effectCanvas, svgLayer, particleCanvas, webglLayer, uiLayer);
    shadowRoot.append(style, root);
    parent.appendChild(host);

    this.screenFX = new ScreenFX(root);
    root.style.setProperty('--wm-flash-color', 'rgba(255,255,255,0.35)');

    this.host = host;
    this.shadowRoot = shadowRoot;
    this.rootContainer = root;
    this.eventSurface = eventSurface;
    this.effectCanvas = effectCanvas;
    this.svgLayer = svgLayer;
    this.particleCanvas = particleCanvas;
    this.webglLayer = webglLayer;
    this.uiLayer = uiLayer;
  }

  private unmount(): void {
    this.effectCanvas = null;
    this.effectContext = null;
    this.particleCanvas = null;
    this.particleContext = null;
    this.svgLayer = null;
    this.webglLayer = null;
    this.eventSurface = null;
    this.uiLayer = null;
    this.rootContainer = null;
    this.screenFX = null;

    if (this.shadowRoot) {
      this.shadowRoot.innerHTML = '';
    }
    this.shadowRoot = null;

    if (this.host?.isConnected) {
      this.host.remove();
    }
    this.host = null;
  }

  private setupDrawingContexts(): void {
    if (!this.effectCanvas || !this.particleCanvas) {
      throw new Error('Overlay canvases not initialized.');
    }

    const effectCtx = this.effectCanvas.getContext('2d', { alpha: true });
    const particleCtx = this.particleCanvas.getContext('2d', { alpha: true });

    if (!effectCtx || !particleCtx) {
      throw new Error('Unable to acquire canvas contexts.');
    }

    this.effectContext = effectCtx;
    this.particleContext = particleCtx;
    this.particleSystem = new ParticleSystem(particleCtx, { maxParticles: 900 });
    void this.preloadSounds();
  }

  private syncLayerSizes(): void {
    if (!this.effectCanvas || !this.particleCanvas || !this.svgLayer || !this.webglLayer) {
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;

    this.resizeCanvas(this.effectCanvas, this.effectContext, width, height, dpr, false);
    this.resizeCanvas(this.particleCanvas, this.particleContext, width, height, dpr, true);

    this.svgLayer.setAttribute('width', `${width}`);
    this.svgLayer.setAttribute('height', `${height}`);
    Object.assign(this.svgLayer.style, {
      width: `${width}px`,
      height: `${height}px`
    });

    this.webglLayer.width = Math.floor(width * dpr);
    this.webglLayer.height = Math.floor(height * dpr);
    Object.assign(this.webglLayer.style, {
      width: `${width}px`,
      height: `${height}px`
    });

    this.particleSystem?.resize(width, height, dpr);
  }

  private resizeCanvas(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D | null,
    width: number,
    height: number,
    dpr: number,
    clear = true
  ): void {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      if (clear) {
        context.clearRect(0, 0, canvas.width, canvas.height);
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.imageSmoothingEnabled = true;
    }
  }

  private buildToolContext(): ToolContext {
    if (
      !this.effectCanvas ||
      !this.effectContext ||
      !this.particleCanvas ||
      !this.particleContext ||
      !this.svgLayer ||
      !this.particleSystem
    ) {
      throw new Error('Overlay not fully initialized for tools.');
    }

    return {
      focusOverlay: () => this.focusUI(),
      requestCapture: async () => false,
      releaseCapture: async () => {},
      particles: this.particleSystem!,
      effectCanvas: this.effectCanvas,
      effectContext: this.effectContext,
      particleCanvas: this.particleCanvas,
      particleContext: this.particleContext,
      svgRoot: this.svgLayer,
      applyScreenShake: (intensity, duration) => {
        if (!this.debugConfig.screenShake) {
          return;
        }
        this.screenFX?.shake({ intensity, duration });
      },
      playSound: (id) => {
        void this.soundManager.play(id);
      },
      flashScreen: (options) => this.screenFX?.flash(options),
      chromatic: (duration) => this.screenFX?.chromatic(duration),
      getState: () => ({
        qualityMode: this.stateInternal.qualityMode,
        captureStatus: this.stateInternal.captureStatus,
        muted: this.stateInternal.muted,
        toolId: this.stateInternal.currentToolId
      }),
      getDebugConfig: () => ({ ...this.debugConfig }),
      updateDebugConfig: (next) => this.updateDebugConfig(next),
      isMuted: () => this.stateInternal.muted
    };
  }

  private applyToolSelection(toolId: string): void {
    this.toolManager.setActiveTool(toolId);
    const activeTool = this.toolManager.getActiveTool();
    this.stateInternal.currentToolId = activeTool.id;
    this.applyToolCursor();
    this.notifyPalette();
  }

  private applyToolCursor(): void {
    const cursor = this.toolManager.getActiveTool().cursor || 'crosshair';
    if (this.eventSurface) {
      this.eventSurface.style.cursor = cursor;
    }
  }

  private initializePalette(): void {
    if (!this.uiLayer) {
      return;
    }

    this.palette?.destroy();
    this.palette = new OverlayPalette({
      container: this.uiLayer,
      toolManager: this.toolManager,
      callbacks: {
        onToolSelected: (toolId) => this.applyToolSelection(toolId),
        onToggleLiteMode: () => this.toggleLiteMode(),
        onToggleMute: () => this.toggleMute(),
        onExit: () => this.teardown('ui-exit'),
        isMuted: () => this.stateInternal.muted
      }
    });
    this.palette.updateState(this.stateInternal);
    this.palette.focus();
  }

  private initializeDebugPanel(): void {
    if (!this.uiLayer) {
      return;
    }

    this.debugPanel?.destroy();
    this.debugPanel = new DebugPanel({
      container: this.uiLayer,
      getState: () => this.stateInternal,
      getDebugConfig: () => ({ ...this.debugConfig }),
      updateDebugConfig: (next) => this.updateDebugConfig(next),
      getParticleStats: () => this.getParticleStats()
    });
    this.debugPanel.setVisible(this.debugPanelVisible);
  }

  private async preloadSounds(): Promise<void> {
    if (this.soundsPreloaded) {
      return;
    }

    this.soundsPreloaded = true;

    await Promise.all([
      this.soundManager.registerProcedural('hammer-hit', (ctx) => createImpactBuffer(ctx, 180, 240)),
      this.soundManager.registerProcedural('crack-hit', (ctx) => createImpactBuffer(ctx, 160, 320)),
      this.soundManager.registerProcedural('acid-sizzle', (ctx) => createNoiseBurst(ctx, 360))
    ]);
  }

  private toggleLiteMode(): QualityMode {
    const next = this.stateInternal.qualityMode === 'low' ? 'auto' : 'low';
    this.updateState({ qualityMode: next });
    return next;
  }

  private toggleMute(): boolean {
    const next = !this.stateInternal.muted;
    this.updateState({ muted: next });
    return next;
  }

  private toggleDebugPanel(): void {
    this.debugPanelVisible = !this.debugPanelVisible;
    this.debugPanel?.setVisible(this.debugPanelVisible);
    this.debugPanel?.render();
  }

  private updateDebugConfig(next: Partial<OverlayDebugConfig>): void {
    const merged: OverlayDebugConfig = {
      ...this.debugConfig,
      ...next
    };

    if (merged.particleMultiplier < 0.2) merged.particleMultiplier = 0.2;
    if (merged.particleMultiplier > 2) merged.particleMultiplier = 2;

    this.debugConfig = merged;
    if (!merged.screenShake) {
      this.screenFX?.dispose();
    }
    this.debugPanel?.render();
  }

  private notifyPalette(): void {
    this.palette?.updateState(this.stateInternal);
    this.debugPanel?.render();
  }

  private toPointerPayload(event: PointerEvent, type: PointerEventPayload['type']): PointerEventPayload {
    return {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      buttons: event.buttons,
      pressure: event.pressure,
      type,
      originalEvent: event
    };
  }

  private getParticleStats(): ParticleSystemStats {
    return this.particleSystem?.getStats() ?? { active: 0, available: 0, capacity: 0 };
  }

  private buildStyles(): string {
    return `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: ${OVERLAY_Z_INDEX};
      }

      .wm-overlay-root {
        position: absolute;
        inset: 0;
        pointer-events: none;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        color: #f9fafb;
        --wm-flash-color: rgba(255, 255, 255, 0.35);
        transition: transform 80ms ease, filter 160ms ease;
        will-change: transform, filter;
      }

      .wm-overlay-root::after {
        content: '';
        position: absolute;
        inset: 0;
        pointer-events: none;
        background: var(--wm-flash-color, rgba(255, 255, 255, 0.35));
        opacity: 0;
        transition: opacity 120ms ease;
        mix-blend-mode: screen;
      }

      .wm-overlay-root.wm-screenfx-flash::after {
        opacity: 1;
      }

      .wm-overlay-root.wm-screenfx-chroma {
        filter: contrast(1.05) saturate(1.18) hue-rotate(8deg);
      }

      .wm-event-surface,
      .wm-effect-layer,
      .wm-svg-layer,
      .wm-particle-layer,
      .wm-webgl-layer,
      .wm-ui-layer {
        position: absolute;
        inset: 0;
      }

      .wm-event-surface {
        pointer-events: auto;
        background: transparent;
        touch-action: none;
        cursor: crosshair;
      }

      .wm-effect-layer,
      .wm-svg-layer,
      .wm-particle-layer,
      .wm-webgl-layer {
        pointer-events: none;
      }

      .wm-effect-layer {
        background: transparent;
      }

      .wm-particle-layer {
        mix-blend-mode: screen;
      }

      .wm-webgl-layer {
        visibility: hidden;
        opacity: 0;
        transition: opacity 120ms ease;
      }

      .wm-webgl-layer[data-active="true"] {
        visibility: visible;
        opacity: 1;
      }

      .wm-ui-layer {
        pointer-events: auto;
        display: flex;
        align-items: flex-end;
        justify-content: flex-end;
        padding: 16px;
        gap: 12px;
        background: none;
      }

      .wm-palette {
        background: rgba(17, 24, 39, 0.82);
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 12px;
        padding: 12px;
        display: grid;
        gap: 8px;
        min-width: 220px;
        color: #f8fafc;
        backdrop-filter: blur(10px);
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
        pointer-events: auto;
        transform: translate(0, 0);
      }

      .wm-palette:focus {
        outline: 2px solid rgba(96, 165, 250, 0.9);
        outline-offset: 2px;
      }

      .wm-palette__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-weight: 600;
        cursor: move;
        user-select: none;
      }

      .wm-palette__status {
        font-size: 0.75rem;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(59, 130, 246, 0.2);
        color: #93c5fd;
      }

      .wm-palette__tools {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }

      .wm-palette__tool {
        border: none;
        border-radius: 12px;
        background: rgba(15, 23, 42, 0.7);
        color: inherit;
        font-size: 1.2rem;
        padding: 10px;
        cursor: pointer;
        transition: transform 120ms ease, background 120ms ease, box-shadow 120ms ease;
      }

      .wm-palette__tool:hover {
        transform: translateY(-1px);
        background: rgba(30, 41, 59, 0.9);
      }

      .wm-palette__tool.${PALETTE_ACTIVE_CLASS} {
        background: rgba(59, 130, 246, 0.25);
        box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.8);
      }

      .wm-palette__toggles {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: space-between;
      }

      .wm-palette__toggle {
        flex: 1 1 auto;
        border: 1px solid rgba(148, 163, 184, 0.3);
        border-radius: 999px;
        padding: 6px 10px;
        background: rgba(30, 41, 59, 0.6);
        color: inherit;
        cursor: pointer;
        font-size: 0.75rem;
        letter-spacing: 0.02em;
        text-transform: uppercase;
        transition: background 120ms ease, border-color 120ms ease;
      }

      .wm-palette__toggle:hover {
        background: rgba(51, 65, 85, 0.8);
      }

      .wm-palette__toggle.${PALETTE_TOGGLE_ACTIVE_CLASS} {
        background: rgba(248, 250, 252, 0.15);
        border-color: rgba(148, 163, 184, 0.6);
      }

      .wm-debug-panel {
        position: absolute;
        bottom: 16px;
        left: 16px;
        min-width: 220px;
        max-width: 280px;
        padding: 12px;
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.25);
        color: #e2e8f0;
        font-size: 0.75rem;
        line-height: 1.4;
        pointer-events: auto;
      }

      .wm-debug-panel__header {
        font-weight: 600;
        margin-bottom: 8px;
      }

      .wm-debug-panel__toggles {
        display: grid;
        gap: 6px;
        margin-bottom: 8px;
      }

      .wm-debug-panel__label {
        display: flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
        font-size: 0.72rem;
      }

      .wm-debug-panel__label input[type="range"] {
        width: 100%;
      }

      .wm-debug-panel__state {
        margin: 0;
        white-space: pre-wrap;
        font-family: 'SFMono-Regular', Menlo, Consolas, monospace;
        background: rgba(15, 23, 42, 0.8);
        padding: 8px;
        border-radius: 8px;
        max-height: 160px;
        overflow: auto;
      }
    `;
  }
}

function createImpactBuffer(context: AudioContext, durationMs: number, frequency: number): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.floor((durationMs / 1000) * sampleRate));
  const buffer = context.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    const envelope = Math.pow(1 - t, 3.2);
    const phase = (2 * Math.PI * frequency * i) / sampleRate;
    const noise = (Math.random() - 0.5) * 0.3;
    data[i] = (Math.sin(phase) * 0.8 + noise) * envelope;
  }

  return buffer;
}

function createNoiseBurst(context: AudioContext, durationMs: number): AudioBuffer {
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.floor((durationMs / 1000) * sampleRate));
  const buffer = context.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i += 1) {
    const t = i / length;
    const envelope = Math.pow(1 - t, 2.6);
    const noise = (Math.random() * 2 - 1) * envelope * 0.6;
    data[i] = noise;
  }

  return buffer;
}
