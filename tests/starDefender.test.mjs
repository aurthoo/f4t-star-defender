import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createGameState,
  startGame,
  updateGame,
  medalFor,
} from "../src/utils/starDefender.ts";

const idle = { left: false, right: false, pointerX: null };

function makeState(overrides = {}) {
  const state = createGameState("playing");
  state.enemies = [];
  state.enemyBullets = [];
  state.bullets = [];
  state.particles = [];
  state.fireCd = 100000;
  return Object.assign(state, overrides);
}

function run(state, frames, input = idle, best = 0) {
  let current = state;
  const events = [];
  for (let frame = 0; frame < frames; frame++) {
    const result = updateGame(current, 1, input, best);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

test("creates a ready game with wave 1 and three lives", () => {
  const state = createGameState();

  assert.equal(state.phase, "ready");
  assert.equal(state.score, 0);
  assert.equal(state.lives, 3);
  assert.equal(state.wave, 1);
  assert.equal(state.enemies.length, 8);
  assert.equal(state.ship.y, 566);
});

test("starting from ready does not advance the wave", () => {
  const playing = startGame(createGameState());

  assert.equal(playing.phase, "playing");
  assert.equal(playing.wave, 1);
  assert.equal(playing.score, 0);
  assert.equal(playing.enemies.length, 8);
});

test("restarting after game over resets the run", () => {
  const over = makeState({
    phase: "over",
    score: 123,
    lives: 0,
    wave: 5,
  });
  const next = startGame(over);

  assert.equal(next.phase, "playing");
  assert.equal(next.score, 0);
  assert.equal(next.lives, 3);
  assert.equal(next.wave, 1);
  assert.equal(next.enemies.length, 8);
});

test("auto-fire spawns bullets after the cooldown", () => {
  const state = createGameState("playing");
  state.enemies = [];
  state.enemyBullets = [];
  state.particles = [];

  const { state: after, events } = run(state, 260);

  assert.ok(after.bullets.length > 0);
  assert.ok(events.some((event) => event.type === "shoot"));
});

test("a bullet kills an enemy and scores by row", () => {
  const state = makeState({
    enemies: [
      {
        x: 230,
        y: 300,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: true,
      },
      {
        x: 400,
        y: 400,
        w: 28,
        h: 22,
        row: 1,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
    bullets: [{ x: 230, y: 300, vy: -11 }],
  });

  const { state: after, events } = run(state, 1);

  assert.equal(after.score, 50);
  assert.equal(after.enemies[0].alive, false);
  assert.equal(after.enemies[1].alive, true);
  assert.equal(after.bullets.length, 0);
  assert.ok(
    events.some(
      (event) =>
        event.type === "kill" &&
        Math.abs(event.x - 230) <= 1 &&
        Math.abs(event.y - 300) <= 1,
    ),
  );
});

test("touching an enemy costs a life and clears enemy fire", () => {
  // The fixture moves the ship above the bottom line so the collision branch
  // is reachable; in a real run the ship stays at SHIP_Y and the bottom-line
  // check fires first for any overlapping enemy.
  const state = makeState({
    ship: { x: 230, y: 520, targetX: 230 },
    enemies: [
      {
        x: 230,
        y: 530,
        w: 28,
        h: 22,
        row: 1,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
    enemyBullets: [{ x: 100, y: 100, vx: 0, vy: 5 }],
  });

  const { state: after, events } = run(state, 1);

  assert.equal(after.lives, 2);
  assert.equal(after.enemies[0].alive, false);
  assert.equal(after.enemyBullets.length, 0);
  assert.ok(events.some((event) => event.type === "hit"));
});

test("losing the last life ends the run and records a new best", () => {
  const state = makeState({
    lives: 1,
    score: 400,
    ship: { x: 230, y: 566, targetX: 230 },
    enemies: [
      {
        x: 230,
        y: 560,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
  });

  const { state: after, events } = run(state, 1, idle, 300);

  assert.equal(after.phase, "over");
  assert.equal(after.isRecord, true);
  assert.ok(events.some((event) => event.type === "over"));
});

test("game over without a new best does not mark a record", () => {
  const state = makeState({
    lives: 1,
    score: 100,
    ship: { x: 230, y: 566, targetX: 230 },
    enemies: [
      {
        x: 230,
        y: 560,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
  });

  const { state: after } = run(state, 1, idle, 300);

  assert.equal(after.phase, "over");
  assert.equal(after.isRecord, false);
});

test("an enemy reaching the bottom line costs a life, clears fire and pushes the wave up", () => {
  const state = makeState({
    enemies: [
      {
        x: 100,
        y: 550,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: true,
      },
      {
        x: 300,
        y: 200,
        w: 28,
        h: 22,
        row: 1,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
    enemyBullets: [{ x: 100, y: 100, vx: 0, vy: 5 }],
  });

  const { state: after } = run(state, 1);

  assert.equal(after.lives, 2);
  assert.equal(after.enemyBullets.length, 0);
  assert.ok(after.enemies[0].y < 550);
  assert.equal(after.enemies[1].y, 140);
});

test("clearing a wave awards a bonus and starts the next wave", () => {
  const state = makeState({
    score: 100,
    enemies: [
      {
        x: 100,
        y: 200,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: false,
      },
    ],
  });

  const { state: after, events } = run(state, 1);

  assert.equal(after.score, 150);
  assert.equal(after.wave, 2);
  assert.ok(after.enemies.length > 0);
  assert.ok(after.enemies.every((enemy) => enemy.alive));
  assert.ok(events.some((event) => event.type === "wave"));
});

test("pointer input steers the ship toward the pointer", () => {
  const state = makeState();

  const { state: after } = run(state, 60, {
    left: false,
    right: false,
    pointerX: 100,
  });

  assert.ok(after.ship.x > 90);
  assert.ok(after.ship.x < 200);
});

test("medal thresholds match the score tiers", () => {
  assert.equal(medalFor(199), "🛸");
  assert.equal(medalFor(200), "🥉");
  assert.equal(medalFor(499), "🥉");
  assert.equal(medalFor(500), "🥈");
  assert.equal(medalFor(999), "🥈");
  assert.equal(medalFor(1000), "🥇");
  assert.equal(medalFor(1999), "🥇");
  assert.equal(medalFor(2000), "👑");
});

test("update does not mutate the previous state", () => {
  const state = createGameState("playing");
  state.enemies = [];
  const snapshot = JSON.parse(JSON.stringify(state));

  run(state, 30);

  assert.deepEqual(state, snapshot);
});