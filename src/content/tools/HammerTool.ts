import type { ITool, PointerEventPayload, ToolContext } from './ToolTypes';

export class HammerTool implements ITool {
  readonly id = 'hammer';
  readonly name = 'Hammer';
  readonly icon = '🔨';
  readonly cursor = 'crosshair';

  private ctx: ToolContext | null = null;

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

    const { clientX, clientY } = event;
    const state = this.ctx.getState();
    const debug = this.ctx.getDebugConfig();
    const countBase = state.qualityMode === 'low' ? 18 : 28;
    const count = Math.floor(countBase * debug.particleMultiplier);

    this.ctx.particles.spawnBurst({
      x: clientX,
      y: clientY,
      count,
      baseSpeed: 520,
      spread: Math.PI * 2,
      sizeRange: [2, 8],
      lifeRange: [220, 420],
      color: 'rgba(255, 220, 128, 1)',
      gravity: 320
    });

    this.drawDent(clientX, clientY);
    this.ctx.applyScreenShake(12, 220);
    this.ctx.playSound('hammer-hit');
    this.ctx.flashScreen({ duration: 90 });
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
    this.ctx = null;
  }

  private drawDent(x: number, y: number): void {
    if (!this.ctx) {
      return;
    }

    const ctx2d = this.ctx.effectContext;
    ctx2d.save();
    ctx2d.globalCompositeOperation = 'multiply';

    const radius = 58;
    const gradient = ctx2d.createRadialGradient(x, y, radius * 0.15, x, y, radius);
    gradient.addColorStop(0, 'rgba(20, 20, 20, 0.55)');
    gradient.addColorStop(0.5, 'rgba(25, 25, 25, 0.45)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx2d.fillStyle = gradient;
    ctx2d.beginPath();
    ctx2d.arc(x, y, radius, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.globalCompositeOperation = 'screen';
    const highlight = ctx2d.createRadialGradient(x - radius * 0.25, y - radius * 0.25, 0, x, y, radius);
    highlight.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx2d.fillStyle = highlight;
    ctx2d.beginPath();
    ctx2d.arc(x, y, radius, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.restore();
  }
}
