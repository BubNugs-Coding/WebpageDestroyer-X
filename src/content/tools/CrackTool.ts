import type { ITool, PointerEventPayload, ToolContext } from './ToolTypes';

interface CrackEntry {
  element: SVGGElement;
  createdAt: number;
}

const MAX_CRACKS = 24;

export class CrackTool implements ITool {
  readonly id = 'crack';
  readonly name = 'Crack Screen';
  readonly icon = '🪨';
  readonly cursor = 'crosshair';

  private ctx: ToolContext | null = null;
  private cracks: CrackEntry[] = [];

  onActivate(ctx: ToolContext): void {
    this.ctx = ctx;
  }

  onDeactivate(): void {
    this.ctx = null;
  }

  onPointerDown(event: PointerEventPayload): void {
    if (!this.ctx) {
      return;
    }
    this.addCrack(event.clientX, event.clientY);
  }

  onPointerMove(): void {
    // no-op
  }

  onPointerUp(): void {
    // no-op
  }

  tick(): void {
    // no-op
  }

  cleanup(): void {
    for (const entry of this.cracks) {
      entry.element.remove();
    }
    this.cracks = [];
    this.ctx = null;
  }

  private addCrack(x: number, y: number): void {
    if (!this.ctx) {
      return;
    }

    const svgRoot = this.ctx.svgRoot;
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('class', 'wm-crack-group');
    group.setAttribute('transform', `translate(${x} ${y})`);

    const segments = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < segments; i += 1) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const angle = Math.random() * Math.PI * 2;
      const length = (this.ctx.getState().qualityMode === 'low' ? 90 : 130) * (0.6 + Math.random() * 0.5);
      const steps = 3 + Math.floor(Math.random() * 3);
      let d = 'M 0 0';
      for (let step = 1; step <= steps; step += 1) {
        const progress = step / steps;
        const jitter = (Math.random() - 0.5) * 18 * (1 - progress);
        const px = Math.cos(angle) * length * progress + Math.cos(angle + Math.PI / 2) * jitter;
        const py = Math.sin(angle) * length * progress + Math.sin(angle + Math.PI / 2) * jitter;
        d += ` L ${px.toFixed(2)} ${py.toFixed(2)}`;
      }
      path.setAttribute('d', d);
      path.setAttribute('stroke', 'rgba(226, 232, 240, 0.9)');
      path.setAttribute('stroke-width', '1.4');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('opacity', String(0.7 + Math.random() * 0.3));
      group.appendChild(path);
    }

    svgRoot.appendChild(group);
    this.cracks.push({ element: group, createdAt: performance.now() });
    if (this.cracks.length > MAX_CRACKS) {
      const oldest = this.cracks.shift();
      oldest?.element.remove();
    }

    this.drawBrightnessPulse(x, y);
    this.ctx.applyScreenShake(4, 120);
    this.ctx.playSound('crack-hit');
    this.ctx.chromatic(140);
  }

  private drawBrightnessPulse(x: number, y: number): void {
    if (!this.ctx) {
      return;
    }

    const ctx2d = this.ctx.effectContext;
    ctx2d.save();
    ctx2d.globalCompositeOperation = 'screen';
    const gradient = ctx2d.createRadialGradient(x, y, 0, x, y, 160);
    gradient.addColorStop(0, 'rgba(255,255,255,0.15)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx2d.fillStyle = gradient;
    ctx2d.beginPath();
    ctx2d.arc(x, y, 160, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.restore();
  }
}
