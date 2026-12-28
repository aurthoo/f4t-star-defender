# Free4Talk Shared State Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish Free4Talk participant and room snapshots through a dedicated Zustand store and prevent duplicate client initialization during React Strict Mode's effect replay.

**Architecture:** Keep event-derived snapshots and typed setters in `useFree4TalkStore`. `App` continues to own event-listener lifecycle and lazily caches the imperative `window.Free4Talk()` client in a ref; components can select snapshot state directly from the store.

**Tech Stack:** React 19, TypeScript, Zustand, Node.js built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-28-free4talk-store-design.md`

## Global Constraints

- Store the current participant, participant list, display mode, and ready status as typed shared state.
- Keep the imperative Free4Talk client outside Zustand; cache it in a ref initialized from the effect so Strict Mode's effect replay reuses it.
- Keep incoming messages as events rather than introducing message-history behavior; there is no message consumer today.
- Do not modify the Free4Talk library, alter its protocol, or change its ready-message timing.
- Preserve current event handling and cleanup, use the documented Free4Talk event shapes, and keep TypeScript strict.

## Review Focus

- Before any events, consumers must see no participant, an empty list, no display mode, and not-ready; test the initial state in Task 1.
- A participant-list event with an empty array must clear a previously populated list; test replacement in Task 1.
- A later `me` event must replace the earlier participant; test replacement in Task 1.
- Both documented display modes must be stored as received; test updates in Task 1.
- React Strict Mode's setup/cleanup/setup replay must reuse one Free4Talk client and keep only one app listener per event; smoke-check in Task 1.

---

### Task 1: Add Free4Talk shared state and stabilize initialization

**Files:**
- Create: `src/store/free4talkStore.ts`
- Modify: `src/App.tsx`
- Modify: `AGENTS.md`, `README.md`, `FREE4TALK.md`
- Test: `tests/free4talkStore.test.mjs`

**Interfaces:**
- Produces `useFree4TalkStore` with `me: Free4TalkParticipant | null`, `participantList: Free4TalkParticipant[]`, `displayMode: Free4TalkDisplayMode | null`, `isReady: boolean`, and setters `setMe`, `setParticipantList`, `setDisplayMode`, and `setReady`.
- `Free4TalkParticipant` has `id: string` and `role: "OWNER" | "GUEST"`; `Free4TalkDisplayMode` is `"NORMAL" | "MINIMIZED"`.
- `App` records event snapshots through the store and retains existing message logging and delayed `sendReady`.

- [ ] **Step 1: Write failing store tests**

Create Node built-in tests with these names and assertions:

```js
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
```

Define `snapshot()` in the test to return only the four state fields. Reset those fields before each test.

- [ ] **Step 2: Run tests and verify the expected failure**

Run: `node --test tests/free4talkStore.test.mjs`
Expected: FAIL because `src/store/free4talkStore.ts` does not exist yet.

- [ ] **Step 3: Implement the typed Zustand store**

Implement `setMe(me: Free4TalkParticipant | null)`, `setParticipantList(participantList: Free4TalkParticipant[])`, `setDisplayMode(displayMode: Free4TalkDisplayMode | null)`, and `setReady(isReady: boolean)`. Keep the store in-memory; do not add persistence.

- [ ] **Step 4: Run store tests**

Run: `node --test tests/free4talkStore.test.mjs`
Expected: PASS for initial state and all snapshot updates.

- [ ] **Step 5: Update the App integration and documentation**

In `src/App.tsx`, cache the client in `useRef` and initialize it lazily inside the existing effect. Replace unused DOM writes with store updates, retain event logging and the one-second `sendReady`, and keep event listener and timeout cleanup.
Update the documented project trees and store guidance in `AGENTS.md`, `README.md`, and `FREE4TALK.md` to list the Free4Talk store and its shared state.

- [ ] **Step 6: Verify the complete change**

Run: `node --test tests/free4talkStore.test.mjs && pnpm build && pnpm lint`
Expected: all store tests pass, the TypeScript/Vite build succeeds, and ESLint reports no issues. In the dev app, confirm Strict Mode's effect replay does not call `window.Free4Talk()` twice and that events update the store.
