export const WIDTH = 460;
export const HEIGHT = 640;
export const SHIP_WIDTH = 34;
export const SHIP_HEIGHT = 30;
export const SHIP_Y = HEIGHT - 74;
export const START_LIVES = 3;
export const WAVE_CLEAR_BONUS = 25;

export const ENEMY_COLORS = [
  "#e5484d",
  "#ff9f1c",
  "#ffd76e",
  "#7cb342",
  "#4db6ac",
] as const;

export type Seat = "1" | "2";
export type Phase = "lobby" | "playing" | "paused" | "over";

export interface Ship {
  x: number;
  targetX: number;
  y: number;
}

export interface PlayerState {
  id: string;
  seat: Seat;
  lives: number;
  score: number;
  ready: boolean;
  eliminated: boolean;
  ship: Ship;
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
  owner: Seat;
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

export interface GameInput {
  left: boolean;
  right: boolean;
  pointerX: number | null;
}

export interface WorldState {
  schemaVersion: 1;
  epoch: number;
  ownerId: string;
  phase: Phase;
  players: Record<Seat, PlayerState | null>;
  enemies: Enemy[];
  bullets: Bullet[];
  enemyBullets: EnemyBullet[];
  particles: Particle[];
  stars: Star[];
  wave: number;
  waveT: number;
  shake: number;
  flash: number;
  fireCd: Record<Seat, number>;
  inputs: Record<Seat, GameInput>;
  winner: Seat | "draw" | null;
}

export type GameAction =
  | { type: "JOIN" }
  | { type: "READY" }
  | { type: "UNREADY" }
  | { type: "START" }
  | { type: "INPUT"; input: GameInput }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "REMATCH" }
  | { type: "BACK_TO_LOBBY" };

export type WorldEvent =
  | { type: "shoot"; seat: Seat }
  | { type: "kill"; x: number; y: number; color: string; seat: Seat }
  | { type: "hit"; x: number; y: number; seat: Seat }
  | { type: "wave" }
  | { type: "over"; winner: Seat | "draw" };

export interface StepResult {
  state: WorldState;
  events: WorldEvent[];
}

const SEATS: readonly Seat[] = ["1", "2"];

const idleInput = (): GameInput => ({ left: false, right: false, pointerX: null });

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

function makePlayer(id: string, seat: Seat, x: number): PlayerState {
  return {
    id,
    seat,
    lives: START_LIVES,
    score: 0,
    ready: false,
    eliminated: false,
    ship: { x, targetX: x, y: SHIP_Y },
  };
}

function resetShip(x: number): Ship {
  return { x, targetX: x, y: SHIP_Y };
}

function clonePlayer(player: PlayerState): PlayerState {
  return { ...player, ship: { ...player.ship } };
}

function cloneState(state: WorldState): WorldState {
  return {
    ...state,
    players: {
      "1": state.players["1"] ? clonePlayer(state.players["1"]) : null,
      "2": state.players["2"] ? clonePlayer(state.players["2"]) : null,
    },
    enemies: state.enemies.map((enemy) => ({ ...enemy })),
    bullets: state.bullets.map((bullet) => ({ ...bullet })),
    enemyBullets: state.enemyBullets.map((bullet) => ({ ...bullet })),
    particles: state.particles.map((particle) => ({ ...particle })),
    stars: state.stars.map((star) => ({ ...star })),
    fireCd: { "1": state.fireCd["1"], "2": state.fireCd["2"] },
    inputs: {
      "1": { ...state.inputs["1"] },
      "2": { ...state.inputs["2"] },
    },
  };
}

function findSeat(state: WorldState, playerId: string): Seat | null {
  if (state.players["1"]?.id === playerId) return "1";
  if (state.players["2"]?.id === playerId) return "2";
  return null;
}

function seatedPlayer(
  state: WorldState,
  playerId: string,
): { seat: Seat; player: PlayerState } | null {
  const seat = findSeat(state, playerId);
  if (!seat) return null;
  const player = state.players[seat];
  if (!player) return null;
  return { seat, player };
}

function spawnWave(state: WorldState, wave: number): void {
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

export function createLobby(ownerId: string, epoch = 0): WorldState {
  return {
    schemaVersion: 1,
    epoch,
    ownerId,
    phase: "lobby",
    players: {
      "1": makePlayer(ownerId, "1", WIDTH * 0.25),
      "2": null,
    },
    enemies: [],
    bullets: [],
    enemyBullets: [],
    particles: [],
    stars: createStars(),
    wave: 0,
    waveT: 0,
    shake: 0,
    flash: 0,
    fireCd: { "1": 0, "2": 0 },
    inputs: { "1": idleInput(), "2": idleInput() },
    winner: null,
  };
}

function setReady(
  state: WorldState,
  senderId: string,
  ready: boolean,
): WorldState {
  if (state.phase !== "lobby") return state;
  const found = seatedPlayer(state, senderId);
  if (!found || found.player.eliminated) return state;
  return {
    ...state,
    players: {
      ...state.players,
      [found.seat]: { ...found.player, ready },
    },
  };
}

function startRound(state: WorldState, senderId: string): WorldState {
  if (state.phase !== "lobby") return state;
  if (senderId !== state.ownerId) return state;
  const playerOne = state.players["1"];
  const playerTwo = state.players["2"];
  if (!playerOne || !playerTwo) return state;
  if (!playerOne.ready || !playerTwo.ready) return state;

  const next = cloneState(state);
  next.epoch += 1;
  next.phase = "playing";
  next.wave = 1;
  next.waveT = 90;
  next.shake = 0;
  next.flash = 0;
  next.winner = null;
  next.fireCd = { "1": 0, "2": 0 };
  next.inputs = { "1": idleInput(), "2": idleInput() };
  next.players = {
    "1": {
      ...playerOne,
      score: 0,
      lives: START_LIVES,
      ready: false,
      eliminated: false,
      ship: resetShip(WIDTH * 0.25),
    },
    "2": {
      ...playerTwo,
      score: 0,
      lives: START_LIVES,
      ready: false,
      eliminated: false,
      ship: resetShip(WIDTH * 0.75),
    },
  };
  next.enemies = [];
  next.bullets = [];
  next.enemyBullets = [];
  next.particles = [];
  spawnWave(next, 1);
  return next;
}

function toLobby(
  state: WorldState,
  senderId: string,
  keepSeatTwo: boolean,
): WorldState {
  if (state.phase !== "over" && state.phase !== "paused") return state;
  if (senderId !== state.ownerId) return state;

  const next = cloneState(state);
  next.epoch += 1;
  next.phase = "lobby";
  next.wave = 0;
  next.waveT = 0;
  next.shake = 0;
  next.flash = 0;
  next.winner = null;
  next.fireCd = { "1": 0, "2": 0 };
  next.inputs = { "1": idleInput(), "2": idleInput() };
  next.enemies = [];
  next.bullets = [];
  next.enemyBullets = [];
  next.particles = [];

  const playerOne = state.players["1"];
  next.players["1"] = playerOne
    ? {
        ...playerOne,
        score: 0,
        lives: START_LIVES,
        ready: false,
        eliminated: false,
        ship: resetShip(WIDTH * 0.25),
      }
    : makePlayer(state.ownerId, "1", WIDTH * 0.25);

  const playerTwo = state.players["2"];
  next.players["2"] =
    keepSeatTwo && playerTwo
      ? {
          ...playerTwo,
          score: 0,
          lives: START_LIVES,
          ready: false,
          eliminated: false,
          ship: resetShip(WIDTH * 0.75),
        }
      : null;

  return next;
}

export function applyAction(
  state: WorldState,
  action: GameAction,
  senderId: string,
): WorldState {
  switch (action.type) {
    case "JOIN": {
      if (state.phase !== "lobby") return state;
      if (state.players["2"]) return state;
      if (senderId === state.ownerId) return state;
      if (state.players["1"]?.id === senderId) return state;
      return {
        ...state,
        players: {
          ...state.players,
          "2": makePlayer(senderId, "2", WIDTH * 0.75),
        },
      };
    }
    case "READY":
      return setReady(state, senderId, true);
    case "UNREADY":
      return setReady(state, senderId, false);
    case "START":
      return startRound(state, senderId);
    case "INPUT": {
      if (state.phase !== "playing") return state;
      const found = seatedPlayer(state, senderId);
      if (!found || found.player.eliminated) return state;
      const pointerX =
        action.input.pointerX === null
          ? null
          : Math.max(0, Math.min(WIDTH, action.input.pointerX));
      const nextInput = {
        left: Boolean(action.input.left),
        right: Boolean(action.input.right),
        pointerX,
      };
      const current = state.inputs[found.seat];
      if (
        current.left === nextInput.left &&
        current.right === nextInput.right &&
        current.pointerX === nextInput.pointerX
      ) {
        return state;
      }
      return {
        ...state,
        inputs: {
          ...state.inputs,
          [found.seat]: nextInput,
        },
      };
    }
    case "REMATCH":
      return toLobby(state, senderId, true);
    case "BACK_TO_LOBBY":
      return toLobby(state, senderId, false);
    case "PAUSE":
      return setPhase(state, senderId, "paused");
    case "RESUME":
      return setPhase(state, senderId, "playing");
  }
}

function setPhase(
  state: WorldState,
  senderId: string,
  phase: Phase,
): WorldState {
  if (senderId !== state.ownerId) return state;
  if (phase === "paused" && state.phase !== "playing") return state;
  if (phase === "playing" && state.phase !== "paused") return state;
  return { ...state, phase };
}

function decideWinner(state: WorldState): Seat | "draw" | null {
  const playerOne = state.players["1"];
  const playerTwo = state.players["2"];
  const oneOut = !playerOne || playerOne.eliminated;
  const twoOut = !playerTwo || playerTwo.eliminated;
  if (!oneOut && !twoOut) return null;
  if (!oneOut && playerOne) return "1";
  if (!twoOut && playerTwo) return "2";
  if (!playerOne || !playerTwo) return null;
  if (playerOne.score > playerTwo.score) return "1";
  if (playerTwo.score > playerOne.score) return "2";
  return "draw";
}

function maybeEnd(state: WorldState, events: WorldEvent[]): boolean {
  const winner = decideWinner(state);
  if (!winner) return false;
  state.phase = "over";
  state.winner = winner;
  events.push({ type: "over", winner });
  return true;
}

function burst(
  state: WorldState,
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

function damageSeat(
  state: WorldState,
  seat: Seat,
  events: WorldEvent[],
): void {
  const player = state.players[seat];
  if (!player || player.eliminated) return;

  player.lives -= 1;
  state.shake = 16;
  state.flash = 1;
  burst(state, player.ship.x, player.ship.y, "#ff6b6b", 20);
  events.push({ type: "hit", x: player.ship.x, y: player.ship.y, seat });

  if (player.lives <= 0) {
    player.eliminated = true;
  }
  state.enemyBullets = [];
  player.ship.targetX = WIDTH / 2;
}

function fireForSeat(
  state: WorldState,
  seat: Seat,
  dt: number,
  events: WorldEvent[],
): void {
  const player = state.players[seat];
  if (!player || player.eliminated) return;

  state.fireCd[seat] -= 16.666 * dt;
  if (state.fireCd[seat] > 0) return;

  state.bullets.push({
    x: player.ship.x,
    y: player.ship.y - SHIP_HEIGHT / 2,
    vy: -11,
    owner: seat,
  });
  if (state.wave >= 4) {
    state.bullets.push({
      x: player.ship.x - 9,
      y: player.ship.y - SHIP_HEIGHT / 2 + 6,
      vy: -11,
      owner: seat,
    });
    state.bullets.push({
      x: player.ship.x + 9,
      y: player.ship.y - SHIP_HEIGHT / 2 + 6,
      vy: -11,
      owner: seat,
    });
  }
  state.fireCd[seat] = 250;
  events.push({ type: "shoot", seat });
}

export function stepWorld(state: WorldState, dt: number): StepResult {
  const next = cloneState(state);
  const events: WorldEvent[] = [];
  const inputs = next.inputs;
  next.inputs = { "1": idleInput(), "2": idleInput() };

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

  for (const seat of SEATS) {
    const player = next.players[seat];
    if (!player || player.eliminated) continue;
    const input = inputs[seat] ?? idleInput();
    if (input.left) player.ship.targetX -= 8 * dt;
    if (input.right) player.ship.targetX += 8 * dt;
    if (input.pointerX !== null && !input.left && !input.right) {
      player.ship.targetX = input.pointerX;
    }
    player.ship.targetX = Math.max(
      SHIP_WIDTH / 2 + 6,
      Math.min(WIDTH - SHIP_WIDTH / 2 - 6, player.ship.targetX),
    );
    player.ship.x +=
      (player.ship.targetX - player.ship.x) * Math.min(1, 0.28 * dt);
    fireForSeat(next, seat, dt, events);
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
      const touching = SEATS.filter((seat) => {
        const player = next.players[seat];
        return (
          player &&
          !player.eliminated &&
          Math.abs(enemy.x - player.ship.x) < enemy.w / 2 + SHIP_WIDTH / 2
        );
      });
      for (const seat of touching) damageSeat(next, seat, events);
      enemy.alive = false;
      for (const other of next.enemies) other.y -= 60;
      continue;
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
  }

  if (maybeEnd(next, events)) return { state: next, events };

  for (let i = next.bullets.length - 1; i >= 0; i--) {
    const bullet = next.bullets[i];
    for (const enemy of next.enemies) {
      if (!enemy.alive) continue;
      if (
        Math.abs(bullet.x - enemy.x) < enemy.w / 2 + 3 &&
        Math.abs(bullet.y - enemy.y) < enemy.h / 2 + 4
      ) {
        enemy.alive = false;
        next.bullets.splice(i, 1);
        const owner = next.players[bullet.owner];
        if (owner && !owner.eliminated) {
          owner.score += (5 - enemy.row) * 10;
        }
        const color = ENEMY_COLORS[enemy.row % ENEMY_COLORS.length];
        burst(next, enemy.x, enemy.y, color, 12);
        events.push({ type: "kill", x: enemy.x, y: enemy.y, color, seat: bullet.owner });
        break;
      }
    }
  }

  for (const enemy of next.enemies) {
    if (!enemy.alive) continue;
    for (const seat of SEATS) {
      const player = next.players[seat];
      if (!player || player.eliminated) continue;
      if (
        Math.abs(enemy.x - player.ship.x) < enemy.w / 2 + SHIP_WIDTH / 3 &&
        Math.abs(enemy.y - player.ship.y) < enemy.h / 2 + SHIP_HEIGHT / 3
      ) {
        enemy.alive = false;
        burst(next, enemy.x, enemy.y, "#ffffff", 16);
        damageSeat(next, seat, events);
        break;
      }
    }
  }
  if (maybeEnd(next, events)) return { state: next, events };

  for (let i = next.enemyBullets.length - 1; i >= 0; i--) {
    const bullet = next.enemyBullets[i];
    for (const seat of SEATS) {
      const player = next.players[seat];
      if (!player || player.eliminated) continue;
      if (
        Math.abs(bullet.x - player.ship.x) < SHIP_WIDTH / 3 + 3 &&
        Math.abs(bullet.y - player.ship.y) < SHIP_HEIGHT / 3 + 4
      ) {
        next.enemyBullets.splice(i, 1);
        damageSeat(next, seat, events);
        break;
      }
    }
  }
  if (maybeEnd(next, events)) return { state: next, events };

  if (
    next.enemies.length > 0 &&
    !next.enemies.some((enemy) => enemy.alive)
  ) {
    for (const seat of SEATS) {
      const player = next.players[seat];
      if (player && !player.eliminated) player.score += WAVE_CLEAR_BONUS;
    }
    spawnWave(next, next.wave + 1);
    events.push({ type: "wave" });
  }

  return { state: next, events };
}