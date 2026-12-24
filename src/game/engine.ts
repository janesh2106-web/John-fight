import { OpponentAI } from './ai';
import { ENEMY_TIERS, MOVES } from './moves';
import { createCloth, computeSkeleton, updateCloth } from './poses';
import { ArenaRenderer } from './renderer';
import { sound } from './sound';
import {
  computeViewScale,
  Difficulty,
  Fighter,
  FloatingText,
  GamePhase,
  HudSnapshot,
  InputState,
  MATCH_RULES,
  MatchStats,
  MoveDef,
  Particle,
  SmearArc,
  WORLD,
} from './types';

const STORAGE_KEY = 'stickman_por_records_v1';

interface SavedRecords {
  bestStreak: number;
  totalWins: number;
}

function loadRecords(): SavedRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestStreak: 0, totalWins: 0 };
    const parsed = JSON.parse(raw);
    return {
      bestStreak: Number(parsed.bestStreak) || 0,
      totalWins: Number(parsed.totalWins) || 0,
    };
  } catch {
    return { bestStreak: 0, totalWins: 0 };
  }
}

function saveRecords(r: SavedRecords) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(r));
  } catch {
    // Ignore storage errors
  }
}

export class StickmanGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new ArenaRenderer();
  private ai = new OpponentAI();
  private onHudUpdate: (snap: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTs = 0;
  private timeSec = 0;
  private hudEmitAccum = 0;

  private phase: GamePhase = 'TITLE';
  private difficulty: Difficulty = 'normal';
  private introTimer = 0;
  private koTimer = 0;
  private koFlash = 0;
  private hitstopTimer = 0;
  private shakeMag = 0;
  private cameraX = WORLD.WIDTH * 0.5;
  private cameraZoom = 1.0;
  private bannerText = '';
  private timer = WORLD.ROUND_SECONDS;
  private moveSerial = 1;

  private player: Fighter;
  private enemy: Fighter;
  private particles: Particle[] = [];
  private smears: SmearArc[] = [];
  private floatingTexts: FloatingText[] = [];
  private petalTimer = 0;

  private input: InputState = { left: false, right: false, up: false, down: false, block: false };
  private records = loadRecords();
  private stats: MatchStats;

  private resizeObserver: ResizeObserver | null = null;
  private logicalW = 1280;
  private logicalH = 720;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;

    this.stats = this.makeInitialStats(1, 0);
    this.player = this.createFighter('player', 'You', 390, 1, 100, '#171513', '#DC2626', '#FCA5A5');
    this.enemy = this.createEnemy(0);

    this.seedAmbientPetals();
    this.bindEvents();
    this.handleResize();
    this.emitHud();
    this.startLoop();
  }

  private makeInitialStats(round: number, enemyTier: number): MatchStats {
    return {
      round,
      playerRoundWins: 0,
      enemyRoundWins: 0,
      lastRoundWinner: null,
      wins: this.records.totalWins,
      losses: 0,
      streak: this.stats ? this.stats.streak : 0,
      bestStreak: this.records.bestStreak,
      damageDealt: 0,
      damageTaken: 0,
      maxCombo: 0,
      blocksLanded: 0,
      matchTime: 0,
      matchDamageDealt: 0,
      matchMaxCombo: 0,
      matchTotalTime: 0,
      winner: null,
      enemyTier,
    };
  }

  private createFighter(
    id: 'player' | 'enemy',
    name: string,
    x: number,
    facing: 1 | -1,
    maxHp: number,
    colorBody: string,
    colorAccent: string,
    colorAccentLight: string
  ): Fighter {
    const startY = this.getWorldFloorY() - 104;
    return {
      id,
      name,
      x,
      y: 0,
      vx: 0,
      vy: 0,
      facing,
      hp: maxHp,
      maxHp,
      displayHp: maxHp,
      energy: 25,
      state: 'idle',
      stateTime: 0,
      hitstunTimer: 0,
      currentMove: null,
      moveHasHit: false,
      comboCount: 0,
      comboTimer: 0,
      flashTimer: 0,
      guardBreakFlash: 0,
      dashCooldown: 0,
      hitByMoveSerial: 0,
      nextComboMove: null,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      attackBuffer: null,
      blockHeld: false,
      colorBody,
      colorAccent,
      colorAccentLight,
      cloth: createCloth(x, startY, id === 'player' ? 9 : 8),
      walkPhase: 0,
      koRot: 0,
      koRotVel: 0,
    };
  }

  private createEnemy(tierIdx: number): Fighter {
    const clampedIdx = Math.min(ENEMY_TIERS.length - 1, tierIdx);
    const tier = ENEMY_TIERS[clampedIdx];
    const diffMult = this.difficulty === 'easy' ? 0.86 : this.difficulty === 'hard' ? 1.16 : 1.0;
    const maxHp = Math.round((100 + tier.hpBonus) * diffMult);
    return this.createFighter('enemy', tier.nameTa, 810, -1, maxHp, tier.body, tier.accent, tier.accentLight);
  }

  private getWorldFloorY(): number {
    const scaleBase = computeViewScale(this.logicalW, this.logicalH);
    return (this.logicalH * WORLD.FLOOR_Y_RATIO) / scaleBase;
  }

  private seedAmbientPetals() {
    this.particles = [];
    for (let i = 0; i < 14; i++) {
      this.spawnPetal(Math.random() * WORLD.WIDTH, Math.random() * 520);
    }
  }

  private spawnPetal(x?: number, y?: number) {
    this.particles.push({
      x: x ?? Math.random() * (WORLD.WIDTH + 180) - 90,
      y: y ?? -20,
      vx: -28 - Math.random() * 24,
      vy: 24 + Math.random() * 28,
      size: 5 + Math.random() * 3.5,
      color: Math.random() < 0.7 ? '#F3E5D8' : '#E5B8B0',
      alpha: 0.7,
      life: 14,
      maxLife: 14,
      gravity: 0,
      kind: 'petal',
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 2.2,
    });
  }

  public destroy() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (this.resizeObserver) this.resizeObserver.disconnect();
  }

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private handleResize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.logicalW = Math.max(320, rect.width);
    this.logicalH = Math.max(240, rect.height);
    this.canvas.width = Math.round(this.logicalW * dpr);
    this.canvas.height = Math.round(this.logicalH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private handleBlur = () => {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.block = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    sound.unlock();
    const key = e.key.toLowerCase();

    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      e.preventDefault();
    }

    if (key === 'p' || key === 'escape') {
      if (this.phase === 'PLAYING') {
        this.setPaused(true);
      } else if (this.phase === 'PAUSED') {
        this.setPaused(false);
      }
      return;
    }

    if (key === 'enter') {
      if (this.phase === 'ROUND_END') {
        this.nextRound();
        return;
      }
      if (this.phase === 'VICTORY') {
        this.nextOpponent();
        return;
      }
      if (this.phase === 'DEFEAT' || this.phase === 'DRAW') {
        this.restartMatch();
        return;
      }
    }

    if (key === 'a' || key === 'arrowleft') this.input.left = true;
    if (key === 'd' || key === 'arrowright') this.input.right = true;
    if (key === 'w' || key === 'arrowup') {
      if (!this.input.up && this.phase === 'PLAYING') {
        this.player.jumpBufferTimer = 0.14;
      }
      this.input.up = true;
    }
    if (key === 's' || key === 'arrowdown') {
      this.input.down = true;
      this.input.block = true;
    }
    if (key === 'shift' && !e.repeat && this.phase === 'PLAYING') {
      this.triggerDash(this.player, this.input.left ? -1 : this.input.right ? 1 : this.player.facing);
    }

    if (this.phase !== 'PLAYING' || e.repeat) return;

    if (key === 'j' || key === 'z' || key === ' ') {
      this.queueAttack(this.player, 'punch');
    } else if (key === 'k' || key === 'x') {
      this.queueAttack(this.player, 'kick');
    } else if (key === 'l' || key === 'c' || key === 'e') {
      this.queueAttack(this.player, 'special');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (key === 'a' || key === 'arrowleft') this.input.left = false;
    if (key === 'd' || key === 'arrowright') this.input.right = false;
    if (key === 'w' || key === 'arrowup') this.input.up = false;
    if (key === 's' || key === 'arrowdown') {
      this.input.down = false;
      this.input.block = false;
    }
  };

  // Touch / Mouse control API
  public setMoveInput(dir: 'left' | 'right' | 'block', active: boolean) {
    sound.unlock();
    if (dir === 'left') this.input.left = active;
    if (dir === 'right') this.input.right = active;
    if (dir === 'block') this.input.block = active;
  }

  public triggerJump() {
    sound.unlock();
    if (this.phase === 'PLAYING') {
      this.player.jumpBufferTimer = 0.14;
    }
  }

  public triggerPlayerAction(action: 'punch' | 'kick' | 'special' | 'dash') {
    sound.unlock();
    if (this.phase !== 'PLAYING') return;
    if (action === 'dash') {
      this.triggerDash(this.player, this.input.left ? -1 : this.input.right ? 1 : this.player.facing);
    } else {
      this.queueAttack(this.player, action);
    }
  }

  public setDifficulty(diff: Difficulty) {
    this.difficulty = diff;
    if (this.phase === 'TITLE') {
      this.enemy = this.createEnemy(0);
    }
    this.emitHud();
  }

  public toggleMute() {
    sound.unlock();
    sound.muted = !sound.muted;
    this.emitHud();
  }

  public setPaused(paused: boolean) {
    if (paused && this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
    } else if (!paused && this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTs = performance.now();
    }
    this.emitHud();
  }

  public startNewGame(diff?: Difficulty) {
    sound.unlock();
    if (diff) this.difficulty = diff;
    this.stats = {
      ...this.makeInitialStats(1, 0),
      streak: 0,
      losses: 0,
    };
    this.beginRound(0);
  }

  public nextRound() {
    sound.unlock();
    this.stats.round += 1;
    this.beginRound(this.stats.enemyTier);
  }

  public startTiebreaker() {
    sound.unlock();
    this.stats.round += 1;
    this.beginRound(this.stats.enemyTier);
  }

  public nextOpponent() {
    sound.unlock();
    const nextTier = this.stats.enemyTier + 1;
    const prevStreak = this.stats.streak;
    this.stats = {
      ...this.makeInitialStats(1, nextTier),
      streak: prevStreak,
    };
    this.beginRound(nextTier);
  }

  public restartRound() {
    sound.unlock();
    this.beginRound(this.stats.enemyTier);
  }

  public restartMatch() {
    sound.unlock();
    const tier = this.stats.enemyTier;
    this.stats = {
      ...this.makeInitialStats(1, tier),
      streak: 0,
    };
    this.beginRound(tier);
  }

  public returnToTitle() {
    this.phase = 'TITLE';
    this.bannerText = '';
    this.player = this.createFighter('player', 'You', 390, 1, 100, '#171513', '#DC2626', '#FCA5A5');
    this.enemy = this.createEnemy(0);
    this.emitHud();
  }

  private beginRound(enemyTier: number) {
    this.player = this.createFighter('player', 'You', 380, 1, 100, '#171513', '#DC2626', '#FCA5A5');
    this.enemy = this.createEnemy(enemyTier);
    this.ai.reset();
    this.smears = [];
    this.floatingTexts = [];
    this.timer = WORLD.ROUND_SECONDS;
    this.hitstopTimer = 0;
    this.koFlash = 0;
    this.shakeMag = 0;
    this.cameraX = WORLD.WIDTH * 0.5;
    this.cameraZoom = 1.0;

    this.stats.damageDealt = 0;
    this.stats.damageTaken = 0;
    this.stats.maxCombo = 0;
    this.stats.blocksLanded = 0;
    this.stats.matchTime = 0;
    this.stats.winner = null;

    this.phase = 'INTRO';
    this.introTimer = 1.25;
    this.bannerText = `Round ${this.stats.round} — Ready!`;
    sound.playGong(false);
    this.emitHud();
  }

  private startLoop() {
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.update(rawDt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(rawDt: number) {
    // Always drift ambient petals smoothly
    this.petalTimer += rawDt;
    if (this.petalTimer > 0.7 && this.particles.filter((p) => p.kind === 'petal').length < 18) {
      this.petalTimer = 0;
      this.spawnPetal();
    }

    if (this.phase === 'PAUSED') return;

    const dt = this.phase === 'KO_SLOWMO' ? rawDt * 0.24 : rawDt;
    this.timeSec += dt;

    // Decay screen flash & camera shake even during hitstop
    this.koFlash = Math.max(0, this.koFlash - rawDt * 1.6);
    this.shakeMag = Math.max(0, this.shakeMag - rawDt * 58);

    if (this.phase === 'TITLE') {
      this.updateClothOnly(rawDt);
      this.updateParticles(rawDt * 0.7);
      return;
    }

    if (this.phase === 'INTRO') {
      this.introTimer -= rawDt;
      if (this.introTimer < 0.45) {
        this.bannerText = 'FIGHT!';
      }
      if (this.introTimer <= 0) {
        this.bannerText = '';
        this.phase = 'PLAYING';
        this.emitHud();
      }
      this.updateClothOnly(rawDt);
      this.updateParticles(rawDt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.updateParticles(rawDt * 0.15);
      return;
    }

    // Update KO slow-motion sequence
    if (this.phase === 'KO_SLOWMO') {
      this.koTimer -= rawDt;
      this.updateFighterPhysics(this.player, dt);
      this.updateFighterPhysics(this.enemy, dt);
      this.updateParticles(dt * 1.25);
      this.updateSmears(dt);
      this.updateFloatingTexts(rawDt * 0.55);
      this.updateCamera(rawDt, true);
      if (this.koTimer <= 0) {
        this.finishMatch(this.enemy.hp <= 0 ? 'player' : 'enemy');
      }
      return;
    }

    if (this.phase === 'ROUND_END' || this.phase === 'VICTORY' || this.phase === 'DEFEAT' || this.phase === 'DRAW') {
      this.updateClothOnly(rawDt * 0.8);
      this.updateParticles(rawDt * 0.75);
      this.updateFloatingTexts(rawDt);
      return;
    }

    // Active gameplay loop
    this.stats.matchTime += dt;
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer <= 0) {
      this.resolveTimeout();
      return;
    }

    // Auto-face opponent when idle/walking/blocking/ground-neutral
    this.updateFacing(this.player, this.enemy);
    this.updateFacing(this.enemy, this.player);

    // Player controls
    const playerMoveDir: -1 | 0 | 1 = this.input.left && !this.input.right ? -1 : this.input.right && !this.input.left ? 1 : 0;
    this.applyControls(this.player, playerMoveDir, this.input.block, dt);

    // Autonomous Opponent AI
    const aiCmd = this.ai.update(dt, this.enemy, this.player, this.difficulty, this.stats.enemyTier);
    if (aiCmd.jump) this.enemy.jumpBufferTimer = 0.12;
    if (aiCmd.action === 'dash') {
      this.triggerDash(this.enemy, aiCmd.moveDir || this.enemy.facing);
    } else if (aiCmd.action) {
      this.queueAttack(this.enemy, aiCmd.action);
    }
    this.applyControls(this.enemy, aiCmd.moveDir, aiCmd.block, dt);

    // Update fighter state machines & physics
    this.updateFighterPhysics(this.player, dt);
    this.updateFighterPhysics(this.enemy, dt);

    // Keep fighters from passing straight through each other on ground
    this.resolvePushbox();

    // Check active attack hitboxes
    this.checkHit(this.player, this.enemy);
    this.checkHit(this.enemy, this.player);

    // Trailing delayed HP bars
    this.player.displayHp += (this.player.hp - this.player.displayHp) * Math.min(1, rawDt * 6.5);
    this.enemy.displayHp += (this.enemy.hp - this.enemy.displayHp) * Math.min(1, rawDt * 6.5);

    this.updateParticles(dt);
    this.updateSmears(dt);
    this.updateFloatingTexts(dt);
    this.updateCamera(rawDt, false);

    // Check KO condition
    if (this.enemy.hp <= 0 || this.player.hp <= 0) {
      this.triggerKO(this.enemy.hp <= 0 ? this.enemy : this.player);
    }

    // Throttle HUD emissions (~20fps keeps React super lightweight)
    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateClothOnly(dt: number) {
    const floorY = this.getWorldFloorY();
    const ps = computeSkeleton(this.player, floorY, this.timeSec);
    const es = computeSkeleton(this.enemy, floorY, this.timeSec);
    updateCloth(this.player.cloth, ps.head.x - this.player.facing * 9, ps.head.y - 3, this.player.facing, dt, this.timeSec);
    updateCloth(this.enemy.cloth, es.hip.x - this.enemy.facing * 6, es.hip.y - 4, this.enemy.facing, dt, this.timeSec + 1.1);
  }

  private updateFacing(a: Fighter, b: Fighter) {
    if (a.state === 'idle' || a.state === 'walk' || a.state === 'block') {
      if (Math.abs(b.x - a.x) > 8) {
        a.facing = b.x >= a.x ? 1 : -1;
      }
    }
  }

  private triggerDash(f: Fighter, dir: 1 | -1) {
    if (f.dashCooldown > 0 || f.y < 0) return;
    if (f.state !== 'idle' && f.state !== 'walk' && f.state !== 'block') return;
    f.state = 'dash';
    f.stateTime = 0;
    f.vx = dir * WORLD.DASH_SPEED;
    f.dashCooldown = 0.72;
    sound.playWhoosh(false);
    this.spawnDust(f.x, this.getWorldFloorY(), 7, dir);
  }

  private queueAttack(f: Fighter, type: 'punch' | 'kick' | 'special') {
    f.attackBuffer = { move: type, timer: 0.16 };
  }

  private pickMoveForFighter(f: Fighter, type: 'punch' | 'kick' | 'special'): MoveDef | null {
    if (type === 'special') {
      return f.energy >= MOVES.special.energyCost ? MOVES.special : null;
    }
    if (f.y < -12) {
      return MOVES.airKick;
    }
    if (f.state === 'attack' && f.currentMove) {
      // Smooth combo chaining
      if (f.currentMove.id === 'jab') return type === 'punch' ? MOVES.cross : MOVES.frontKick;
      if (f.currentMove.id === 'cross') return type === 'punch' ? MOVES.uppercut : MOVES.roundhouse;
      if (f.currentMove.id === 'frontKick') return type === 'kick' ? MOVES.roundhouse : MOVES.cross;
      return null;
    }
    return type === 'punch' ? MOVES.jab : MOVES.frontKick;
  }

  private startMove(f: Fighter, move: MoveDef) {
    if (move.energyCost > 0) {
      f.energy = Math.max(0, f.energy - move.energyCost);
      sound.playSpecial();
      this.spawnRing(f.x, this.getWorldFloorY() + f.y - 68, f.colorAccent, 68);
    } else {
      sound.playWhoosh(Boolean(move.heavy));
    }
    f.state = 'attack';
    f.stateTime = 0;
    f.currentMove = move;
    f.moveHasHit = false;
    f.attackBuffer = null;
    f.nextComboMove = null;
    this.moveSerial += 1;

    // Gentle forward momentum lunge during attack startup
    f.vx = f.facing * move.lungeX;
  }

  private applyControls(f: Fighter, moveDir: -1 | 0 | 1, blockHeld: boolean, dt: number) {
    f.blockHeld = blockHeld;
    f.jumpBufferTimer = Math.max(0, f.jumpBufferTimer - dt);
    if (f.attackBuffer) {
      f.attackBuffer.timer -= dt;
      if (f.attackBuffer.timer <= 0) f.attackBuffer = null;
    }

    // Consume buffered attack if idle/walking/blocking/jumping OR during attack cancel window
    if (f.attackBuffer) {
      const canNeutral = f.state === 'idle' || f.state === 'walk' || f.state === 'block' || f.state === 'jump' || f.state === 'fall' || f.state === 'dash';
      let canCancel = false;
      if (f.state === 'attack' && f.currentMove) {
        const totalActiveEnd = f.currentMove.startup + f.currentMove.active;
        canCancel = f.moveHasHit && f.stateTime >= totalActiveEnd * 0.85;
      }
      if (canNeutral || canCancel) {
        const chosen = this.pickMoveForFighter(f, f.attackBuffer.move);
        if (chosen) {
          this.startMove(f, chosen);
          return;
        } else if (f.attackBuffer.move === 'special') {
          f.attackBuffer = null;
        }
      }
    }

    // Jump execution (with coyote time)
    if (f.jumpBufferTimer > 0 && f.coyoteTimer > 0) {
      if (f.state === 'idle' || f.state === 'walk' || f.state === 'block' || f.state === 'dash') {
        f.vy = WORLD.JUMP_VEL;
        f.y = -2;
        f.state = 'jump';
        f.stateTime = 0;
        f.coyoteTimer = 0;
        f.jumpBufferTimer = 0;
        f.vx = moveDir * WORLD.WALK_SPEED * 1.08;
        sound.playJump();
        this.spawnDust(f.x, this.getWorldFloorY(), 6, 0);
        return;
      }
    }

    // Neutral movement & block
    if (f.state === 'idle' || f.state === 'walk' || f.state === 'block') {
      if (blockHeld && f.y >= 0) {
        f.state = 'block';
        f.vx *= Math.pow(0.001, dt);
      } else if (moveDir !== 0) {
        f.state = 'walk';
        const forward = moveDir === f.facing;
        f.vx = moveDir * (forward ? WORLD.WALK_SPEED : WORLD.BACK_WALK_SPEED);
        f.walkPhase += dt * (forward ? 12.5 : -10);
      } else {
        f.state = 'idle';
        f.vx *= Math.pow(0.0004, dt);
      }
    } else if (f.state === 'jump' || f.state === 'fall') {
      // Subtle air steering
      f.vx += moveDir * 520 * dt;
      f.vx = Math.max(-390, Math.min(390, f.vx));
    }
  }

  private updateFighterPhysics(f: Fighter, dt: number) {
    f.stateTime += dt;
    f.flashTimer = Math.max(0, f.flashTimer - dt);
    f.guardBreakFlash = Math.max(0, f.guardBreakFlash - dt);
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);

    // Subtle passive energy trickle
    if (f.state !== 'ko') {
      f.energy = Math.min(100, f.energy + dt * 2.2);
    }

    // Combo decay timer
    if (f.comboTimer > 0) {
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) f.comboCount = 0;
    }

    // State timeouts
    if (f.state === 'dash') {
      if (f.stateTime >= 0.19) {
        f.state = 'idle';
        f.vx *= 0.35;
      }
    } else if (f.state === 'attack' && f.currentMove) {
      const m = f.currentMove;
      const total = m.startup + m.active + m.recovery;
      // Add kinetic smear arc exactly when active frames begin
      if (Math.abs(f.stateTime - m.startup) < dt * 1.15 && f.stateTime >= m.startup - dt * 0.5) {
        this.spawnMoveSmear(f, m);
      }
      f.vx *= Math.pow(m.id === 'special' ? 0.08 : 0.02, dt);
      if (f.stateTime >= total) {
        f.currentMove = null;
        f.state = f.y < 0 ? 'fall' : 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'hitstun') {
      f.vx *= Math.pow(0.03, dt);
      f.hitstunTimer -= dt;
      if (f.hitstunTimer <= 0) {
        f.hitstunTimer = 0;
        f.state = f.y < 0 ? 'fall' : 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'knockdown') {
      f.vx *= Math.pow(0.04, dt);
      f.koRot += (Math.PI * 0.48 * -f.facing - f.koRot) * Math.min(1, dt * 11);
      if (f.y >= 0 && f.stateTime >= 0.85 && f.hp > 0) {
        f.state = 'getup';
        f.stateTime = 0;
        f.koRot = 0;
      }
    } else if (f.state === 'getup') {
      if (f.stateTime >= 0.42) {
        f.state = 'idle';
        f.stateTime = 0;
      }
    } else if (f.state === 'ko') {
      f.vx *= Math.pow(0.05, dt);
      const targetRot = Math.PI * 0.49 * -f.facing;
      f.koRot += f.koRotVel * dt;
      f.koRotVel *= Math.pow(0.08, dt);
      f.koRot += (targetRot - f.koRot) * Math.min(1, dt * 6);
    }

    // Apply velocity
    f.x += f.vx * dt;
    if (f.y < 0 || f.vy < 0) {
      f.vy += WORLD.GRAVITY * dt;
      f.y += f.vy * dt;
      if (f.state === 'jump' && f.vy > 0) {
        f.state = 'fall';
      }
    }

    // Floor collision
    if (f.y >= 0) {
      if (f.vy > 280) {
        this.spawnDust(f.x, this.getWorldFloorY(), 8, 0);
        if (f.state === 'knockdown' || f.state === 'ko') {
          this.shakeMag = Math.max(this.shakeMag, 8);
          sound.playHit(false, 1);
          // Mini bounce
          f.vy = -f.vy * 0.25;
          f.y = -2;
        } else {
          f.y = 0;
          f.vy = 0;
        }
      } else {
        f.y = 0;
        f.vy = 0;
      }
      if (f.y === 0) {
        f.coyoteTimer = 0.09;
        if (f.state === 'jump' || f.state === 'fall') {
          f.state = 'idle';
          f.stateTime = 0;
        }
      }
    } else {
      f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);
    }

    // Arena wall clamping
    if (f.x < WORLD.LEFT_BOUND) {
      f.x = WORLD.LEFT_BOUND;
      if (f.vx < -100 && (f.state === 'hitstun' || f.state === 'knockdown')) {
        f.vx = -f.vx * 0.35;
        this.shakeMag = Math.max(this.shakeMag, 6);
      } else {
        f.vx = Math.max(0, f.vx);
      }
    } else if (f.x > WORLD.RIGHT_BOUND) {
      f.x = WORLD.RIGHT_BOUND;
      if (f.vx > 100 && (f.state === 'hitstun' || f.state === 'knockdown')) {
        f.vx = -f.vx * 0.35;
        this.shakeMag = Math.max(this.shakeMag, 6);
      } else {
        f.vx = Math.min(0, f.vx);
      }
    }

    // Update cloth ribbons
    const floorY = this.getWorldFloorY();
    const skel = computeSkeleton(f, floorY, this.timeSec);
    if (f.id === 'player') {
      updateCloth(f.cloth, skel.head.x - f.facing * 9, skel.head.y - 3, f.facing, dt, this.timeSec);
    } else {
      updateCloth(f.cloth, skel.hip.x - f.facing * 6, skel.hip.y - 4, f.facing, dt, this.timeSec + 1.1);
    }
  }

  private resolvePushbox() {
    if (this.player.state === 'ko' || this.enemy.state === 'ko') return;
    if (Math.abs(this.player.y - this.enemy.y) > 95) return;

    const minDist = WORLD.PUSH_RADIUS * 2;
    const dx = this.enemy.x - this.player.x;
    const dist = Math.abs(dx);
    if (dist < minDist) {
      const push = (minDist - dist) * 0.5;
      const sign = dx >= 0 ? 1 : -1;
      this.player.x = Math.max(WORLD.LEFT_BOUND, this.player.x - sign * push);
      this.enemy.x = Math.min(WORLD.RIGHT_BOUND, this.enemy.x + sign * push);
    }
  }

  private checkHit(attacker: Fighter, defender: Fighter) {
    if (attacker.state !== 'attack' || !attacker.currentMove || attacker.moveHasHit) return;
    if (defender.state === 'ko' || defender.state === 'knockdown' || defender.state === 'getup') return;

    const m = attacker.currentMove;
    if (attacker.stateTime < m.startup || attacker.stateTime > m.startup + m.active) return;

    const floorY = this.getWorldFloorY();
    const hitX = attacker.x + attacker.facing * (m.reach * 0.72);
    const hitY = floorY + attacker.y - 60 + m.hitYOffset;

    // Defender torso hurtbox capsule
    const defCenterX = defender.x;
    const defTopY = floorY + defender.y - 122;
    const defBotY = floorY + defender.y - 18;
    const closestY = Math.max(defTopY, Math.min(defBotY, hitY));
    const dx = Math.abs(hitX - defCenterX);
    const dy = Math.abs(hitY - closestY);

    if (dx <= m.hitRadius + 28 && dy <= m.hitRadius + 14) {
      attacker.moveHasHit = true;
      attacker.energy = Math.min(100, attacker.energy + m.energyGain);

      const impactX = (hitX + defCenterX) * 0.5;
      const impactY = closestY;
      const blocked =
        defender.state === 'block' &&
        !m.unblockable &&
        Math.sign(attacker.x - defender.x) === defender.facing;

      if (blocked) {
        defender.hp = Math.max(1, defender.hp - m.chipDamage);
        defender.vx = attacker.facing * m.knockbackX * 0.52;
        defender.guardBreakFlash = 0.14;
        defender.energy = Math.min(100, defender.energy + 6);
        this.hitstopTimer = 0.032;
        this.shakeMag = Math.max(this.shakeMag, 4.5);
        sound.playBlock();
        if (defender.id === 'player') this.stats.blocksLanded += 1;

        this.spawnSparks(impactX, impactY, 8, '#FDE68A', attacker.facing);
        this.spawnFloatingText(impactX, impactY - 38, 'BLOCK!', undefined, '#FDE68A', 24);
      } else {
        // Direct hit!
        attacker.comboCount += 1;
        attacker.comboTimer = 2.0;
        const comboScale = Math.max(0.62, 1 - (attacker.comboCount - 1) * 0.08);
        const dmg = Math.max(2, Math.round(m.damage * comboScale));
        defender.hp = Math.max(0, defender.hp - dmg);
        defender.flashTimer = 0.11;
        defender.energy = Math.min(100, defender.energy + 5);

        if (attacker.id === 'player') {
          this.stats.damageDealt += dmg;
          this.stats.maxCombo = Math.max(this.stats.maxCombo, attacker.comboCount);
        } else {
          this.stats.damageTaken += dmg;
        }

        defender.vx = attacker.facing * m.knockbackX;
        if (m.launches || m.knockbackY < -180 || defender.y < -8) {
          defender.vy = m.knockbackY || -240;
          defender.y = Math.min(defender.y, -4);
        }

        if (m.knockdown) {
          defender.state = 'knockdown';
          defender.stateTime = 0;
          defender.hitstunTimer = 0;
          defender.currentMove = null;
          defender.koRotVel = -attacker.facing * 6;
        } else {
          defender.state = 'hitstun';
          defender.stateTime = 0;
          defender.hitstunTimer = m.hitstun;
          defender.currentMove = null;
        }

        this.hitstopTimer = m.hitstop;
        this.shakeMag = Math.max(this.shakeMag, m.heavy ? 14 : 6.5);
        sound.playHit(Boolean(m.heavy), attacker.comboCount);

        // Rich ink + spark burst
        this.spawnInkBurst(impactX, impactY, m.heavy ? 18 : 10, attacker.id === 'player' ? '#DC2626' : '#D97706', attacker.facing);
        this.spawnSparks(impactX, impactY, m.heavy ? 14 : 7, m.id === 'special' ? '#FCD34D' : '#FFFFFF', attacker.facing);
        if (m.heavy) {
          this.spawnRing(impactX, impactY, attacker.colorAccent, m.id === 'special' ? 92 : 56);
        }

        const comboLabel = attacker.comboCount >= 2 ? `${attacker.comboCount}x COMBO!` : undefined;
        this.spawnFloatingText(
          impactX,
          impactY - 40,
          `-${dmg}`,
          comboLabel,
          attacker.id === 'player' ? '#FEF08A' : '#FCA5A5',
          m.heavy ? 40 : 30
        );
      }
    }
  }

  private triggerKO(loser: Fighter) {
    this.phase = 'KO_SLOWMO';
    this.koTimer = 1.35;
    this.koFlash = 0.72;
    this.shakeMag = 24;
    this.hitstopTimer = 0.14;
    loser.state = 'ko';
    loser.stateTime = 0;
    loser.vy = -440;
    loser.vx = loser.facing * -540;
    loser.koRotVel = loser.facing * -7.2;
    loser.hp = 0;
    this.bannerText = 'K.O.!';
    sound.playGong(true);

    const floorY = this.getWorldFloorY();
    this.spawnInkBurst(loser.x, floorY + loser.y - 72, 34, loser.id === 'enemy' ? '#DC2626' : '#D97706', -loser.facing as 1 | -1);
    this.spawnRing(loser.x, floorY + loser.y - 72, '#DC2626', 140);
    this.emitHud();
  }

  private resolveTimeout() {
    if (this.player.hp >= this.enemy.hp) {
      this.finishMatch('player');
    } else {
      this.finishMatch('enemy');
    }
  }

  private finishMatch(roundWinner: 'player' | 'enemy') {
    this.bannerText = '';
    this.stats.lastRoundWinner = roundWinner;

    // Accumulate full-match stats
    this.stats.matchDamageDealt += this.stats.damageDealt;
    this.stats.matchMaxCombo = Math.max(this.stats.matchMaxCombo, this.stats.maxCombo);
    this.stats.matchTotalTime += this.stats.matchTime;

    if (roundWinner === 'player') {
      this.stats.playerRoundWins += 1;
    } else {
      this.stats.enemyRoundWins += 1;
    }

    const pWins = this.stats.playerRoundWins;
    const eWins = this.stats.enemyRoundWins;

    if (pWins >= MATCH_RULES.ROUNDS_TO_WIN) {
      this.stats.winner = 'player';
      this.stats.streak += 1;
      this.stats.wins += 1;
      this.records.totalWins += 1;
      if (this.stats.streak > this.records.bestStreak) {
        this.records.bestStreak = this.stats.streak;
        this.stats.bestStreak = this.stats.streak;
      }
      saveRecords(this.records);
      this.phase = 'VICTORY';
    } else if (eWins >= MATCH_RULES.ROUNDS_TO_WIN) {
      this.stats.winner = 'enemy';
      this.stats.losses += 1;
      this.stats.streak = 0;
      this.phase = 'DEFEAT';
    } else if (this.stats.round >= MATCH_RULES.MAX_ROUNDS) {
      if (pWins > eWins) {
        this.stats.winner = 'player';
        this.stats.streak += 1;
        this.stats.wins += 1;
        this.records.totalWins += 1;
        if (this.stats.streak > this.records.bestStreak) {
          this.records.bestStreak = this.stats.streak;
          this.stats.bestStreak = this.stats.streak;
        }
        saveRecords(this.records);
        this.phase = 'VICTORY';
      } else if (eWins > pWins) {
        this.stats.winner = 'enemy';
        this.stats.losses += 1;
        this.stats.streak = 0;
        this.phase = 'DEFEAT';
      } else {
        this.stats.winner = 'draw';
        this.phase = 'DRAW';
      }
    } else {
      this.phase = 'ROUND_END';
    }

    this.emitHud();
  }

  private spawnMoveSmear(f: Fighter, m: MoveDef) {
    const floorY = this.getWorldFloorY();
    const color =
      m.trailColor === 'gold'
        ? '#F59E0B'
        : m.trailColor === 'accent'
        ? f.colorAccent
        : 'rgba(24, 21, 18, 0.72)';

    const baseX = f.x + f.facing * 18;
    const baseY = floorY + f.y - 72;

    let arc: SmearArc;
    if (m.id === 'uppercut') {
      arc = { x: baseX, y: baseY - 12, facing: f.facing, radius: 66, startAngle: 0.9, endAngle: -1.15, color, life: 0.16, maxLife: 0.16, width: 14 };
    } else if (m.id === 'roundhouse') {
      arc = { x: baseX, y: baseY - 10, facing: f.facing, radius: 88, startAngle: 0.75, endAngle: -0.95, color, life: 0.18, maxLife: 0.18, width: 18 };
    } else if (m.id === 'special') {
      arc = { x: baseX + f.facing * 18, y: baseY, facing: f.facing, radius: 102, startAngle: -1.0, endAngle: 1.0, color, life: 0.24, maxLife: 0.24, width: 24 };
    } else if (m.id === 'frontKick' || m.id === 'airKick') {
      arc = { x: baseX, y: baseY + 14, facing: f.facing, radius: 74, startAngle: 0.5, endAngle: -0.35, color, life: 0.13, maxLife: 0.13, width: 12 };
    } else {
      arc = { x: baseX, y: baseY - 22, facing: f.facing, radius: 64, startAngle: -0.45, endAngle: 0.35, color, life: 0.11, maxLife: 0.11, width: 10 };
    }
    this.smears.push(arc);
  }

  private spawnInkBurst(x: number, y: number, count: number, accent: string, dir: 1 | -1) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.random() - 0.5) * 1.6 + (dir === 1 ? 0 : Math.PI);
      const spd = 140 + Math.random() * 440;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 3 + Math.random() * 5.5,
        color: i % 3 === 0 ? accent : '#1A1715',
        alpha: 0.92,
        life: 0.32 + Math.random() * 0.32,
        maxLife: 0.64,
        gravity: 960,
        kind: 'ink',
      });
    }
  }

  private spawnSparks(x: number, y: number, count: number, color: string, dir: 1 | -1) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.random() - 0.5) * 2.2 + (dir === 1 ? 0 : Math.PI);
      const spd = 240 + Math.random() * 480;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3.5 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: 0.14 + Math.random() * 0.14,
        maxLife: 0.28,
        gravity: 220,
        kind: 'spark',
      });
    }
  }

  private spawnRing(x: number, y: number, color: string, size: number) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size,
      color,
      alpha: 0.85,
      life: 0.26,
      maxLife: 0.26,
      gravity: 0,
      kind: 'ring',
    });
  }

  private spawnDust(x: number, floorY: number, count: number, dir: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: floorY - 4,
        vx: dir === 0 ? (Math.random() - 0.5) * 140 : -dir * (60 + Math.random() * 140),
        vy: -25 - Math.random() * 55,
        size: 7 + Math.random() * 8,
        color: '#D5CBB8',
        alpha: 0.45,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: -40,
        kind: 'dust',
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, subText: string | undefined, color: string, size: number) {
    this.floatingTexts.push({
      x,
      y,
      vy: -88,
      text,
      subText,
      color,
      size,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'petal') {
        p.x += (p.vx + Math.sin(this.timeSec * 2 + i) * 22) * dt;
        p.y += p.vy * dt;
        p.angle = (p.angle || 0) + (p.spin || 0) * dt;
        if (p.y > 760) {
          this.particles.splice(i, 1);
        }
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateSmears(dt: number) {
    for (let i = this.smears.length - 1; i >= 0; i--) {
      this.smears[i].life -= dt;
      if (this.smears[i].life <= 0) this.smears.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.18, dt);
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateCamera(rawDt: number, koFocus: boolean) {
    const midX = (this.player.x + this.enemy.x) * 0.5;
    const dist = Math.abs(this.player.x - this.enemy.x);
    const baseScale = computeViewScale(this.logicalW, this.logicalH);
    const visibleWorldW = this.logicalW / Math.max(0.1, baseScale);
    const neededZoom = Math.min(1.08, (visibleWorldW * 0.78) / Math.max(300, dist + 170));
    const targetZoom = koFocus
      ? Math.max(0.95, Math.min(1.16, neededZoom * 1.12))
      : Math.max(0.58, Math.min(1.08, Math.min(neededZoom, 1.11 - dist / 1450)));

    this.cameraX += (midX - this.cameraX) * Math.min(1, rawDt * 6.5);
    this.cameraZoom += (targetZoom - this.cameraZoom) * Math.min(1, rawDt * 5.0);
  }

  private render() {
    const shakeX = (Math.random() - 0.5) * this.shakeMag * 2;
    const shakeY = (Math.random() - 0.5) * this.shakeMag * 2;
    this.renderer.render(this.ctx, this.logicalW, this.logicalH, {
      player: this.player,
      enemy: this.enemy,
      particles: this.particles,
      smears: this.smears,
      floatingTexts: this.floatingTexts,
      cameraX: this.cameraX,
      cameraZoom: this.cameraZoom,
      shakeX,
      shakeY,
      timeSec: this.timeSec,
      koFlash: this.koFlash,
      koSlowMo: this.phase === 'KO_SLOWMO',
    });
  }

  private emitHud() {
    this.onHudUpdate({
      phase: this.phase,
      difficulty: this.difficulty,
      playerHp: Math.round(this.player.hp),
      playerMaxHp: this.player.maxHp,
      playerDisplayHp: this.player.displayHp,
      playerEnergy: Math.round(this.player.energy),
      playerCombo: this.player.comboCount,
      playerRoundWins: this.stats.playerRoundWins,
      enemyName: this.enemy.name,
      enemyHp: Math.round(this.enemy.hp),
      enemyMaxHp: this.enemy.maxHp,
      enemyDisplayHp: this.enemy.displayHp,
      enemyEnergy: Math.round(this.enemy.energy),
      enemyCombo: this.enemy.comboCount,
      enemyRoundWins: this.stats.enemyRoundWins,
      enemyTier: this.stats.enemyTier,
      timer: Math.ceil(this.timer),
      round: this.stats.round,
      maxRounds: MATCH_RULES.MAX_ROUNDS,
      roundsToWin: MATCH_RULES.ROUNDS_TO_WIN,
      streak: this.stats.streak,
      bestStreak: this.stats.bestStreak,
      wins: this.stats.wins,
      muted: sound.muted,
      bannerText: this.bannerText,
      stats: { ...this.stats },
      playerState: this.player.state,
      enemyState: this.enemy.state,
    });
  }
}
