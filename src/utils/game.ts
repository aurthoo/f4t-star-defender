export const W = 420;
export const H = 640;
export const PW = 72;
export const PH = 14;

export const GameState = {
  READY: 0,
  PLAYING: 1,
  DYING: 2,
  OVER: 3,
} as const;
export type GameState = (typeof GameState)[keyof typeof GameState];

export const GRAVITY = 0.38;
export const JUMP_V = -11.6;
export const SPRING_V = -20.0;
export const MOVE_ACC = 0.55;
export const MAX_VX = 6.2;

export const BEST_KEY = "antjump_best_v1";

export type PlatformType = "normal" | "moving" | "fragile" | "spring";

export interface Platform {
  x: number;
  y: number;
  type: PlatformType;
  vx: number;
  dead: boolean;
  springT: number;
}

export interface Ant {
  x: number;
  y: number;
  vx: number;
  vy: number;
  squash: number;
  facing: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export interface Camera {
  y: number;
  target: number;
}

export interface GameWorld {
  ant: Ant;
  platforms: Platform[];
  particles: Particle[];
  camera: Camera;
  maxHeight: number;
  recordShown: boolean;
  frames: number;
}

export function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export function gapRange(maxHeight: number): [number, number] {
  const m = maxHeight / 100;
  return [58 + Math.min(34, m * 6), 88 + Math.min(46, m * 8)];
}

export function makePlatform(y: number): Platform {
  const roll = Math.random();
  let type: PlatformType = "normal";
  if (roll > 0.92) type = "spring";
  else if (roll > 0.8) type = "fragile";
  else if (roll > 0.6) type = "moving";
  return {
    x: rand(10, W - PW - 10),
    y,
    type,
    vx: type === "moving" ? (Math.random() < 0.5 ? -1.3 : 1.3) : 0,
    dead: false,
    springT: 0,
  };
}

export function fillPlatforms(platforms: Platform[], upToY: number, maxHeight = 0): void {
  let y = platforms.length ? platforms[platforms.length - 1].y : 0;
  while (y > upToY) {
    const g = gapRange(maxHeight);
    y -= rand(g[0], g[1]);
    platforms.push(makePlatform(y));
  }
}

export function createWorld(): GameWorld {
  const platforms: Platform[] = [
    { x: W / 2 - PW / 2, y: 20, type: "normal", vx: 0, dead: false, springT: 0 },
  ];
  fillPlatforms(platforms, -H - 200);
  return {
    ant: { x: W / 2, y: 0, vx: 0, vy: JUMP_V, squash: 1, facing: 1 },
    platforms,
    particles: [],
    camera: { y: 0, target: 0 },
    maxHeight: 0,
    recordShown: false,
    frames: 0,
  };
}

export function meters(px: number): number {
  return Math.floor(px / 10);
}

export function medalFor(m: number): string {
  if (m >= 400) return "👑";
  if (m >= 200) return "🥇";
  if (m >= 100) return "🥈";
  if (m >= 40) return "🥉";
  return "🐛";
}
