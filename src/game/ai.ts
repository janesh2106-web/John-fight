import { Difficulty, Fighter } from './types';

export interface AiCommand {
  moveDir: -1 | 0 | 1;
  jump: boolean;
  block: boolean;
  action: 'punch' | 'kick' | 'special' | 'dash' | null;
}

interface AiProfile {
  decisionInterval: number;
  aggression: number; // 0..1 chance to press attack in range
  blockChance: number; // 0..1 chance to block incoming move
  comboFollowup: number; // 0..1 chance to chain combo attacks
  specialChance: number; // 0..1 chance to unleash special when ready
  jumpAttackChance: number;
  retreatChance: number;
  reactionDelay: number;
}

const PROFILES: Record<Difficulty, AiProfile> = {
  easy: {
    decisionInterval: 0.42,
    aggression: 0.42,
    blockChance: 0.14,
    comboFollowup: 0.28,
    specialChance: 0.18,
    jumpAttackChance: 0.08,
    retreatChance: 0.22,
    reactionDelay: 0.28,
  },
  normal: {
    decisionInterval: 0.26,
    aggression: 0.65,
    blockChance: 0.36,
    comboFollowup: 0.56,
    specialChance: 0.42,
    jumpAttackChance: 0.18,
    retreatChance: 0.16,
    reactionDelay: 0.16,
  },
  hard: {
    decisionInterval: 0.16,
    aggression: 0.84,
    blockChance: 0.6,
    comboFollowup: 0.8,
    specialChance: 0.66,
    jumpAttackChance: 0.28,
    retreatChance: 0.14,
    reactionDelay: 0.09,
  },
};

export class OpponentAI {
  private decisionTimer = 0;
  private mode: 'approach' | 'retreat' | 'circle' | 'holdBlock' | 'combo' = 'approach';
  private modeTimer = 0;
  private blockTimer = 0;
  private attackCooldown = 0.5;
  private jumpKickQueued = false;

  public reset() {
    this.decisionTimer = 0.25;
    this.mode = 'approach';
    this.modeTimer = 0.3;
    this.blockTimer = 0;
    this.attackCooldown = 0.55;
    this.jumpKickQueued = false;
  }

  public update(
    dt: number,
    enemy: Fighter,
    player: Fighter,
    difficulty: Difficulty,
    tier: number
  ): AiCommand {
    const base = PROFILES[difficulty];
    // Subtle tier scaling so later defeated opponents feel sharper
    const tierBonus = Math.min(tier * 0.04, 0.14);
    const p: AiProfile = {
      ...base,
      aggression: Math.min(0.95, base.aggression + tierBonus),
      blockChance: Math.min(0.75, base.blockChance + tierBonus * 0.7),
      comboFollowup: Math.min(0.92, base.comboFollowup + tierBonus),
      decisionInterval: Math.max(0.11, base.decisionInterval - tier * 0.015),
    };

    const cmd: AiCommand = {
      moveDir: 0,
      jump: false,
      block: false,
      action: null,
    };

    if (enemy.state === 'ko' || enemy.state === 'knockdown' || enemy.state === 'getup' || enemy.state === 'hitstun') {
      return cmd;
    }

    const dx = player.x - enemy.x;
    const dist = Math.abs(dx);
    const dirToPlayer: 1 | -1 = dx >= 0 ? 1 : -1;

    this.decisionTimer -= dt;
    this.modeTimer -= dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.blockTimer > 0) this.blockTimer -= dt;

    // Airborne AI performs flying kick when near player
    if (enemy.y < -15) {
      if (this.jumpKickQueued && dist < 145 && enemy.state !== 'attack') {
        cmd.action = 'kick';
        this.jumpKickQueued = false;
      }
      if (dist > 60) cmd.moveDir = dirToPlayer;
      return cmd;
    } else {
      this.jumpKickQueued = false;
    }

    // Immediate reactive defense if player attacks at close range
    const playerAttacking = player.state === 'attack' && player.currentMove !== null;
    if (
      playerAttacking &&
      dist < (player.currentMove!.reach + 55) &&
      enemy.state !== 'attack' &&
      this.blockTimer <= 0 &&
      this.decisionTimer <= 0.06
    ) {
      if (Math.random() < p.blockChance) {
        this.blockTimer = 0.28 + Math.random() * 0.24;
        this.mode = 'holdBlock';
        this.decisionTimer = p.reactionDelay + 0.12;
      } else if (Math.random() < p.retreatChance * 0.7 && dist > 95) {
        this.mode = 'retreat';
        this.modeTimer = 0.26;
      }
    }

    if (this.blockTimer > 0 && playerAttacking && dist < 185) {
      cmd.block = true;
      return cmd;
    }

    // Follow up active combo cleanly
    if (enemy.state === 'attack' && enemy.currentMove) {
      const progress = enemy.stateTime / (enemy.currentMove.startup + enemy.currentMove.active + enemy.currentMove.recovery);
      if (progress > 0.42 && progress < 0.86 && dist < 140 && Math.random() < p.comboFollowup * dt * 10) {
        if (enemy.currentMove.id === 'jab') {
          cmd.action = 'punch';
        } else if (enemy.currentMove.id === 'cross') {
          cmd.action = Math.random() < 0.55 ? 'kick' : 'punch';
        } else if (enemy.currentMove.id === 'frontKick') {
          cmd.action = Math.random() < 0.48 ? 'kick' : null;
        }
      }
      return cmd;
    }

    // Re-evaluate high-level spacing/mode periodically
    if (this.decisionTimer <= 0 || this.modeTimer <= 0) {
      this.decisionTimer = p.decisionInterval * (0.75 + Math.random() * 0.55);

      if (player.state === 'knockdown') {
        // Respectful martial arts spacing while player gets up, sometimes close in
        this.mode = dist > 180 ? 'approach' : 'retreat';
        this.modeTimer = 0.35;
      } else if (dist > 260) {
        this.mode = 'approach';
        this.modeTimer = 0.42;
      } else if (dist > 145) {
        const r = Math.random();
        if (r < p.aggression * 0.75) {
          this.mode = 'approach';
          this.modeTimer = 0.32;
        } else if (r < p.aggression * 0.75 + p.retreatChance) {
          this.mode = 'retreat';
          this.modeTimer = 0.28;
        } else {
          this.mode = 'circle';
          this.modeTimer = 0.3;
        }
      } else {
        // Close combat range
        const r = Math.random();
        if (r < p.aggression) {
          this.mode = 'combo';
          this.modeTimer = 0.25;
        } else if (r < p.aggression + p.retreatChance) {
          this.mode = 'retreat';
          this.modeTimer = 0.3;
        } else {
          this.mode = 'circle';
          this.modeTimer = 0.22;
        }
      }
    }

    // Execute special lunge attack when in mid-range and meter >= 50
    if (
      this.attackCooldown <= 0 &&
      enemy.energy >= 50 &&
      dist > 110 &&
      dist < 305 &&
      player.state !== 'knockdown' &&
      Math.random() < p.specialChance * dt * 2.4
    ) {
      cmd.action = 'special';
      this.attackCooldown = difficulty === 'hard' ? 0.55 : 0.9;
      return cmd;
    }

    // Jump-in attack from mid-range
    if (
      this.attackCooldown <= 0 &&
      dist > 155 &&
      dist < 285 &&
      player.state !== 'knockdown' &&
      Math.random() < p.jumpAttackChance * dt * 1.4
    ) {
      cmd.jump = true;
      cmd.moveDir = dirToPlayer;
      this.jumpKickQueued = true;
      this.attackCooldown = 0.65;
      return cmd;
    }

    // Movement by mode
    if (this.mode === 'approach') {
      cmd.moveDir = dirToPlayer;
      if (dist > 280 && enemy.dashCooldown <= 0 && Math.random() < p.aggression * dt * 1.8) {
        cmd.action = 'dash';
      }
    } else if (this.mode === 'retreat') {
      cmd.moveDir = (dirToPlayer * -1) as 1 | -1;
    } else if (this.mode === 'circle') {
      cmd.moveDir = Math.sin(performance.now() * 0.005) > 0 ? dirToPlayer : ((dirToPlayer * -1) as 1 | -1);
    }

    // Trigger melee attacks when inside range
    if (
      this.attackCooldown <= 0 &&
      player.state !== 'knockdown' &&
      player.state !== 'ko' &&
      dist < 130 &&
      (this.mode === 'combo' || this.mode === 'approach')
    ) {
      const roll = Math.random();
      if (dist < 92) {
        cmd.action = roll < 0.62 ? 'punch' : 'kick';
      } else {
        cmd.action = roll < 0.3 ? 'punch' : 'kick';
      }
      this.attackCooldown =
        difficulty === 'easy'
          ? 0.58 + Math.random() * 0.4
          : difficulty === 'normal'
          ? 0.36 + Math.random() * 0.25
          : 0.2 + Math.random() * 0.16;
    }

    return cmd;
  }
}
