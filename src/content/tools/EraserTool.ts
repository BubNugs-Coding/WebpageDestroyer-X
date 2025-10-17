import type { ITool, PointerEventPayload, ToolContext } from './ToolTypes';

export class EraserTool implements ITool {
  readonly id = 'eraser';
  readonly name = 'Eraser';
  readonly icon = '🧽';
  readonly cursor = 'cell';

  private ctx: ToolContext | null = null;
  private drawing = false;
  private lastX = 0;
  private lastY = 0;

  onActivate(ctx: ToolContext): void {
    this.ctx = ctx;
  }

  onDeactivate(): void {
    this.drawing = false;
    this.ctx = null;
  }

  onPointerDown(event: PointerEventPayload): void {
    if (!this.ctx) {
      return;
    }
    this.drawing = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.smear(event.clientX, event.clientY);
  }

  onPointerMove(event: PointerEventPayload): void {
    if (!this.ctx || !this.drawing || (event.buttons & 1) === 0) {
      return;
    }
    this.smear(event.clientX, event.clientY);
  }

  onPointerUp(): void {
    this.drawing = false;
  }

  tick(): void {
    // no-op
  }

  cleanup(): void {
    this.ctx = null;
  }

  private smear(x: number, y: number): void {
    if (!this.ctx) {
      return;
    }

    const ctx2d = this.ctx.effectContext;
    const quality = this.ctx.getState().qualityMode;
    const width = quality === 'low' ? 42 : 58;

    ctx2d.save();
    ctx2d.globalCompositeOperation = 'destination-out';
    ctx2d.lineCap = 'round';
    ctx2d.lineJoin = 'round';
    ctx2d.filter = 'blur(1.2px)';
    ctx2d.lineWidth = width;
    ctx2d.beginPath();
    ctx2d.moveTo(this.lastX, this.lastY);
    ctx2d.lineTo(x, y);
    ctx2d.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx2d.stroke();
    ctx2d.restore();

    ctx2d.save();
    ctx2d.globalCompositeOperation = 'screen';
    ctx2d.lineCap = 'round';
    ctx2d.lineJoin = 'round';
    ctx2d.lineWidth = width * 0.35;
    ctx2d.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx2d.beginPath();
    ctx2d.moveTo(this.lastX, this.lastY);
    ctx2d.lineTo(x, y);
    ctx2d.stroke();
    ctx2d.restore();

    this.lastX = x;
    this.lastY = y;
  }
}

