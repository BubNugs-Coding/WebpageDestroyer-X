import type { OverlayManagerState } from '../OverlayManager';
import type { OverlayDebugConfig } from '../tools/ToolTypes';
import type { ParticleSystemStats } from '../effects/ParticleSystem';

interface DebugPanelOptions {
  container: HTMLElement;
  getState: () => OverlayManagerState;
  getDebugConfig: () => OverlayDebugConfig;
  updateDebugConfig: (next: Partial<OverlayDebugConfig>) => void;
  getParticleStats: () => ParticleSystemStats;
}

export class DebugPanel {
  private readonly root: HTMLDivElement;
  private readonly stateEl: HTMLPreElement;
  private readonly togglesContainer: HTMLDivElement;
  private readonly options: DebugPanelOptions;
  private visible = false;

  constructor(options: DebugPanelOptions) {
    this.options = options;

    const { container } = options;
    this.root = document.createElement('div');
    this.root.className = 'wm-debug-panel';

    const heading = document.createElement('header');
    heading.className = 'wm-debug-panel__header';
    heading.textContent = 'Debug Controls';

    this.stateEl = document.createElement('pre');
    this.stateEl.className = 'wm-debug-panel__state';
    this.stateEl.textContent = 'Loading…';

    this.togglesContainer = document.createElement('div');
    this.togglesContainer.className = 'wm-debug-panel__toggles';

    this.root.append(heading, this.togglesContainer, this.stateEl);
    container.appendChild(this.root);

    this.buildControls();
    this.render();
    this.setVisible(false);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.style.display = visible ? 'block' : 'none';
  }

  toggle(): void {
    this.setVisible(!this.visible);
    this.render();
  }

  render(): void {
    if (!this.visible) {
      return;
    }

    const state = this.options.getState();
    const config = this.options.getDebugConfig();
    const particles = this.options.getParticleStats();

    this.stateEl.textContent = JSON.stringify(
      {
        state: {
          tool: state.currentToolId,
          quality: state.qualityMode,
          capture: state.captureStatus,
          muted: state.muted
        },
        config,
        particles
      },
      null,
      2
    );
  }

  destroy(): void {
    if (this.root.isConnected) {
      this.root.remove();
    }
  }

  private buildControls(): void {
    this.togglesContainer.innerHTML = '';

    const config = this.options.getDebugConfig();

    const screenShakeToggle = this.createCheckbox('Screen Shake', 'screen-shake-toggle', config.screenShake);
    screenShakeToggle.checkbox.addEventListener('change', (event) => {
      const target = event.currentTarget as HTMLInputElement;
      this.options.updateDebugConfig({ screenShake: target.checked });
      this.render();
    });

    const particleSliderLabel = document.createElement('label');
    particleSliderLabel.className = 'wm-debug-panel__label';
    particleSliderLabel.textContent = 'Particle Multiplier';

    const particleSlider = document.createElement('input');
    particleSlider.type = 'range';
    particleSlider.min = '0.2';
    particleSlider.max = '2';
    particleSlider.step = '0.2';
    particleSlider.value = String(config.particleMultiplier);
    particleSlider.addEventListener('input', (event) => {
      const value = Number.parseFloat((event.currentTarget as HTMLInputElement).value);
      this.options.updateDebugConfig({ particleMultiplier: Number.isNaN(value) ? 1 : value });
      this.render();
    });

    particleSliderLabel.appendChild(particleSlider);

    this.togglesContainer.append(screenShakeToggle.label, particleSliderLabel);
  }

  private createCheckbox(
    label: string,
    id: string,
    checked: boolean
  ): { label: HTMLLabelElement; checkbox: HTMLInputElement } {
    const wrapper = document.createElement('label');
    wrapper.className = 'wm-debug-panel__label';
    wrapper.setAttribute('for', id);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = id;
    checkbox.checked = checked;

    const text = document.createElement('span');
    text.textContent = label;

    wrapper.append(checkbox, text);
    return { label: wrapper, checkbox };
  }
}
