import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { useFree4TalkStore as store } from "../src/store/free4talkStore.ts";

const snapshot = () => {
  const { me, participantList, displayMode, isReady } = store.getState();
  return { me, participantList, displayMode, isReady };
};

beforeEach(() => {
  store.setState({
    me: null,
    participantList: [],
    displayMode: null,
    isReady: false,
    myBestScore: 0,
  });
});

test("starts with an empty Free4Talk snapshot", () => {
  assert.deepEqual(snapshot(), {
    me: null,
    participantList: [],
    displayMode: null,
    isReady: false,
  });
});

test("replaces the current participant", () => {
  store.getState().setMe({ id: "p1", role: "OWNER" });
  store.getState().setMe({ id: "p2", role: "GUEST" });

  assert.deepEqual(store.getState().me, { id: "p2", role: "GUEST" });
});

test("replaces and clears the participant list", () => {
  store.getState().setParticipantList([{ id: "p1", role: "OWNER" }]);
  store.getState().setParticipantList([]);

  assert.deepEqual(store.getState().participantList, []);
});

test("stores both supported display modes", () => {
  store.getState().setDisplayMode("NORMAL");
  assert.equal(store.getState().displayMode, "NORMAL");

  store.getState().setDisplayMode("MINIMIZED");
  assert.equal(store.getState().displayMode, "MINIMIZED");
});

test("marks Free4Talk ready", () => {
  store.getState().setReady(true);

  assert.equal(store.getState().isReady, true);
});

test("tracks the local best score", () => {
  store.getState().setMyBestScore(1234);

  assert.equal(store.getState().myBestScore, 1234);
});
