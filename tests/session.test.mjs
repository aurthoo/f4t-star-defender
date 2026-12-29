import assert from "node:assert/strict";
import { after, test } from "node:test";
import {
  createBootstrapRequest,
  parseBootstrapResponse,
} from "../src/net/protocol.ts";
import { createMultiplayerSession } from "../src/net/session.ts";
import { createLobby, stepWorld } from "../src/utils/starDefender.ts";

const SESSION_ID = "star-defender:test:owner-1:abc";
const sessions = [];

after(() => {
  for (const session of sessions) session.dispose();
});

function createRelay() {
  const handlers = new Map();
  const sent = [];

  const deliver = (from, to, data) => {
    for (const handler of handlers.get(to) ?? []) handler({ from, data });
  };

  const transportFor = (id) => ({
    send(to, payload) {
      const recipients = Array.isArray(to) ? to : [to];
      for (const recipient of recipients) {
        sent.push({ from: id, to: recipient, data: payload });
        deliver(id, recipient, payload);
      }
      return true;
    },
    subscribe(handler) {
      if (!handlers.has(id)) handlers.set(id, new Set());
      handlers.get(id).add(handler);
      return () => {
        handlers.get(id).delete(handler);
      };
    },
  });

  return { transportFor, deliver, sent };
}

function createPair() {
  const { transportFor, deliver, sent } = createRelay();

  const owner = createMultiplayerSession({
    transport: transportFor("owner-1"),
    localPlayerId: "owner-1",
    isOwner: true,
    initialSnapshot: {
      sessionId: SESSION_ID,
      revision: 0,
      ownerId: "owner-1",
      state: createLobby("owner-1"),
    },
    step: (state) => stepWorld(state, 1).state,
    recipients: () => ["owner-1", "guest-1"],
  });

  const guest = createMultiplayerSession({
    transport: transportFor("guest-1"),
    localPlayerId: "guest-1",
    isOwner: false,
    initialSnapshot: {
      sessionId: SESSION_ID,
      revision: 0,
      ownerId: "owner-1",
      state: createLobby("owner-1"),
    },
  });
  sessions.push(owner, guest);

  const snapshotCount = (sender) => {
    const ids = new Set(
      sent
        .filter(
          (entry) =>
            entry.from === sender &&
            typeof entry.data === "object" &&
            entry.data !== null &&
            entry.data.type === "SESSION_SNAPSHOT",
        )
        .map((entry) => entry.data.messageId),
    );
    return ids.size;
  };

  return { owner, guest, relay: { deliver, sent, snapshotCount } };
}

function startMatch(owner, guest) {
  guest.requestSnapshot();
  guest.dispatch({ type: "JOIN" });
  guest.dispatch({ type: "READY" });
  owner.dispatch({ type: "READY" });
  owner.dispatch({ type: "START" });
  owner.tick();
}

test("guest bootstraps a snapshot from the owner", () => {
  const { owner, guest } = createPair();

  assert.equal(guest.isSynchronized(), false);
  assert.equal(guest.requestSnapshot(), true);
  assert.equal(guest.isSynchronized(), true);
  assert.equal(guest.getSnapshot().state.players["1"]?.id, "owner-1");
  assert.equal(guest.getSnapshot().state.phase, "lobby");
  assert.equal(owner.getSnapshot().state.phase, "lobby");
});

test("owner starts after both ready and the guest converges with one snapshot", () => {
  const { owner, guest, relay } = createPair();
  guest.requestSnapshot();
  const before = relay.snapshotCount("owner-1");

  guest.dispatch({ type: "JOIN" });
  guest.dispatch({ type: "READY" });
  owner.dispatch({ type: "READY" });
  owner.dispatch({ type: "START" });
  owner.tick();

  assert.equal(guest.isSynchronized(), true);
  const state = guest.getSnapshot().state;
  assert.equal(state.phase, "playing");
  assert.equal(state.epoch, 1);
  assert.equal(state.players["2"]?.id, "guest-1");
  assert.equal(state.players["1"]?.ready, false);
  assert.equal(relay.snapshotCount("owner-1") - before, 1);
});

test("two inputs coalesce into one snapshot and both clients agree", () => {
  const { owner, guest, relay } = createPair();
  startMatch(owner, guest);
  assert.equal(guest.getSnapshot().state.phase, "playing");

  const before = relay.snapshotCount("owner-1");
  guest.dispatch({
    type: "INPUT",
    input: { left: false, right: false, pointerX: 400 },
  });
  guest.dispatch({
    type: "INPUT",
    input: { left: false, right: false, pointerX: 420 },
  });
  owner.tick();

  assert.equal(relay.snapshotCount("owner-1") - before, 1);
  const state = guest.getSnapshot().state;
  assert.equal(state.phase, "playing");
  assert.ok((state.players["2"]?.ship.x ?? 0) > 300);
});

test("a stale revision snapshot is ignored", () => {
  const { owner, guest, relay } = createPair();
  startMatch(owner, guest);
  const before = guest.getSnapshot();

  relay.deliver("owner-1", "guest-1", {
    protocolVersion: 1,
    sessionId: SESSION_ID,
    messageId: "owner-1:stale",
    sequence: 999999,
    senderId: "owner-1",
    type: "SESSION_SNAPSHOT",
    revision: 0,
    ownerId: "owner-1",
    payload: { schemaVersion: 1, state: createLobby("owner-1") },
    sentAt: 0,
  });

  assert.equal(guest.getSnapshot().revision, before.revision);
  assert.equal(guest.getSnapshot().state.phase, "playing");
});

test("a malformed snapshot is rejected without partial apply", () => {
  const { owner, guest, relay } = createPair();
  startMatch(owner, guest);
  const before = guest.getSnapshot();

  relay.deliver("owner-1", "guest-1", {
    protocolVersion: 1,
    sessionId: SESSION_ID,
    messageId: "owner-1:malformed",
    sequence: 999999,
    senderId: "owner-1",
    type: "SESSION_SNAPSHOT",
    revision: 999999,
    ownerId: "owner-1",
    payload: { schemaVersion: 99, state: { not: "a world" } },
    sentAt: 0,
  });

  assert.equal(guest.getSnapshot().revision, before.revision);
  assert.equal(guest.getSnapshot().state.phase, "playing");
});

test("a snapshot from a non-owner is rejected", () => {
  const { owner, guest, relay } = createPair();
  startMatch(owner, guest);
  const before = guest.getSnapshot();

  relay.deliver("guest-1", "guest-1", {
    protocolVersion: 1,
    sessionId: SESSION_ID,
    messageId: "guest-1:forged",
    sequence: 999999,
    senderId: "guest-1",
    type: "SESSION_SNAPSHOT",
    revision: 999999,
    ownerId: "owner-1",
    payload: { schemaVersion: 1, state: createLobby("owner-1") },
    sentAt: 0,
  });

  assert.equal(guest.getSnapshot().revision, before.revision);
  assert.equal(guest.getSnapshot().state.phase, "playing");
});

test("only the owner can pause and resume", () => {
  const { owner, guest, relay } = createPair();
  startMatch(owner, guest);
  assert.equal(guest.getSnapshot().state.phase, "playing");

  guest.dispatch({ type: "PAUSE" });
  owner.tick();
  assert.equal(guest.getSnapshot().state.phase, "playing");

  owner.dispatch({ type: "PAUSE" });
  owner.tick();
  assert.equal(guest.getSnapshot().state.phase, "paused");

  owner.dispatch({ type: "RESUME" });
  owner.tick();
  assert.equal(guest.getSnapshot().state.phase, "playing");
});

test("room bootstrap request/response are correlated", () => {
  const request = createBootstrapRequest("req-1", "owner-1", "guest-1");
  assert.equal(request.kind, "STAR_DEFENDER_ROOM_BOOTSTRAP_V1");
  assert.equal(request.type, "REQUEST");

  const response = {
    ...request,
    kind: "STAR_DEFENDER_ROOM_BOOTSTRAP_V1",
    type: "RESPONSE",
    sessionId: "session-1",
  };

  assert.equal(
    parseBootstrapResponse(response, "req-1", "owner-1", "guest-1")
      ?.sessionId,
    "session-1",
  );
  assert.equal(
    parseBootstrapResponse(response, "wrong", "owner-1", "guest-1"),
    null,
  );
  assert.equal(
    parseBootstrapResponse(response, "req-1", "owner-2", "guest-1"),
    null,
  );
});