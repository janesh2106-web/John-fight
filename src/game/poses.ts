import { ClothNode, Fighter, Pose, Vec2 } from './types';

export interface Skeleton {
  hip: Vec2;
  shoulder: Vec2;
  head: Vec2;
  neck: Vec2;
  elbowBack: Vec2;
  handBack: Vec2;
  elbowFront: Vec2;
  handFront: Vec2;
  kneeBack: Vec2;
  footBack: Vec2;
  kneeFront: Vec2;
  footFront: Vec2;
}

const SEG = {
  TORSO: 46,
  NECK: 10,
  HEAD_R: 13.5,
  UPPER_ARM: 26,
  FOREARM: 25,
  THIGH: 31,
  SHIN: 31,
};

function makePose(p: Partial<Pose>): Pose {
  return {
    hipOffsetY: 0,
    torsoLean: 0.14,
    headTilt: 0,
    shoulderBackAngle: -0.95,
    elbowBackBend: -1.45,
    shoulderFrontAngle: 0.62,
    elbowFrontBend: -1.65,
    thighBackAngle: -0.34,
    kneeBackBend: 0.24,
    thighFrontAngle: 0.38,
    kneeFrontBend: 0.32,
    ...p,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const c = Math.max(0, Math.min(1, t));
  return {
    hipOffsetY: lerp(a.hipOffsetY, b.hipOffsetY, c),
    torsoLean: lerp(a.torsoLean, b.torsoLean, c),
    headTilt: lerp(a.headTilt, b.headTilt, c),
    shoulderBackAngle: lerp(a.shoulderBackAngle, b.shoulderBackAngle, c),
    elbowBackBend: lerp(a.elbowBackBend, b.elbowBackBend, c),
    shoulderFrontAngle: lerp(a.shoulderFrontAngle, b.shoulderFrontAngle, c),
    elbowFrontBend: lerp(a.elbowFrontBend, b.elbowFrontBend, c),
    thighBackAngle: lerp(a.thighBackAngle, b.thighBackAngle, c),
    kneeBackBend: lerp(a.kneeBackBend, b.kneeBackBend, c),
    thighFrontAngle: lerp(a.thighFrontAngle, b.thighFrontAngle, c),
    kneeFrontBend: lerp(a.kneeFrontBend, b.kneeFrontBend, c),
  };
}

const IDLE_A = makePose({
  hipOffsetY: 2,
  torsoLean: 0.16,
  shoulderBackAngle: -0.5,
  elbowBackBend: -1.85,
  shoulderFrontAngle: 0.68,
  elbowFrontBend: -1.9,
  thighBackAngle: -0.4,
  kneeBackBend: 0.26,
  thighFrontAngle: 0.44,
  kneeFrontBend: 0.36,
});

const IDLE_B = makePose({
  hipOffsetY: -2,
  torsoLean: 0.2,
  shoulderBackAngle: -0.35,
  elbowBackBend: -1.95,
  shoulderFrontAngle: 0.78,
  elbowFrontBend: -1.78,
  thighBackAngle: -0.34,
  kneeBackBend: 0.18,
  thighFrontAngle: 0.36,
  kneeFrontBend: 0.26,
});

const BLOCK_POSE = makePose({
  hipOffsetY: 5,
  torsoLean: -0.06,
  headTilt: -0.1,
  shoulderBackAngle: 0.45,
  elbowBackBend: -2.15,
  shoulderFrontAngle: 0.85,
  elbowFrontBend: -2.05,
  thighBackAngle: -0.42,
  kneeBackBend: 0.35,
  thighFrontAngle: 0.34,
  kneeFrontBend: 0.32,
});

const JUMP_POSE = makePose({
  hipOffsetY: -8,
  torsoLean: 0.24,
  shoulderBackAngle: -0.7,
  elbowBackBend: -1.5,
  shoulderFrontAngle: 0.9,
  elbowFrontBend: -1.3,
  thighBackAngle: -0.55,
  kneeBackBend: 1.15,
  thighFrontAngle: 0.82,
  kneeFrontBend: 0.95,
});

const FALL_POSE = makePose({
  hipOffsetY: -4,
  torsoLean: 0.08,
  shoulderBackAngle: -1.2,
  elbowBackBend: -0.9,
  shoulderFrontAngle: 1.15,
  elbowFrontBend: -0.85,
  thighBackAngle: -0.32,
  kneeBackBend: 0.65,
  thighFrontAngle: 0.45,
  kneeFrontBend: 0.55,
});

const DASH_POSE = makePose({
  hipOffsetY: 8,
  torsoLean: 0.68,
  headTilt: -0.2,
  shoulderBackAngle: -1.35,
  elbowBackBend: -0.5,
  shoulderFrontAngle: -0.8,
  elbowFrontBend: -0.85,
  thighBackAngle: -0.82,
  kneeBackBend: 0.4,
  thighFrontAngle: 0.66,
  kneeFrontBend: 0.72,
});

const HITSTUN_POSE = makePose({
  hipOffsetY: 4,
  torsoLean: -0.48,
  headTilt: -0.45,
  shoulderBackAngle: -1.1,
  elbowBackBend: -0.7,
  shoulderFrontAngle: 0.15,
  elbowFrontBend: -0.5,
  thighBackAngle: -0.42,
  kneeBackBend: 0.35,
  thighFrontAngle: 0.28,
  kneeFrontBend: 0.18,
});

const MOVE_POSES: Record<string, { windup: Pose; strike: Pose; recover: Pose }> = {
  jab: {
    windup: makePose({
      hipOffsetY: 2,
      torsoLean: 0.08,
      shoulderBackAngle: -0.55,
      elbowBackBend: -1.9,
      shoulderFrontAngle: 0.15,
      elbowFrontBend: -2.15,
    }),
    strike: makePose({
      hipOffsetY: 3,
      torsoLean: 0.38,
      shoulderBackAngle: -0.65,
      elbowBackBend: -1.9,
      shoulderFrontAngle: 1.54,
      elbowFrontBend: -0.05,
      thighBackAngle: -0.55,
      kneeBackBend: 0.18,
      thighFrontAngle: 0.52,
      kneeFrontBend: 0.42,
    }),
    recover: IDLE_A,
  },
  cross: {
    windup: makePose({
      hipOffsetY: 4,
      torsoLean: -0.1,
      shoulderBackAngle: -0.95,
      elbowBackBend: -1.75,
      shoulderFrontAngle: 0.5,
      elbowFrontBend: -1.8,
    }),
    strike: makePose({
      hipOffsetY: 5,
      torsoLean: 0.5,
      shoulderBackAngle: 1.5,
      elbowBackBend: -0.02,
      shoulderFrontAngle: -0.75,
      elbowFrontBend: -1.6,
      thighBackAngle: -0.68,
      kneeBackBend: 0.15,
      thighFrontAngle: 0.58,
      kneeFrontBend: 0.48,
    }),
    recover: IDLE_A,
  },
  uppercut: {
    windup: makePose({
      hipOffsetY: 16,
      torsoLean: 0.32,
      shoulderBackAngle: 0.15,
      elbowBackBend: -1.8,
      shoulderFrontAngle: 0.6,
      elbowFrontBend: -1.7,
      thighBackAngle: -0.58,
      kneeBackBend: 0.9,
      thighFrontAngle: 0.68,
      kneeFrontBend: 0.95,
    }),
    strike: makePose({
      hipOffsetY: -6,
      torsoLean: -0.18,
      shoulderBackAngle: -0.6,
      elbowBackBend: -1.5,
      shoulderFrontAngle: 2.65,
      elbowFrontBend: -0.55,
      thighBackAngle: -0.35,
      kneeBackBend: 0.12,
      thighFrontAngle: 0.45,
      kneeFrontBend: 0.2,
    }),
    recover: IDLE_B,
  },
  frontKick: {
    windup: makePose({
      hipOffsetY: 2,
      torsoLean: -0.1,
      thighBackAngle: -0.22,
      kneeBackBend: 0.12,
      thighFrontAngle: 1.35,
      kneeFrontBend: 1.65,
    }),
    strike: makePose({
      hipOffsetY: 0,
      torsoLean: -0.32,
      shoulderBackAngle: -0.9,
      elbowBackBend: -1.2,
      shoulderFrontAngle: 0.4,
      elbowFrontBend: -1.5,
      thighBackAngle: -0.2,
      kneeBackBend: 0.1,
      thighFrontAngle: 1.56,
      kneeFrontBend: 0.04,
    }),
    recover: IDLE_A,
  },
  roundhouse: {
    windup: makePose({
      hipOffsetY: 4,
      torsoLean: -0.25,
      shoulderBackAngle: -1.1,
      elbowBackBend: -1.2,
      shoulderFrontAngle: 0.5,
      elbowFrontBend: -1.4,
      thighBackAngle: -0.15,
      kneeBackBend: 0.2,
      thighFrontAngle: 1.25,
      kneeFrontBend: 1.85,
    }),
    strike: makePose({
      hipOffsetY: -3,
      torsoLean: -0.58,
      headTilt: 0.35,
      shoulderBackAngle: -1.45,
      elbowBackBend: -0.65,
      shoulderFrontAngle: -0.2,
      elbowFrontBend: -1.1,
      thighBackAngle: -0.16,
      kneeBackBend: 0.14,
      thighFrontAngle: 1.98,
      kneeFrontBend: 0.05,
    }),
    recover: IDLE_B,
  },
  airKick: {
    windup: makePose({
      hipOffsetY: -8,
      torsoLean: -0.05,
      thighBackAngle: -0.5,
      kneeBackBend: 1.1,
      thighFrontAngle: 1.2,
      kneeFrontBend: 1.4,
    }),
    strike: makePose({
      hipOffsetY: -6,
      torsoLean: -0.38,
      shoulderBackAngle: -1.15,
      elbowBackBend: -0.85,
      shoulderFrontAngle: 0.6,
      elbowFrontBend: -1.3,
      thighBackAngle: -0.62,
      kneeBackBend: 1.08,
      thighFrontAngle: 1.42,
      kneeFrontBend: 0.05,
    }),
    recover: FALL_POSE,
  },
  special: {
    windup: makePose({
      hipOffsetY: 14,
      torsoLean: -0.35,
      shoulderBackAngle: -1.65,
      elbowBackBend: -0.85,
      shoulderFrontAngle: 0.55,
      elbowFrontBend: -1.9,
      thighBackAngle: -0.78,
      kneeBackBend: 0.72,
      thighFrontAngle: 0.78,
      kneeFrontBend: 0.85,
    }),
    strike: makePose({
      hipOffsetY: -4,
      torsoLean: 0.72,
      headTilt: -0.2,
      shoulderBackAngle: -1.2,
      elbowBackBend: -0.4,
      shoulderFrontAngle: 1.48,
      elbowFrontBend: -0.05,
      thighBackAngle: -0.8,
      kneeBackBend: 0.35,
      thighFrontAngle: 1.52,
      kneeFrontBend: 0.08,
    }),
    recover: IDLE_B,
  },
};

export function samplePose(f: Fighter, timeSec: number): Pose {
  if (f.state === 'block') return BLOCK_POSE;
  if (f.state === 'hitstun') return HITSTUN_POSE;
  if (f.state === 'dash') return DASH_POSE;

  if (f.state === 'jump') return JUMP_POSE;
  if (f.state === 'fall') return FALL_POSE;

  if (f.state === 'walk') {
    const s = Math.sin(f.walkPhase);
    const c = Math.cos(f.walkPhase);
    return makePose({
      hipOffsetY: Math.abs(c) * 4,
      torsoLean: 0.22 + s * 0.04,
      shoulderBackAngle: -0.35 - s * 0.55,
      elbowBackBend: -1.45,
      shoulderFrontAngle: 0.45 + s * 0.55,
      elbowFrontBend: -1.55,
      thighBackAngle: -s * 0.58,
      kneeBackBend: Math.max(0.1, c * 0.55 + 0.28),
      thighFrontAngle: s * 0.58,
      kneeFrontBend: Math.max(0.1, -c * 0.55 + 0.28),
    });
  }

  if (f.state === 'attack' && f.currentMove) {
    const m = f.currentMove;
    const def = MOVE_POSES[m.id] || MOVE_POSES.jab;
    const t = f.stateTime;
    if (t < m.startup) {
      return lerpPose(IDLE_A, def.windup, t / Math.max(0.01, m.startup));
    }
    if (t < m.startup + m.active) {
      return lerpPose(def.windup, def.strike, Math.min(1, (t - m.startup) / 0.04));
    }
    return lerpPose(def.strike, def.recover, (t - m.startup - m.active) / Math.max(0.01, m.recovery));
  }

  if (f.state === 'getup') {
    const t = Math.min(1, f.stateTime / 0.42);
    return lerpPose(
      makePose({ hipOffsetY: 36, torsoLean: -0.9, thighBackAngle: 0.2, thighFrontAngle: 0.9, kneeFrontBend: 1.4 }),
      IDLE_A,
      t
    );
  }

  // Idle martial arts bob
  const breathe = (Math.sin(timeSec * 4.4 + (f.id === 'player' ? 0 : 1.7)) + 1) * 0.5;
  return lerpPose(IDLE_A, IDLE_B, breathe);
}

export function computeSkeleton(f: Fighter, floorY: number, timeSec: number): Skeleton {
  const pose = samplePose(f, timeSec);
  const dir = f.facing;

  // For KO/knockdown, rotate whole figure around hip near ground
  const isDown = f.state === 'ko' || f.state === 'knockdown';
  const baseX = f.x;
  const hipBaseY = floorY + f.y - (isDown ? 18 : 60 - pose.hipOffsetY);

  const torsoAngle = isDown ? f.koRot : pose.torsoLean * dir;
  const hip: Vec2 = { x: baseX, y: hipBaseY };

  const shoulder: Vec2 = {
    x: hip.x + Math.sin(torsoAngle) * SEG.TORSO,
    y: hip.y - Math.cos(torsoAngle) * SEG.TORSO,
  };

  const neck: Vec2 = {
    x: shoulder.x + Math.sin(torsoAngle + pose.headTilt * dir) * SEG.NECK,
    y: shoulder.y - Math.cos(torsoAngle + pose.headTilt * dir) * SEG.NECK,
  };

  const head: Vec2 = {
    x: neck.x + Math.sin(torsoAngle + pose.headTilt * dir) * (SEG.HEAD_R * 0.85),
    y: neck.y - Math.cos(torsoAngle + pose.headTilt * dir) * (SEG.HEAD_R * 0.85),
  };

  const limb = (origin: Vec2, angle1: number, len1: number, bend: number, len2: number, flipY = 1) => {
    const a1 = angle1 * dir;
    const mid: Vec2 = {
      x: origin.x + Math.sin(a1) * len1,
      y: origin.y + Math.cos(a1) * len1 * flipY,
    };
    const a2 = (angle1 + bend) * dir;
    const end: Vec2 = {
      x: mid.x + Math.sin(a2) * len2,
      y: mid.y + Math.cos(a2) * len2 * flipY,
    };
    return { mid, end };
  };

  if (isDown) {
    // Limp sprawled martial arts defeat pose
    const r = f.koRot;
    const spread = f.facing;
    const armBack = {
      mid: { x: shoulder.x - Math.cos(r) * 20 * spread, y: shoulder.y - Math.abs(Math.sin(r)) * 10 },
      end: { x: shoulder.x - Math.cos(r) * 44 * spread, y: floorY - 5 },
    };
    const armFront = {
      mid: { x: shoulder.x + Math.sin(r) * 14, y: shoulder.y - 6 },
      end: { x: shoulder.x + Math.sin(r) * 38, y: floorY - 4 },
    };
    const legBack = {
      mid: { x: hip.x - Math.sin(r) * 28, y: hip.y + Math.cos(r) * 12 },
      end: { x: hip.x - Math.sin(r) * 58, y: floorY - 4 },
    };
    const legFront = {
      mid: { x: hip.x - Math.sin(r) * 24 + 8 * spread, y: hip.y - 8 },
      end: { x: hip.x - Math.sin(r) * 52 + 12 * spread, y: floorY - 4 },
    };
    return {
      hip,
      shoulder,
      neck,
      head,
      elbowBack: armBack.mid,
      handBack: armBack.end,
      elbowFront: armFront.mid,
      handFront: armFront.end,
      kneeBack: legBack.mid,
      footBack: legBack.end,
      kneeFront: legFront.mid,
      footFront: legFront.end,
    };
  }

  const armBack = limb(shoulder, pose.shoulderBackAngle, SEG.UPPER_ARM, pose.elbowBackBend, SEG.FOREARM, 1);
  const armFront = limb(shoulder, pose.shoulderFrontAngle, SEG.UPPER_ARM, pose.elbowFrontBend, SEG.FOREARM, 1);
  const legBack = limb(hip, pose.thighBackAngle, SEG.THIGH, -pose.kneeBackBend, SEG.SHIN, 1);
  const legFront = limb(hip, pose.thighFrontAngle, SEG.THIGH, -pose.kneeFrontBend, SEG.SHIN, 1);

  return {
    hip,
    shoulder,
    neck,
    head,
    elbowBack: armBack.mid,
    handBack: armBack.end,
    elbowFront: armFront.mid,
    handFront: armFront.end,
    kneeBack: legBack.mid,
    footBack: legBack.end,
    kneeFront: legFront.mid,
    footFront: legFront.end,
  };
}

export function createCloth(anchorX: number, anchorY: number, count = 8): ClothNode[] {
  const nodes: ClothNode[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: anchorX - i * 8, y: anchorY + i * 1.5, oldX: anchorX - i * 8, oldY: anchorY + i * 1.5 });
  }
  return nodes;
}

export function updateCloth(nodes: ClothNode[], anchorX: number, anchorY: number, facing: 1 | -1, dt: number, timeSec: number) {
  if (!nodes.length) return;
  const segLen = 9;
  const wind = -facing * 42 + Math.sin(timeSec * 6.5) * 38;
  const gravity = 280;

  nodes[0].x = anchorX;
  nodes[0].y = anchorY;

  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const vx = (n.x - n.oldX) * 0.88;
    const vy = (n.y - n.oldY) * 0.88;
    n.oldX = n.x;
    n.oldY = n.y;
    n.x += vx + wind * dt * dt * 12;
    n.y += vy + gravity * dt * dt * 4.5 + Math.sin(timeSec * 10 + i * 0.9) * 0.35;
  }

  // Distance constraints
  for (let iter = 0; iter < 4; iter++) {
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - segLen) / d;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.35;
        a.y += dy * diff * 0.35;
        b.x -= dx * diff * 0.65;
        b.y -= dy * diff * 0.65;
      }
    }
  }
}
