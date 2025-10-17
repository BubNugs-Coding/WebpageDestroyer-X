import type { ITool, PointerEventPayload, ToolContext } from './ToolTypes';

interface AcidBlob {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  growthRate: number;
  lastDrawRadius: number;
  life: number;
}

export class AcidTool implements ITool {
  readonly id = 'acid';
  readonly name = 'Acid';
  readonly icon = '🧪';
  readonly cursor = 'pointer';

  private ctx: ToolContext | null = null;
  private blobs: AcidBlob[] = [];
  private drawing = false;

  onActivate(ctx: ToolContext): void {
    this.ctx = ctx;
  }

  onDeactivate(): void {
    this.ctx = null;
    this.drawing = false;
    this.blobs = [];
  }

  onPointerDown(event: PointerEventPayload): void {
    if (!this.ctx) {
      return;
    }
    this.drawing = true;
    this.addBlob(event.clientX, event.clientY);
    this.ctx.playSound('acid-sizzle');
    this.ctx.flashScreen({ color: 'rgba(74, 222, 128, 0.15)', duration: 120 });
  }

  onPointerMove(event: PointerEventPayload): void {
    if (!this.ctx || !this.drawing || (event.buttons & 1) === 0) {
      return;
    }
    this.addBlob(event.clientX, event.clientY);
  }

  onPointerUp(): void {
    this.drawing = false;
  }

  tick(delta: number): void {
    if (!this.ctx) {
      return;
    }

    const ctx2d = this.ctx.effectContext;
    const particleMultiplier = this.ctx.getDebugConfig().particleMultiplier;

    for (let i = this.blobs.length - 1; i >= 0; i -= 1) {
      const blob = this.blobs[i];
      const growStep = blob.growthRate * (delta / 1000);
      const nextRadius = Math.min(blob.maxRadius, blob.radius + growStep);

      if (nextRadius - blob.lastDrawRadius > 3) {
        this.drawBlob(ctx2d, blob, nextRadius);
        blob.lastDrawRadius = nextRadius;
      }

      blob.radius = nextRadius;
      blob.life += delta;

      if (blob.radius >= blob.maxRadius && blob.life > 6000) {
        this.blobs.splice(i, 1);
      } else if (Math.random() < 0.12) {
        this.ctx.particles.spawnBurst({
          x: blob.x + randomRange(-blob.radius * 0.2, blob.radius * 0.2),
          y: blob.y + randomRange(-blob.radius * 0.2, blob.radius * 0.2),
          count: Math.floor(8 * particleMultiplier),
          baseSpeed: 220,
          sizeRange: [1, 3],
          lifeRange: [160, 280],
          color: 'rgba(134, 239, 172, 0.7)',
          gravity: 120
        });
      }
    }
  }

  cleanup(): void {
    this.ctx = null;
    this.blobs = [];
  }

  private addBlob(x: number, y: number): void {
    if (!this.ctx) {
      return;
    }
    const quality = this.ctx.getState().qualityMode;
    const baseRadius = quality === 'low' ? 36 : 54;
    const blob: AcidBlob = {
      x,
      y,
      radius: baseRadius * 0.2,
      maxRadius: baseRadius + Math.random() * baseRadius * 0.6,
      growthRate: 36 + Math.random() * 24,
      lastDrawRadius: 0,
      life: 0
    };
    this.blobs.push(blob);
    this.drawBlob(this.ctx.effectContext, blob, blob.radius);
  }

  private drawBlob(
    ctx2d: CanvasRenderingContext2D,
    blob: AcidBlob,
    radius: number
  ): void {
    const peaks = 16;
    const roughness = 0.35;

    ctx2d.save();
    ctx2d.globalCompositeOperation = 'destination-out';
    ctx2d.beginPath();

    for (let i = 0; i <= peaks; i += 1) {
      const t = i / peaks;
      const angle = t * Math.PI * 2;
      const jitter = radius * roughness * (Math.random() - 0.5);
      const r = radius + jitter;
      const px = blob.x + Math.cos(angle) * r;
      const py = blob.y + Math.sin(angle) * r;
      if (i === 0) {
        ctx2d.moveTo(px, py);
      } else {
        ctx2d.lineTo(px, py);
      }
    }
    ctx2d.closePath();
    ctx2d.fillStyle = 'rgba(0,0,0,0.9)';
    ctx2d.fill();
    ctx2d.restore();

    ctx2d.save();
    ctx2d.globalCompositeOperation = 'screen';
    ctx2d.strokeStyle = 'rgba(74, 222, 128, 0.4)';
    ctx2d.lineWidth = 2;
    ctx2d.shadowColor = 'rgba(74, 222, 128, 0.35)';
    ctx2d.shadowBlur = 8;
    ctx2d.beginPath();
    ctx2d.arc(blob.x, blob.y, radius * 0.85, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.restore();
  }
}

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
