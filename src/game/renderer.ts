import { computeSkeleton } from './poses';
import { computeViewScale, Fighter, FloatingText, Particle, SmearArc, Vec2, WORLD } from './types';

export interface RenderState {
  player: Fighter;
  enemy: Fighter;
  particles: Particle[];
  smears: SmearArc[];
  floatingTexts: FloatingText[];
  cameraX: number;
  cameraZoom: number;
  shakeX: number;
  shakeY: number;
  timeSec: number;
  koFlash: number;
  koSlowMo: boolean;
}

const BACKDROP_URL = '/src/assets/images/dojo_arena_backdrop_1798092515753.jpg';

export class ArenaRenderer {
  private bgImage: HTMLImageElement | null = null;
  private bgLoaded = false;

  constructor() {
    if (typeof Image !== 'undefined') {
      const img = new Image();
      img.onload = () => {
        this.bgImage = img;
        this.bgLoaded = true;
      };
      img.src = BACKDROP_URL;
    }
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: RenderState) {
    ctx.save();

    // Cover scaling keeping floor consistent and both fighters framed
    const floorY = height * WORLD.FLOOR_Y_RATIO;
    const scaleBase = computeViewScale(width, height);
    const viewScale = scaleBase * state.cameraZoom;

    // 1. Background (dojo rice-paper ink wash)
    this.drawBackdrop(ctx, width, height, state.cameraX, state.shakeX, state.shakeY, state.cameraZoom);

    // Subtle warm sunbeam haze
    const sunGrad = ctx.createRadialGradient(width * 0.56, height * 0.34, 40, width * 0.56, height * 0.34, width * 0.55);
    sunGrad.addColorStop(0, 'rgba(255, 244, 214, 0.22)');
    sunGrad.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);

    // KO dramatic tint
    if (state.koSlowMo) {
      ctx.fillStyle = 'rgba(23, 19, 17, 0.32)';
      ctx.fillRect(0, 0, width, height);
    }

    // 2. Transform into world space (stronger tracking when viewport is narrower than arena)
    const worldCenterX = WORLD.WIDTH * 0.5;
    const trackStrength = width / viewScale < WORLD.WIDTH * 0.9 ? 1.0 : 0.62;
    const offsetX = width * 0.5 - (state.cameraX - worldCenterX) * viewScale * trackStrength - worldCenterX * viewScale;

    ctx.save();
    ctx.translate(offsetX + state.shakeX, state.shakeY);
    ctx.scale(viewScale, viewScale);

    const worldFloorY = floorY / viewScale;

    // Contact shadows under fighters
    this.drawShadow(ctx, state.player, worldFloorY);
    this.drawShadow(ctx, state.enemy, worldFloorY);

    // Behind-fighter dust & petals
    this.drawParticles(ctx, state.particles, worldFloorY, 'back');

    // Fighters (draw non-attacking behind attacking so hits always read crisp)
    if (state.player.state === 'attack') {
      this.drawFighter(ctx, state.enemy, worldFloorY, state.timeSec);
      this.drawFighter(ctx, state.player, worldFloorY, state.timeSec);
    } else {
      this.drawFighter(ctx, state.player, worldFloorY, state.timeSec);
      this.drawFighter(ctx, state.enemy, worldFloorY, state.timeSec);
    }

    // Sweeping motion smear arcs
    this.drawSmears(ctx, state.smears);

    // Foreground impact ink splatters & sparks
    this.drawParticles(ctx, state.particles, worldFloorY, 'front');

    // Floating kinetic damage & combo callouts
    this.drawFloatingTexts(ctx, state.floatingTexts);

    ctx.restore();

    // Screen-space KO white/crimson radial flash
    if (state.koFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 248, 236, ${Math.min(0.65, state.koFlash)})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle dark edge vignette for cinema focus
    const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.32, width * 0.5, height * 0.5, width * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(20,17,14,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    ctx.restore();
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cameraX: number,
    shakeX: number,
    shakeY: number,
    zoom: number
  ) {
    const pan = (cameraX - WORLD.WIDTH * 0.5) * -0.06;
    if (this.bgLoaded && this.bgImage) {
      const img = this.bgImage;
      const imgRatio = img.width / img.height;
      const viewRatio = width / height;
      let drawW = width;
      let drawH = height;
      if (viewRatio > imgRatio) {
        drawW = width * (1.06 + (zoom - 1) * 0.6);
        drawH = drawW / imgRatio;
      } else {
        drawH = height * (1.06 + (zoom - 1) * 0.6);
        drawW = drawH * imgRatio;
      }
      const dx = (width - drawW) * 0.5 + pan + shakeX * 0.35;
      const dy = (height - drawH) * 0.5 + shakeY * 0.35;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      return;
    }

    // Fallback procedural sumi-e courtyard if image fails to load
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.76);
    sky.addColorStop(0, '#F3EFE6');
    sky.addColorStop(1, '#E1D9C8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Distant ink hills
    ctx.fillStyle = 'rgba(72, 68, 60, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.76);
    ctx.quadraticCurveTo(width * 0.2, height * 0.34, width * 0.45, height * 0.62);
    ctx.quadraticCurveTo(width * 0.72, height * 0.36, width, height * 0.68);
    ctx.lineTo(width, height * 0.76);
    ctx.closePath();
    ctx.fill();

    // Stone floor
    const floorGrad = ctx.createLinearGradient(0, height * 0.76, 0, height);
    floorGrad.addColorStop(0, '#46413A');
    floorGrad.addColorStop(1, '#26231F');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, height * 0.76, width, height * 0.24);
  }

  private drawShadow(ctx: CanvasRenderingContext2D, f: Fighter, worldFloorY: number) {
    const heightAboveFloor = Math.max(0, -f.y);
    const scale = Math.max(0.35, 1 - heightAboveFloor / 260);
    const rx = (f.state === 'ko' || f.state === 'knockdown' ? 68 : 34) * scale;
    const ry = 8 * scale;
    ctx.save();
    ctx.fillStyle = `rgba(18, 15, 12, ${0.42 * scale})`;
    ctx.beginPath();
    ctx.ellipse(f.x, worldFloorY + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawLimb(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    b: Vec2,
    widthStart: number,
    widthEnd: number,
    color: string
  ) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len);
    const ny = (dx / len);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * widthStart * 0.5, a.y + ny * widthStart * 0.5);
    ctx.lineTo(b.x + nx * widthEnd * 0.5, b.y + ny * widthEnd * 0.5);
    ctx.lineTo(b.x - nx * widthEnd * 0.5, b.y - ny * widthEnd * 0.5);
    ctx.lineTo(a.x - nx * widthStart * 0.5, a.y - ny * widthStart * 0.5);
    ctx.closePath();
    ctx.fill();

    // Smooth rounded joints
    ctx.beginPath();
    ctx.arc(a.x, a.y, widthStart * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x, b.y, widthEnd * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawRibbon(ctx: CanvasRenderingContext2D, f: Fighter) {
    if (f.cloth.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < f.cloth.length; i++) {
      const a = f.cloth[i - 1];
      const b = f.cloth[i];
      const w = Math.max(2.5, (f.id === 'player' ? 7.5 : 8.5) * (1 - i / (f.cloth.length + 1.5)));
      ctx.strokeStyle = i % 2 === 0 ? f.colorAccent : f.colorAccentLight;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFighter(ctx: CanvasRenderingContext2D, f: Fighter, worldFloorY: number, timeSec: number) {
    const skel = computeSkeleton(f, worldFloorY, timeSec);
    const bodyColor = f.flashTimer > 0 ? '#FFFFFF' : f.colorBody;
    const backLimbColor = f.flashTimer > 0 ? '#FDE68A' : f.id === 'player' ? '#2A2724' : '#2C3544';

    // Flowing cloth behind fighter
    this.drawRibbon(ctx, f);

    // Special / heavy attack telegraph glint
    if (f.state === 'attack' && f.currentMove && f.stateTime < f.currentMove.startup && (f.currentMove.heavy || f.currentMove.id === 'special')) {
      const pct = f.stateTime / f.currentMove.startup;
      const pulse = Math.sin(pct * Math.PI);
      const gx = f.currentMove.id === 'roundhouse' || f.currentMove.id === 'frontKick' ? skel.footFront.x : skel.handFront.x;
      const gy = f.currentMove.id === 'roundhouse' || f.currentMove.id === 'frontKick' ? skel.footFront.y : skel.handFront.y;
      ctx.save();
      ctx.strokeStyle = f.colorAccentLight;
      ctx.fillStyle = f.colorAccent;
      ctx.globalAlpha = 0.85 * pulse;
      ctx.beginPath();
      ctx.arc(gx, gy, 10 + 18 * (1 - pct), 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 0.45 * pulse;
      ctx.beginPath();
      ctx.arc(gx, gy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Aura glow when special attack active
    if (f.state === 'attack' && f.currentMove?.id === 'special') {
      ctx.save();
      const grad = ctx.createRadialGradient(skel.hip.x, skel.hip.y - 20, 8, skel.hip.x, skel.hip.y - 20, 95);
      grad.addColorStop(0, f.id === 'player' ? 'rgba(220, 38, 38, 0.34)' : 'rgba(217, 119, 6, 0.34)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(skel.hip.x, skel.hip.y - 20, 95, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle guard shield arc when blocking
    if (f.state === 'block') {
      ctx.save();
      ctx.strokeStyle = f.guardBreakFlash > 0 ? '#FFFFFF' : f.colorAccent;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(
        skel.shoulder.x + f.facing * 12,
        skel.shoulder.y + 12,
        42,
        f.facing === 1 ? -Math.PI * 0.45 : Math.PI * 0.55,
        f.facing === 1 ? Math.PI * 0.45 : Math.PI * 1.45
      );
      ctx.stroke();
      ctx.restore();
    }

    // Back leg & back arm
    this.drawLimb(ctx, skel.hip, skel.kneeBack, 14, 11.5, backLimbColor);
    this.drawLimb(ctx, skel.kneeBack, skel.footBack, 11.5, 8.5, backLimbColor);
    this.drawLimb(ctx, skel.shoulder, skel.elbowBack, 11, 9.5, backLimbColor);
    this.drawLimb(ctx, skel.elbowBack, skel.handBack, 9.5, 8, backLimbColor);

    // Torso (strong tapered martial artist silhouette)
    this.drawLimb(ctx, skel.hip, skel.shoulder, 14.5, 19, bodyColor);

    // Head
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(skel.head.x, skel.head.y, 13.5, 0, Math.PI * 2);
    ctx.fill();

    // Accent headband / belt wrap for instant silhouette separation
    ctx.save();
    if (f.id === 'player') {
      // Crisp crimson headband across head
      ctx.strokeStyle = f.colorAccent;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(skel.head.x - 13, skel.head.y - 3);
      ctx.lineTo(skel.head.x + 13, skel.head.y - 3);
      ctx.stroke();
      // Subtle ankle/wrist tape
      ctx.strokeStyle = f.colorAccent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(skel.handFront.x, skel.handFront.y, 5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Opponent waist sash & fierce narrow eye glint
      ctx.strokeStyle = f.colorAccent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(skel.hip.x - 10, skel.hip.y - 4);
      ctx.lineTo(skel.hip.x + 10, skel.hip.y - 4);
      ctx.stroke();

      // Tiny focused eye slit facing player
      ctx.fillStyle = f.colorAccentLight;
      ctx.beginPath();
      ctx.ellipse(skel.head.x + f.facing * 6, skel.head.y - 2, 3.4, 1.5, f.facing * -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Front leg & front arm
    this.drawLimb(ctx, skel.hip, skel.kneeFront, 14.5, 11.5, bodyColor);
    this.drawLimb(ctx, skel.kneeFront, skel.footFront, 11.5, 8.8, bodyColor);
    this.drawLimb(ctx, skel.shoulder, skel.elbowFront, 11.5, 9.5, bodyColor);
    this.drawLimb(ctx, skel.elbowFront, skel.handFront, 9.5, 8.5, bodyColor);

    // Subtle player indicator chevron right above head so focus is never lost
    if (f.id === 'player' && f.state !== 'ko') {
      const bob = Math.sin(timeSec * 5) * 2.5;
      const mx = skel.head.x;
      const my = skel.head.y - 32 + bob;
      ctx.save();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(mx, my + 7);
      ctx.lineTo(mx - 6, my);
      ctx.lineTo(mx + 6, my);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSmears(ctx: CanvasRenderingContext2D, smears: SmearArc[]) {
    for (const s of smears) {
      const t = s.life / s.maxLife;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.facing, 1);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = t * 0.78;
      ctx.lineWidth = s.width * t;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, s.startAngle, s.endAngle);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[], worldFloorY: number, layer: 'back' | 'front') {
    for (const p of particles) {
      const isBack = p.kind === 'petal' || p.kind === 'dust';
      if ((layer === 'back') !== isBack) continue;

      const t = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = p.alpha * t;

      if (p.kind === 'ring') {
        const radius = p.size * (1.8 - t * 1.1);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 5 * t);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 2.2, Math.max(1.2, p.size * 0.35), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'petal') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle || 0);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, Math.min(worldFloorY + 6, p.y), p.size * (p.kind === 'dust' ? 1.4 - t * 0.4 : 0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]) {
    for (const ft of texts) {
      const t = Math.max(0, ft.life / ft.maxLife);
      const pop = t > 0.8 ? 1 + (t - 0.8) * 1.8 : 1;
      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${ft.size}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#181512';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);

      if (ft.subText) {
        ctx.font = `700 ${Math.round(ft.size * 0.52)}px "Plus Jakarta Sans", sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeText(ft.subText, 0, ft.size * 0.72);
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(ft.subText, 0, ft.size * 0.72);
      }
      ctx.restore();
    }
  }
}
