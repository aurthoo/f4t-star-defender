export const WIDTH = 460;
export const HEIGHT = 640;
export const SHIP_WIDTH = 34;
export const SHIP_HEIGHT = 30;
export const SHIP_Y = HEIGHT - 74;

export const ENEMY_COLORS = [
  "#e5484d",
  "#ff9f1c",
  "#ffd76e",
  "#7cb342",
  "#4db6ac",
] as const;

export type GamePhase = "ready" | "playing" | "over";

export interface Ship {
  x: number;
  targetX: number;
  y: number;
}

export interface Enemy {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  t: number;
  fireT: number;
  alive: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  vy: number;
}

export interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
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

export interface Star {
  x: number;
  y: number;
  s: number;
  r: number;
}

export interface GameState {
  phase: GamePhase;
  score: number;
  lives: number;
  wave: number;
  ship: Ship;
  bullets: Bullet[];
  enemyBullets: EnemyBullet[];
  enemies: Enemy[];
  particles: Particle[];
  stars: Star[];
  fireCd: number;
  waveT: number;
  shake: number;
  flash: number;
  isRecord: boolean;
}

export interface GameInput {
  left: boolean;
  right: boolean;
  pointerX: number | null;
}

export type GameEvent =
  | { type: "shoot" }
  | { type: "kill"; x: number; y: number; color: string }
  | { type: "hit"; x: number; y: number }
  | { type: "wave" }
  | { type: "over" };

export interface UpdateResult {
  state: GameState;
  events: GameEvent[];
}

export function enemySpeed(wave: number): number {
  return 1 + wave * 0.15;
}

export function enemyFireGap(wave: number): number {
  return Math.max(400, 1200 - wave * 80);
}

export function medalFor(score: number): string {
  if (score >= 2000) return "👑";
  if (score >= 1000) return "🥇";
  if (score >= 500) return "🥈";
  if (score >= 200) return "🥉";
  return "🛸";
}

function createStars(): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < 60; i++) {
    stars.push({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT,
      s: 0.4 + Math.random() * 1.6,
      r: 0.6 + Math.random() * 1.4,
    });
  }
  return stars;
}

function spawnWave(state: GameState, wave: number): GameState {
  const rows = Math.min(2 + Math.floor(wave / 3), 5);
  const cols = Math.min(4 + Math.floor(wave / 4), 7);
  const gapX = 58;
  const gapY = 46;
  const startX = (WIDTH - (cols - 1) * gapX) / 2;
  const startY = 80;
  const enemies: Enemy[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      enemies.push({
        x: startX + col * gapX,
        y: startY + row * gapY,
        w: 28,
        h: 22,
        row,
        t: Math.random() * Math.PI * 2,
        fireT: 600 + Math.random() * enemyFireGap(wave),
        alive: true,
      });
    }
  }

  state.enemies = enemies;
  state.wave = wave;
  state.waveT = 90;
  return state;
}

export function createGameState(phase: GamePhase = "ready"): GameState {
  const state: GameState = {
    phase,
    score: 0,
    lives: 3,
    wave: 0,
    ship: { x: WIDTH / 2, targetX: WIDTH / 2, y: SHIP_Y },
    bullets: [],
    enemyBullets: [],
    enemies: [],
    particles: [],
    stars: createStars(),
    fireCd: 0,
    waveT: 0,
    shake: 0,
    flash: 0,
    isRecord: false,
  };
  return spawnWave(state, 1);
}

export function startGame(state: GameState): GameState {
  if (state.phase === "playing") return state;
  if (state.phase === "over") return createGameState("playing");
  return { ...state, phase: "playing" };
}

function burst(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 6,
      vy: (Math.random() - 0.5) * 6,
      life: 1,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

export function updateGame(
  state: GameState,
  dt: number,
  input: GameInput,
  best: number,
): UpdateResult {
  const next: GameState = {
    ...state,
    ship: { ...state.ship },
    bullets: state.bullets.map((b) => ({ ...b })),
    enemyBullets: state.enemyBullets.map((b) => ({ ...b })),
    enemies: state.enemies.map((e) => ({ ...e })),
    particles: state.particles.map((p) => ({ ...p })),
    stars: state.stars.map((s) => ({ ...s })),
  };
  const events: GameEvent[] = [];

  const starSpeed = next.phase === "playing" ? 1.6 : 0.6;
  for (const star of next.stars) {
    let y = star.y + star.s * dt * starSpeed;
    let x = star.x;
    if (y > HEIGHT) {
      y = -4;
      x = Math.random() * WIDTH;
    }
    star.y = y;
    star.x = x;
  }

  for (let i = next.particles.length - 1; i >= 0; i--) {
    const particle = next.particles[i];
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 0.12 * dt;
    particle.life -= 0.04 * dt;
    if (particle.life <= 0) next.particles.splice(i, 1);
  }

  if (next.shake > 0) next.shake = Math.max(0, next.shake - dt);
  if (next.flash > 0) next.flash = Math.max(0, next.flash - 0.06 * dt);
  if (next.waveT > 0) next.waveT = Math.max(0, next.waveT - dt);

  if (next.phase !== "playing") return { state: next, events };

  const loseLife = (): boolean => {
    next.lives -= 1;
    next.shake = 16;
    next.flash = 1;
    burst(next, next.ship.x, next.ship.y, "#ff6b6b", 20);
    events.push({ type: "hit", x: next.ship.x, y: next.ship.y });

    if (next.lives <= 0) {
      next.phase = "over";
      next.isRecord = next.score > best;
      events.push({ type: "over" });
      return false;
    }

    next.enemyBullets = [];
    next.ship.targetX = WIDTH / 2;
    return true;
  };

  if (input.left) next.ship.targetX -= 8 * dt;
  if (input.right) next.ship.targetX += 8 * dt;
  if (input.pointerX !== null && !input.left && !input.right) {
    next.ship.targetX = input.pointerX;
  }
  next.ship.targetX = Math.max(
    SHIP_WIDTH / 2 + 6,
    Math.min(WIDTH - SHIP_WIDTH / 2 - 6, next.ship.targetX),
  );
  next.ship.x +=
    (next.ship.targetX - next.ship.x) * Math.min(1, 0.28 * dt);

  next.fireCd -= 16.666 * dt;
  if (next.fireCd <= 0) {
    next.bullets.push({
      x: next.ship.x,
      y: next.ship.y - SHIP_HEIGHT / 2,
      vy: -11,
    });
    if (next.wave >= 4) {
      next.bullets.push({
        x: next.ship.x - 9,
        y: next.ship.y - SHIP_HEIGHT / 2 + 6,
        vy: -11,
      });
      next.bullets.push({
        x: next.ship.x + 9,
        y: next.ship.y - SHIP_HEIGHT / 2 + 6,
        vy: -11,
      });
    }
    next.fireCd = 250;
    events.push({ type: "shoot" });
  }

  for (let i = next.bullets.length - 1; i >= 0; i--) {
    next.bullets[i].y += next.bullets[i].vy * dt;
    if (next.bullets[i].y < -10) next.bullets.splice(i, 1);
  }

  for (let i = next.enemyBullets.length - 1; i >= 0; i--) {
    const bullet = next.enemyBullets[i];
    bullet.y += bullet.vy * dt;
    bullet.x += bullet.vx * dt;
    if (bullet.y > HEIGHT + 10) next.enemyBullets.splice(i, 1);
  }

  for (const enemy of next.enemies) {
    if (!enemy.alive) continue;

    enemy.t += 0.03 * dt;
    enemy.y += enemySpeed(next.wave) * dt * 0.35;
    enemy.x += Math.sin(enemy.t) * 0.8 * dt;

    if (enemy.y > HEIGHT - 96) {
      if (!loseLife()) return { state: next, events };
      for (const other of next.enemies) other.y -= 60;
      return { state: next, events };
    }

    enemy.fireT -= 16.666 * dt;
    if (enemy.fireT <= 0) {
      enemy.fireT = enemyFireGap(next.wave) * (0.6 + Math.random() * 0.8);
      next.enemyBullets.push({
        x: enemy.x,
        y: enemy.y + enemy.h / 2,
        vx: 0,
        vy: 4.2 + next.wave * 0.12,
      });
    }

    for (let i = next.bullets.length - 1; i >= 0; i--) {
      const bullet = next.bullets[i];
      if (
        Math.abs(bullet.x - enemy.x) < enemy.w / 2 + 3 &&
        Math.abs(bullet.y - enemy.y) < enemy.h / 2 + 4
      ) {
        enemy.alive = false;
        next.bullets.splice(i, 1);
        next.score += (5 - enemy.row) * 10;
        const color = ENEMY_COLORS[enemy.row % ENEMY_COLORS.length];
        burst(next, enemy.x, enemy.y, color, 12);
        events.push({ type: "kill", x: enemy.x, y: enemy.y, color });
        break;
      }
    }

    if (
      enemy.alive &&
      Math.abs(enemy.x - next.ship.x) < enemy.w / 2 + SHIP_WIDTH / 3 &&
      Math.abs(enemy.y - next.ship.y) < enemy.h / 2 + SHIP_HEIGHT / 3
    ) {
      enemy.alive = false;
      burst(next, enemy.x, enemy.y, "#ffffff", 16);
      if (!loseLife()) return { state: next, events };
      return { state: next, events };
    }
  }

  for (let i = next.enemyBullets.length - 1; i >= 0; i--) {
    const bullet = next.enemyBullets[i];
    if (
      Math.abs(bullet.x - next.ship.x) < SHIP_WIDTH / 3 + 3 &&
      Math.abs(bullet.y - next.ship.y) < SHIP_HEIGHT / 3 + 4
    ) {
      next.enemyBullets.splice(i, 1);
      if (!loseLife()) return { state: next, events };
      break;
    }
  }

  if (!next.enemies.some((enemy) => enemy.alive) && next.enemies.length > 0) {
    next.score += 50;
    spawnWave(next, next.wave + 1);
    events.push({ type: "wave" });
  }

  return { state: next, events };
}