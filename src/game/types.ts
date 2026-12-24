export type GamePhase = 'TITLE' | 'INTRO' | 'PLAYING' | 'PAUSED' | 'KO_SLOWMO' | 'ROUND_END' | 'VICTORY' | 'DEFEAT' | 'DRAW';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type FighterState =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'fall'
  | 'block'
  | 'attack'
  | 'hitstun'
  | 'knockdown'
  | 'getup'
  | 'dash'
  | 'ko';

export type MoveId = 'jab' | 'cross' | 'uppercut' | 'frontKick' | 'roundhouse' | 'airKick' | 'special';

export interface MoveDef {
  id: MoveId;
  nameTa: string;
  startup: number; // seconds before hitbox activates
  active: number; // seconds hitbox is active
  recovery: number; // seconds after hitbox ends
  damage: number;
  chipDamage: number;
  knockbackX: number;
  knockbackY: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  reach: number; // horizontal reach from fighter center
  hitYOffset: number; // vertical center of hitbox relative to hip (negative = up)
  hitRadius: number;
  lungeX: number; // forward burst velocity at startup/active
  energyGain: number;
  energyCost: number;
  launches?: boolean;
  knockdown?: boolean;
  unblockable?: boolean;
  heavy?: boolean;
  trailColor: 'accent' | 'ink' | 'gold';
}

export interface ClothNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

export interface Fighter {
  id: 'player' | 'enemy';
  name: string;
  x: number;
  y: number; // feet y position (0 = floor level, negative = airborne)
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  displayHp: number; // trailing delayed bar value
  energy: number; // 0..100 special gauge
  state: FighterState;
  stateTime: number;
  hitstunTimer: number;
  currentMove: MoveDef | null;
  moveHasHit: boolean;
  comboCount: number;
  comboTimer: number;
  flashTimer: number; // hit flash white
  guardBreakFlash: number;
  dashCooldown: number;
  hitByMoveSerial: number;
  nextComboMove: MoveId | null;
  coyoteTimer: number;
  jumpBufferTimer: number;
  attackBuffer: { move: 'punch' | 'kick' | 'special'; timer: number } | null;
  blockHeld: boolean;
  colorBody: string;
  colorAccent: string;
  colorAccentLight: string;
  cloth: ClothNode[];
  walkPhase: number;
  koRot: number;
  koRotVel: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'ink' | 'spark' | 'ring' | 'dust' | 'petal';
  angle?: number;
  spin?: number;
}

export interface SmearArc {
  x: number;
  y: number;
  facing: 1 | -1;
  radius: number;
  startAngle: number;
  endAngle: number;
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subText?: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface MatchStats {
  round: number;
  playerRoundWins: number;
  enemyRoundWins: number;
  lastRoundWinner: 'player' | 'enemy' | null;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  damageDealt: number;
  damageTaken: number;
  maxCombo: number;
  blocksLanded: number;
  matchTime: number;
  matchDamageDealt: number;
  matchMaxCombo: number;
  matchTotalTime: number;
  winner: 'player' | 'enemy' | 'draw' | null;
  enemyTier: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: Difficulty;
  playerHp: number;
  playerMaxHp: number;
  playerDisplayHp: number;
  playerEnergy: number;
  playerCombo: number;
  playerRoundWins: number;
  enemyName: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemyDisplayHp: number;
  enemyEnergy: number;
  enemyCombo: number;
  enemyRoundWins: number;
  enemyTier: number;
  timer: number;
  round: number;
  maxRounds: number;
  roundsToWin: number;
  streak: number;
  bestStreak: number;
  wins: number;
  muted: boolean;
  bannerText: string;
  stats: MatchStats;
  playerState: FighterState;
  enemyState: FighterState;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  block: boolean;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Pose {
  hipOffsetY: number;
  torsoLean: number; // radians, positive leans forward (in facing dir)
  headTilt: number;
  shoulderBackAngle: number;
  elbowBackBend: number;
  shoulderFrontAngle: number;
  elbowFrontBend: number;
  thighBackAngle: number;
  kneeBackBend: number;
  thighFrontAngle: number;
  kneeFrontBend: number;
}

export const WORLD = {
  WIDTH: 1200,
  LEFT_BOUND: 88,
  RIGHT_BOUND: 1112,
  FLOOR_Y_RATIO: 0.855, // aligned on flat stone courtyard in dojo backdrop
  GRAVITY: 2150,
  JUMP_VEL: -760,
  WALK_SPEED: 335,
  BACK_WALK_SPEED: 265,
  DASH_SPEED: 740,
  PUSH_RADIUS: 34,
  FIGHTER_HEIGHT: 150,
  ROUND_SECONDS: 99,
};

export const MATCH_RULES = {
  MAX_ROUNDS: 6,
  ROUNDS_TO_WIN: 4,
};

export function computeViewScale(width: number, height: number): number {
  const scaleX = width / WORLD.WIDTH;
  const scaleY = height / 675;
  return Math.min(scaleY, Math.max(scaleX * 1.2, scaleY * 0.54));
}

