import { ToolManager } from '../tools/ToolManager';
import type { OverlayManagerState, QualityMode } from '../OverlayManager';

interface PaletteCallbacks {
  onToolSelected: (toolId: string) => void;
  onToggleLiteMode: () => QualityMode;
  onToggleMute: () => boolean;
  onExit: () => void;
  isMuted: () => boolean;
}

interface PaletteOptions {
  container: HTMLElement;
  toolManager: ToolManager;
  callbacks: PaletteCallbacks;
}

const TOOL_BUTTON_CLASS = 'wm-palette__tool';
export const PALETTE_ACTIVE_CLASS = 'is-active';
export const PALETTE_TOGGLE_ACTIVE_CLASS = 'is-on';

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

export class OverlayPalette {
  private readonly container: HTMLElement;
  private readonly toolManager: ToolManager;
  private readonly callbacks: PaletteCallbacks;

  private readonly root: HTMLDivElement;
  private readonly header: HTMLDivElement;
  private readonly statusEl: HTMLSpanElement;
  private readonly toolsContainer: HTMLDivElement;
  private readonly togglesContainer: HTMLDivElement;

  private readonly toolButtons = new Map<string, HTMLButtonElement>();
  private liteModeButton: HTMLButtonElement | null = null;
  private muteButton: HTMLButtonElement | null = null;
  private exitButton: HTMLButtonElement | null = null;

  private dragState: DragState | null = null;
  private currentToolId: string | null = null;

  constructor(options: PaletteOptions) {
    this.container = options.container;
    this.toolManager = options.toolManager;
    this.callbacks = options.callbacks;

    this.root = document.createElement('div');
    this.root.className = 'wm-palette';
    this.root.setAttribute('tabindex', '-1');

    this.header = document.createElement('div');
    this.header.className = 'wm-palette__header';
    this.header.innerHTML = `<span class="wm-palette__title">Web Smash</span>`;

    this.statusEl = document.createElement('span');
    this.statusEl.className = 'wm-palette__status';
    this.statusEl.textContent = 'Overlay';
    this.header.appendChild(this.statusEl);

    this.toolsContainer = document.createElement('div');
    this.toolsContainer.className = 'wm-palette__tools';

    this.togglesContainer = document.createElement('div');
    this.togglesContainer.className = 'wm-palette__toggles';

    this.root.append(this.header, this.toolsContainer, this.togglesContainer);
    this.container.appendChild(this.root);

    this.buildTools();
    this.buildToggles();
    this.attachDragHandlers();

    this.updateMuteToggle(this.callbacks.isMuted());
  }

  updateState(state: OverlayManagerState): void {
    this.currentToolId = state.currentToolId;
    this.refreshActiveTool();
    this.statusEl.textContent = this.computeStatus(state);

    const liteButton = this.liteModeButton;
    if (liteButton) {
      if (state.qualityMode === 'low') {
        liteButton.classList.add(PALETTE_TOGGLE_ACTIVE_CLASS);
      } else {
        liteButton.classList.remove(PALETTE_TOGGLE_ACTIVE_CLASS);
      }
    }

    this.updateMuteToggle(state.muted);
  }

  focus(): void {
    this.root.focus({ preventScroll: true });
  }

  destroy(): void {
    this.detachDragHandlers();
    this.toolButtons.clear();
    this.liteModeButton = null;
    this.muteButton = null;
    this.exitButton = null;
    if (this.root.isConnected) {
      this.root.remove();
    }
  }

  private buildTools(): void {
    const tools = this.toolManager.getAvailableTools();

    const fragment = document.createDocumentFragment();
    for (const tool of tools) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = TOOL_BUTTON_CLASS;
      button.dataset.toolId = tool.id;
      button.title = tool.name;
      button.textContent = tool.icon || tool.name.charAt(0).toUpperCase();
      button.addEventListener('click', (event) => {
        event.preventDefault();
        this.callbacks.onToolSelected(tool.id);
      });
      this.toolButtons.set(tool.id, button);
      fragment.appendChild(button);
    }

    this.toolsContainer.appendChild(fragment);
  }

  private buildToggles(): void {
    this.liteModeButton = this.createToggleButton('Lite', 'Lite Mode', () => {
      const mode = this.callbacks.onToggleLiteMode();
      if (mode === 'low') {
        this.liteModeButton?.classList.add(PALETTE_TOGGLE_ACTIVE_CLASS);
      } else {
        this.liteModeButton?.classList.remove(PALETTE_TOGGLE_ACTIVE_CLASS);
      }
    });

    this.muteButton = this.createToggleButton('Mute', 'Mute', () => {
      const muted = this.callbacks.onToggleMute();
      this.updateMuteToggle(muted);
    });

    this.exitButton = this.createToggleButton('Exit', 'Exit Overlay', () => {
      this.callbacks.onExit();
    });
  }

  private createToggleButton(
    label: string,
    title: string,
    handler: () => void
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wm-palette__toggle';
    button.title = title;
    button.textContent = label;
    button.addEventListener('click', (event) => {
      event.preventDefault();
      handler();
    });
    this.togglesContainer.appendChild(button);
    return button;
  }

  private updateMuteToggle(muted: boolean): void {
    if (!this.muteButton) {
      return;
    }
    if (muted) {
      this.muteButton.classList.add(PALETTE_TOGGLE_ACTIVE_CLASS);
      this.muteButton.textContent = 'Muted';
    } else {
      this.muteButton.classList.remove(PALETTE_TOGGLE_ACTIVE_CLASS);
      this.muteButton.textContent = 'Mute';
    }
  }

  private refreshActiveTool(): void {
    for (const [id, button] of this.toolButtons.entries()) {
      if (id === this.currentToolId) {
        button.classList.add(PALETTE_ACTIVE_CLASS);
        button.setAttribute('aria-pressed', 'true');
      } else {
        button.classList.remove(PALETTE_ACTIVE_CLASS);
        button.setAttribute('aria-pressed', 'false');
      }
    }
  }

  private computeStatus(state: OverlayManagerState): string {
    if (state.captureStatus === 'active' || state.captureStatus === 'pending') {
      return 'Shatter (capturing)';
    }

    if (state.qualityMode === 'low') {
      return 'Fallback';
    }

    return 'Overlay';
  }

  private attachDragHandlers(): void {
    this.header.addEventListener('pointerdown', this.onPointerDown);
    this.header.style.touchAction = 'none';
  }

  private detachDragHandlers(): void {
    this.header.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();

    this.dragState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: this.getCurrentOffset().x,
      originY: this.getCurrentOffset().y
    };

    this.root.setPointerCapture(event.pointerId);
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp, { passive: false });
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (!this.dragState || event.pointerId !== this.dragState.pointerId) {
      return;
    }

    event.preventDefault();
    const dx = event.clientX - this.dragState.startX;
    const dy = event.clientY - this.dragState.startY;
    this.setOffset(this.dragState.originX + dx, this.dragState.originY + dy);
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    if (!this.dragState || event.pointerId !== this.dragState.pointerId) {
      return;
    }

    event.preventDefault();
    try {
      this.root.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    this.dragState = null;
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  };

  private getCurrentOffset(): { x: number; y: number } {
    const transform = this.root.style.transform;
    if (!transform) {
      return { x: 0, y: 0 };
    }

    const match = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(transform);
    if (!match) {
      return { x: 0, y: 0 };
    }

    return {
      x: Number.parseFloat(match[1]),
      y: Number.parseFloat(match[2])
    };
  }

  private setOffset(x: number, y: number): void {
    const { innerWidth, innerHeight } = window;
    const rect = this.root.getBoundingClientRect();
    const maxX = innerWidth - rect.width;
    const maxY = innerHeight - rect.height;
    const clampedX = Math.min(Math.max(x, 0), Math.max(maxX, 0));
    const clampedY = Math.min(Math.max(y, 0), Math.max(maxY, 0));

    this.root.style.transform = `translate(${clampedX}px, ${clampedY}px)`;
  }
}
