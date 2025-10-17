export interface ParticleBurstOptions {
  x: number;
  y: number;
  count?: number;
  baseSpeed?: number;
  spread?: number;
  sizeRange?: [number, number];
  lifeRange?: [number, number];
  color?: string;
  gravity?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  active: boolean;
}

export interface ParticleSystemStats {
  active: number;
  available: number;
  capacity: number;
}

export interface ParticleSystemOptions {
  maxParticles?: number;
}

export class ParticleSystem {
  private readonly context: CanvasRenderingContext2D;
  private readonly particles: Particle[];
  private readonly maxParticles: number;
  private readonly freeList: number[] = [];

  private width = 0;
  private height = 0;
  private dpr = 1;

  constructor(context: CanvasRenderingContext2D, options: ParticleSystemOptions = {}) {
    this.context = context;
    this.maxParticles = options.maxParticles ?? 600;
    this.particles = Array.from({ length: this.maxParticles }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0,
      size: 0,
      color: 'rgba(255,255,255,0.6)',
      active: false
    }));

    for (let i = 0; i < this.maxParticles; i += 1) {
      this.freeList.push(i);
    }
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
  }

  clear(): void {
    this.context.save();
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.clearRect(0, 0, this.context.canvas.width, this.context.canvas.height);
    this.context.restore();
  }

  spawnBurst(options: ParticleBurstOptions): void {
    const count = Math.min(options.count ?? 24, this.freeList.length);
    const baseSpeed = options.baseSpeed ?? 420;
    const spread = options.spread ?? Math.PI * 2;
    const sizeRange = options.sizeRange ?? [2, 8];
    const lifeRange = options.lifeRange ?? [220, 420];
    const gravity = options.gravity ?? 380;
    const color = options.color ?? 'rgba(255, 200, 128, 0.9)';

    const angleOffset = Math.random() * Math.PI * 2;

    for (let i = 0; i < count; i += 1) {
      const index = this.freeList.pop();
      if (index === undefined) {
        break;
      }

      const particle = this.particles[index];
      const angle = angleOffset + spread * (i / count - 0.5);
      const speed = baseSpeed * (0.6 + Math.random() * 0.6);
      const size = lerp(sizeRange[0], sizeRange[1], Math.random());
      const life = lerp(lifeRange[0], lifeRange[1], Math.random());

      particle.x = options.x;
      particle.y = options.y;
      particle.vx = Math.cos(angle) * speed;
      particle.vy = Math.sin(angle) * speed - gravity * 0.25;
      particle.life = life;
      particle.maxLife = life;
      particle.size = size;
      particle.color = color;
      particle.active = true;
    }
  }

  update(deltaMs: number): void {
    const deltaSeconds = deltaMs / 1000;
    const gravity = 600;

    for (let i = 0; i < this.particles.length; i += 1) {
      const particle = this.particles[i];
      if (!particle.active) {
        continue;
      }

      particle.life -= deltaMs;
      if (particle.life <= 0) {
        particle.active = false;
        this.freeList.push(i);
        continue;
      }

      particle.vy += gravity * deltaSeconds;
      particle.x += particle.vx * deltaSeconds;
      particle.y += particle.vy * deltaSeconds;
    }
  }

  render(): void {
    this.clear();

    const ctx = this.context;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';

    for (const particle of this.particles) {
      if (!particle.active) {
        continue;
      }

      const lifeRatio = particle.life / particle.maxLife;
      const alpha = Math.max(lifeRatio, 0);
      ctx.fillStyle = replaceAlpha(particle.color, alpha);
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  getStats(): ParticleSystemStats {
    const active = this.particles.length - this.freeList.length;
    return {
      active,
      available: this.freeList.length,
      capacity: this.maxParticles
    };
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function replaceAlpha(color: string, alpha: number): string {
  if (color.startsWith('rgba')) {
    return color.replace(/rgba\(([^)]+)\)/, (_, inner) => {
      const parts = inner.split(',').map((part: string) => part.trim());
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha.toFixed(3)})`;
    });
  }
  if (color.startsWith('#')) {
    return color;
  }
  return color;
}

