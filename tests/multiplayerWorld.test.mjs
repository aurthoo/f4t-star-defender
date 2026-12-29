import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyAction,
  createLobby,
  medalFor,
  stepWorld,
} from "../src/utils/starDefender.ts";

const idle = { left: false, right: false, pointerX: null };

const p1 = (state) => state.players["1"];
const p2 = (state) => state.players["2"];

function readyMatch() {
  let state = createLobby("owner-1");
  state = applyAction(state, { type: "JOIN" }, "guest-1");
  state = applyAction(state, { type: "READY" }, "owner-1");
  state = applyAction(state, { type: "READY" }, "guest-1");
  return applyAction(state, { type: "START" }, "owner-1");
}

function run(state, frames, inputs = { "1": idle, "2": idle }) {
  let current = state;
  const events = [];
  for (let frame = 0; frame < frames; frame++) {
    const result = stepWorld(
      {
        ...current,
        inputs: {
          "1": inputs["1"] ?? idle,
          "2": inputs["2"] ?? idle,
        },
      },
      1,
    );
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

test("creates a lobby with the owner seated and no opponent", () => {
  const state = createLobby("owner-1");

  assert.equal(state.phase, "lobby");
  assert.equal(state.epoch, 0);
  assert.equal(p1(state)?.id, "owner-1");
  assert.equal(p1(state)?.lives, 3);
  assert.equal(state.players["2"], null);
  assert.equal(state.enemies.length, 0);
});

test("starting requires both seats and both ready, and only the owner can start", () => {
  let state = createLobby("owner-1");
  state = applyAction(state, { type: "JOIN" }, "guest-1");

  assert.equal(applyAction(state, { type: "START" }, "guest-1"), state);
  assert.equal(applyAction(state, { type: "START" }, "owner-1"), state);

  state = applyAction(state, { type: "READY" }, "owner-1");
  state = applyAction(state, { type: "READY" }, "guest-1");
  const started = applyAction(state, { type: "START" }, "owner-1");

  assert.equal(started.phase, "playing");
  assert.equal(started.epoch, 1);
  assert.equal(started.wave, 1);
  assert.equal(started.enemies.length, 8);
  assert.equal(p1(started)?.score, 0);
  assert.equal(p2(started)?.score, 0);
});

test("stepping does not mutate the previous state", () => {
  const started = readyMatch();
  const snapshot = JSON.parse(JSON.stringify(started));

  stepWorld(started, 1);

  assert.deepEqual(started, snapshot);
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

test("JOIN assigns seat two and a second guest spectates", () => {
  const state = createLobby("owner-1");
  const joined = applyAction(state, { type: "JOIN" }, "guest-1");

  assert.equal(joined.phase, "lobby");
  assert.equal(p2(joined)?.id, "guest-1");
  assert.equal(p2(joined)?.lives, 3);
  assert.equal(p2(joined)?.score, 0);
  assert.equal(p2(joined)?.ready, false);

  const second = applyAction(joined, { type: "JOIN" }, "guest-2");
  assert.equal(second, joined);
  assert.equal(p2(second)?.id, "guest-1");
});

test("the owner cannot take seat two and a late join mid-game is ignored", () => {
  const state = createLobby("owner-1");
  assert.equal(applyAction(state, { type: "JOIN" }, "owner-1"), state);

  const started = readyMatch();
  assert.equal(applyAction(started, { type: "JOIN" }, "guest-2"), started);
});

test("spectators cannot ready or start", () => {
  let state = createLobby("owner-1");
  state = applyAction(state, { type: "JOIN" }, "guest-1");

  assert.equal(applyAction(state, { type: "READY" }, "guest-2"), state);
  assert.equal(applyAction(state, { type: "START" }, "guest-2"), state);
});

test("pointer input moves the sending seat only", () => {
  const started = readyMatch();
  const { state } = run(started, 60, {
    "1": idle,
    "2": { left: false, right: false, pointerX: 400 },
  });

  assert.ok(p2(state)?.ship.x > 300);
  assert.ok(p1(state)?.ship.x < 200);
});

test("a bullet kill scores the firing seat only", () => {
  const base = readyMatch();
  const targeted = {
    ...base,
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
        y: 200,
        w: 28,
        h: 22,
        row: 1,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
    enemyBullets: [],
    bullets: [{ x: 230, y: 300, vy: -11, owner: "1" }],
    fireCd: { "1": 100000, "2": 100000 },
  };

  const { state: after } = run(targeted, 1);

  assert.equal(p1(after)?.score, 50);
  assert.equal(p2(after)?.score, 0);
  assert.equal(after.enemies.some((enemy) => !enemy.alive), true);
  assert.equal(after.wave, 1);
});

test("an enemy bullet costs a life for the seated ship it touches", () => {
  const base = readyMatch();
  const targeted = {
    ...base,
    enemies: [],
    bullets: [],
    enemyBullets: [{ x: 115, y: 560, vx: 0, vy: 5 }],
    fireCd: { "1": 100000, "2": 100000 },
  };

  const { state: after } = run(targeted, 1);

  assert.equal(p1(after)?.lives, 2);
  assert.equal(p2(after)?.lives, 3);
});

test("an enemy touching a ship costs that ship a life", () => {
  const base = readyMatch();
  const targeted = {
    ...base,
    players: {
      "1": base.players["1"],
      "2": { ...base.players["2"], ship: { x: 345, targetX: 345, y: 520 } },
    },
    enemies: [
      {
        x: 345,
        y: 520,
        w: 28,
        h: 22,
        row: 2,
        t: 0,
        fireT: 100000,
        alive: true,
      },
      {
        x: 100,
        y: 200,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
    bullets: [],
    enemyBullets: [],
    fireCd: { "1": 100000, "2": 100000 },
  };

  const { state: after } = run(targeted, 1);

  assert.equal(p2(after)?.lives, 2);
  assert.equal(p1(after)?.lives, 3);
  assert.equal(after.enemies.filter((enemy) => enemy.alive).length, 1);
});

test("elimination ends the round with the other seat winning", () => {
  const base = readyMatch();
  const targeted = {
    ...base,
    players: {
      "1": { ...base.players["1"], lives: 1 },
      "2": base.players["2"],
    },
    enemies: [
      {
        x: 115,
        y: 600,
        w: 28,
        h: 22,
        row: 0,
        t: 0,
        fireT: 100000,
        alive: true,
      },
    ],
    bullets: [],
    enemyBullets: [],
    fireCd: { "1": 100000, "2": 100000 },
  };

  const { state: after } = run(targeted, 1);

  assert.equal(p1(after)?.eliminated, true);
  assert.equal(after.phase, "over");
  assert.equal(after.winner, "2");
});

test("simultaneous elimination compares scores, then draws on a tie", () => {
  const base = readyMatch();
  const enemy = (x) => ({
    x,
    y: 620,
    w: 28,
    h: 22,
    row: 0,
    t: 0,
    fireT: 100000,
    alive: true,
  });
  const targeted = {
    ...base,
    players: {
      "1": { ...base.players["1"], lives: 1, score: 100 },
      "2": { ...base.players["2"], lives: 1, score: 50 },
    },
    enemies: [enemy(115), enemy(345)],
    bullets: [],
    enemyBullets: [],
    fireCd: { "1": 100000, "2": 100000 },
  };

  const { state: after } = run(targeted, 1);

  assert.equal(p1(after)?.eliminated, true);
  assert.equal(p2(after)?.eliminated, true);
  assert.equal(after.phase, "over");
  assert.equal(after.winner, "1");

  const drawn = {
    ...targeted,
    players: {
      "1": { ...targeted.players["1"], score: 50 },
      "2": { ...targeted.players["2"], score: 50 },
    },
  };
  assert.equal(run(drawn, 1).state.winner, "draw");
});

test("clearing a wave awards both non-eliminated seats and advances the wave", () => {
  const base = readyMatch();
  const cleared = {
    ...base,
    players: {
      "1": { ...base.players["1"], score: 100 },
      "2": { ...base.players["2"], score: 50 },
    },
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
    bullets: [],
    enemyBullets: [],
    fireCd: { "1": 100000, "2": 100000 },
  };

  const { state: after } = run(cleared, 1);

  assert.equal(p1(after)?.score, 125);
  assert.equal(p2(after)?.score, 75);
  assert.equal(after.wave, 2);
  assert.ok(after.enemies.length > 0);
  assert.ok(after.enemies.every((enemy) => enemy.alive));
});

test("rematch keeps seats and resets scores, back to lobby clears seat two", () => {
  const base = readyMatch();
  const over = {
    ...base,
    phase: "over",
    winner: "1",
    players: {
      "1": { ...base.players["1"], score: 120, lives: 1 },
      "2": { ...base.players["2"], score: 80, lives: 0, eliminated: true },
    },
  };

  const rematch = applyAction(over, { type: "REMATCH" }, "owner-1");
  assert.equal(rematch.phase, "lobby");
  assert.equal(rematch.epoch, base.epoch + 1);
  assert.equal(p2(rematch)?.id, "guest-1");
  assert.equal(p1(rematch)?.score, 0);
  assert.equal(p2(rematch)?.score, 0);
  assert.equal(p1(rematch)?.lives, 3);
  assert.equal(p1(rematch)?.ready, false);
  assert.equal(applyAction(rematch, { type: "REMATCH" }, "guest-1"), rematch);

  const back = applyAction(over, { type: "BACK_TO_LOBBY" }, "owner-1");
  assert.equal(back.players["2"], null);
  assert.equal(back.epoch, base.epoch + 1);
});

test("an identical INPUT returns the same state reference", () => {
  let state = readyMatch();
  const input = { left: false, right: false, pointerX: 200 };
  const next = applyAction(state, { type: "INPUT", input }, "owner-1");
  assert.notEqual(next, state);
  assert.equal(applyAction(next, { type: "INPUT", input }, "owner-1"), next);
});