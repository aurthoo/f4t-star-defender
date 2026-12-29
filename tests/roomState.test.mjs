import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canResume,
  localSeat,
  rosterWithLocal,
} from "../src/multiplayer/roomState.ts";
import { applyAction, createLobby } from "../src/utils/starDefender.ts";

const owner = { id: "owner-1", role: "OWNER" };
const guest = { id: "guest-1", role: "GUEST" };

function started() {
  let state = createLobby("owner-1");
  state = applyAction(state, { type: "JOIN" }, "guest-1");
  state = applyAction(state, { type: "READY" }, "owner-1");
  state = applyAction(state, { type: "READY" }, "guest-1");
  return applyAction(state, { type: "START" }, "owner-1");
}

test("rosterWithLocal prepends the local participant and drops its duplicate", () => {
  const remote = [owner, guest];

  assert.deepEqual(rosterWithLocal(remote, guest), [guest, owner]);
  assert.deepEqual(rosterWithLocal(remote, null), remote);
});

test("localSeat resolves seat one, seat two, or null for a spectator", () => {
  const state = started();

  assert.equal(localSeat(state, "owner-1"), "1");
  assert.equal(localSeat(state, "guest-1"), "2");
  assert.equal(localSeat(state, "spectator-1"), null);
  assert.equal(localSeat(null, "owner-1"), null);
});

test("canResume requires a paused round with both seats present", () => {
  const state = started();
  const paused = applyAction(state, { type: "PAUSE" }, "owner-1");
  const fullRoster = [owner, guest];

  assert.equal(canResume(paused, fullRoster, "owner-1"), true);
  assert.equal(canResume(state, fullRoster, "owner-1"), false);
  assert.equal(canResume(paused, [owner], "owner-1"), false);

  const eliminated = {
    ...paused,
    players: {
      "1": { ...paused.players["1"], eliminated: true },
      "2": paused.players["2"],
    },
  };
  assert.equal(canResume(eliminated, fullRoster, "owner-1"), false);
});