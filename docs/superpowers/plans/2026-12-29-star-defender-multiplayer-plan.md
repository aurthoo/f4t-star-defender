# Star Defender Multiplayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a lobby and an owner-authoritative shared two-player arena to Star Defender, with third participants read-only, so the app meets the Free4Talk review's interactivity requirement.

**Architecture:** Refactor the pure single-player world into a two-seat world; add a trimmed owner-authoritative session (proven envelope/revision/resync logic from the free4talk monorepo) with a 60 Hz owner tick and 30 Hz snapshot publishing; wire it to the vendored Free4Talk client via TCP messages and a room bootstrap; build a lobby/HUD/overlays UI in the existing canvas component; verify with a two- plus one-client mock-parent harness and the existing unit/lint/build gates.

**Tech Stack:** React 19, TypeScript (strict), Vite, Zustand, Node test runner (`node:test`), Vitest already present but not used for new specs; no new runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-29-star-defender-multiplayer-design.md`

## Global Constraints

- Static app only: no server, database, account, or shared-state service. Free4Talk `postMessage`/TCP via the vendored `public/free4talk.js`.
- One OWNER is the only writer; no election/takeover. If multiple owners are observed, fail closed. Third+ participants are app-level spectators.
- All authoritative game/state/control messages use TCP; UDP is not used for authoritative data.
- Canvas stays 460x640 with `width={WIDTH}`/`height={HEIGHT}`; pointer coordinates are canvas-relative 0..WIDTH on both clients.
- Pure game logic stays free of DOM/audio/React; the component owns canvas, rAF, input, audio, and overlays.
- Keep the responsive layout contract in `tests/responsive-layout.test.mjs` (`.wrap` container-type, clamp cqi overlay rules, 460x640 aspect) and the existing `pnpm test`, `pnpm lint`, `pnpm build` gates green.
- Vendor a trimmed copy of the proven session/bootstrapping logic; do not re-derive the envelope/revision/resync rules.
- No shared game state in localStorage/IndexedDB; the local best score remains a local preference.
- Brief, abbreviated English; one position per open question.

## Review Focus

1. A guest JOINs after the round started → must be a spectator and must not take seat 2. Pinned by `tests/multiplayerWorld.test.mjs` ("late join is a spectator") and the harness "guest joins mid-game".
2. A new participant id arrives while seat 2 is empty mid-game → must not fill it; only a host round reset clears seats. Pinned by `tests/multiplayerWorld.test.mjs` ("new id does not fill a seat mid-game") and the harness "new id mid-game".
3. A stale, duplicate, or malformed snapshot arrives → must not regress revision or partially apply state; triggers resync. Pinned by `tests/session.test.mjs` ("rejects stale/malformed snapshots") and the harness "stale snapshot".
4. The owner leaves or minimizes → no takeover; minimize pauses and resumes only with valid seats. Pinned by `tests/session.test.mjs` ("host departure latched", "pause/resume") and the harness "owner leaves/minimizes".
5. A spectator sends INPUT/READY/START → must be rejected by the owner and blocked in the UI. Pinned by `tests/multiplayerWorld.test.mjs` ("spectator actions rejected") and the harness "spectator cannot act".

## Task 1: Shared two-seat pure world

**Files:**
- Modify: `src/utils/starDefender.ts`
- Modify: `tests/starDefender.test.mjs` (adapt existing single-player assertions to the new API, or replace with the new suite)
- Create: `tests/multiplayerWorld.test.mjs`

**Interfaces:**
- `export type Seat = "1" | "2"`
- `export type Phase = "lobby" | "playing" | "paused" | "over"`
- `export interface WorldState { schemaVersion: 1; epoch: number; ownerId: string; phase: Phase; players: Record<Seat, PlayerState | null>; enemies: Enemy[]; bullets: Bullet[]; enemyBullets: EnemyBullet[]; particles: Particle[]; stars: Star[]; wave: number; waveT: number; shake: number; flash: number; fireCd: Record<Seat, number>; inputs: Record<Seat, GameInput>; winner: Seat | "draw" | null; banner: { text: string; until: number } | null; }`
- `export interface PlayerState { id: string; seat: Seat; lives: number; score: number; ready: boolean; eliminated: boolean; ship: Ship; }`
- `export interface GameAction = { type: "JOIN" } | { type: "READY" } | { type: "UNREADY" } | { type: "START" } | { type: "INPUT"; input: GameInput } | { type: "REMATCH" } | { type: "BACK_TO_LOBBY" }`
- `export function createLobby(ownerId: string, epoch = 0): WorldState`
- `export function applyAction(state: WorldState, action: GameAction, senderId: string): WorldState` (returns the same reference when invalid; owner-only actions check `senderId === state.ownerId`; INPUT updates `inputs[seat]` only while seated/playing)
- `export function stepWorld(state: WorldState, dt: number): { state: WorldState; events: WorldEvent[] }` (consumes `inputs`; dt is in 60 Hz frame units, as the current logic; handles lobby/paused/over decorative updates; elimination/winner rules; wave clear; shared bullets/enemies)
- Keep `medalFor` and the constants (`WIDTH`, `HEIGHT`, `SHIP_WIDTH`, `SHIP_HEIGHT`, `SHIP_Y`, `ENEMY_COLORS`).

- [ ] **Step 1: Write failing tests** in `tests/multiplayerWorld.test.mjs` for: lobby shape; JOIN seat 2; second guest spectator; READY/START gates (owner only, both ready); INPUT moves the seat ship; a bullet kill scores the firing seat; touch/bottom damage costs the right seat's life; elimination sets winner; simultaneous elimination score/draw; wave-clear bonus; REMATCH/BACK_TO_LOBBY epoch and seat/score reset; non-mutation.
- [ ] **Step 2: Run** `node --test tests/multiplayerWorld.test.mjs` → FAIL with missing exports.
- [ ] **Step 3: Implement** the world in `src/utils/starDefender.ts` by extending the existing movement/fire/collision/wave logic to two ships with per-seat `fireCd`, bullet `owner`, and elimination. Keep the existing math/constants; do not change scoring per kill or the triple-shot wave-4 rule.
- [ ] **Step 4: Run** `node --test tests/multiplayerWorld.test.mjs tests/starDefender.test.mjs` → PASS (adapt the old file to the new exports or fold its cases into the new file; keep the non-mutation and medal cases).
- [ ] **Step 5:** Commit `feat: shared two-seat arena core`.

## Task 2: Protocol, trimmed session, transport

**Files:**
- Create: `src/net/protocol.ts`
- Create: `src/net/session.ts`
- Create: `src/net/free4talkTransport.ts`
- Create: `tests/session.test.mjs`

**Interfaces:**
- `protocol.ts`: `PROTOCOL_VERSION = 1`, `STATE_SCHEMA_VERSION = 1`, `BOOTSTRAP_KIND = "STAR_DEFENDER_ROOM_BOOTSTRAP_V1"`, `GameEnvelope<T>`, `GameSnapshotPayload { schemaVersion; state }`, `GameAction`, `createBootstrapRequest(requestId, ownerId, guestId)`, `parseBootstrapResponse(value, expectedRequestId, expectedOwnerId, expectedGuestId)`, `parseSnapshotPayload(value, expectedSessionId, expectedOwnerId, expectedState)`.
- `session.ts`: `createMultiplayerSession<TState, TAction>({ transport, localPlayerId, isOwner, initialSnapshot, reduce, validateAction, isAuthorizedParticipant, step?, now?, publishIntervalMs = 30, onDiagnostic? })` returning `{ getSnapshot, isSynchronized, requestSnapshot, dispatch, tick, subscribe, dispose }`. Guest: `dispatch` sends `SESSION_ACTION`; `requestSnapshot` sends `SESSION_SNAPSHOT_REQUEST` with bounded retries. Owner: `dispatch` queues; `tick` drains actions in order, calls `step` if provided, publishes immediately on phase change and at `publishIntervalMs`, broadcasts to all. Envelope includes `sessionId`, `messageId`, per-sender `sequence`, `senderId`, `type`, `payload`, `sentAt`; reject stale/duplicate sequences, non-owner snapshots, and malformed payloads.
- `free4talkTransport.ts`: adapts `window.Free4Talk().sendTcpMessage(to, data)` and the `free4talk:message` CustomEvent (`{ from, data }`) into `{ send, subscribe }`; validates `from` and ignores non-objects.

- [ ] **Step 1: Write failing tests** in `tests/session.test.mjs` with a fake transport and a tiny counter state: bootstrap request/response correlation; guest opens session and requests a snapshot; owner replies with the same ids and a real sessionId; stale/duplicate sequence ignored; malformed snapshot rejected without partial apply; guest resync after missing snapshot; owner `tick` coalesces two INPUT actions into one snapshot and publishes on phase change immediately.
- [ ] **Step 2: Run** `node --test tests/session.test.mjs` → FAIL with missing modules.
- [ ] **Step 3: Implement** `protocol.ts`, `free4talkTransport.ts`, and the trimmed `session.ts` (copy the proven envelope/revision/resync structure; add owner queue/tick coalescing; drop unused diagnostics).
- [ ] **Step 4: Run** `node --test tests/session.test.mjs` → PASS.
- [ ] **Step 5:** Commit `feat: owner-authoritative multiplayer session and protocol`.

## Task 3: Free4Talk hook, bootstrap, roster, pause/host-lost

**Files:**
- Create: `src/multiplayer/useMultiplayerSession.ts`
- Create: `src/multiplayer/roomState.ts` (pure helpers: `deriveLocalSeat`, `rosterWithLocal`, `hostLatched`, `seatDeparture`, `viewStatus`)
- Modify: `src/App.tsx`
- Modify: `src/store/free4talkStore.ts` (keep `me`/`participantList`/`displayMode`/`isReady`; remove or repurpose `participantScores`/`myBestScore` if unused, and update its test)
- Create: `tests/roomState.test.mjs`

**Interfaces:**
- `useMultiplayerSession(): MultiplayerView` where `MultiplayerView` has `{ status: "connecting" | "lobby" | "playing" | "paused" | "over" | "host-lost" | "error"; snapshot: WorldState | null; localSeat: Seat | null; isOwner: boolean; roster: Free4TalkParticipant[]; synchronized: boolean; displayMode: "NORMAL" | "MINIMIZED" | null; sendAction(action: GameAction): void; error: string | null }`.
- `roomState.ts` pure helpers unit-tested: synthesize self into the remote roster; derive local seat (owner → "1"; guest → seat 2 only if the snapshot seats that id; else null); latch owner departure; latch seated departure; choose status with host-lost taking precedence; block spectator actions.
- The hook owns the `window.Free4Talk()` client (cached), sends READY once after listeners, handles `ME`/`PARTICIPANT_LIST`/`DISPLAY_MODE`/`READY`/`free4talk:message`, creates the owner session or the guest bootstrap flow, runs the owner rAF tick at 60 Hz with a 30 Hz publish cadence, pauses on MINIMIZED and resumes on NORMAL only when seats/players are valid, and latches host loss when a guest no longer sees the OWNER.

- [ ] **Step 1: Write failing tests** in `tests/roomState.test.mjs` for self-synthesis, local-seat derivation (owner/guest seated/spectator), owner-departure latch, seated-departure latch, status precedence, and spectator action rejection.
- [ ] **Step 2: Run** `node --test tests/roomState.test.mjs` → FAIL.
- [ ] **Step 3: Implement** `roomState.ts` and the hook in `src/multiplayer/useMultiplayerSession.ts`; wire `App.tsx` to call the hook and pass the view down; keep display-mode mute behavior in the game component/hook (mute on MINIMIZED, restore prior preference on NORMAL).
- [ ] **Step 4: Run** `node --test tests/roomState.test.mjs` and `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat: Free4Talk room session hook and roster logic`.

## Task 4: Lobby, HUD, overlays, canvas

**Files:**
- Modify: `src/components/StarDefender.tsx`
- Modify: `src/App.css`
- Create (if useful): `src/components/Lobby.tsx`, `src/components/GameOver.tsx`

**Interfaces:**
- `StarDefender` accepts the `MultiplayerView` from Task 3 and renders: lobby panel (roster with role/seat/ready/you badges, JOIN/READY/START with disabled reasons), two-player HUD (scores, lives, wave, local best, spectator badge), game-over panel (both scores, winner/draw, local new record, owner-only REMATCH/BACK TO LOBBY, non-owner "Waiting for host"), pause and host-lost panels, and the canvas with two ships, owner-tagged bullets, shared enemies/effects, and a wave banner. Spectators get no input handlers/buttons.
- Keep the canvas `width={WIDTH} height={HEIGHT}` and the `.wrap`/`.overlay` responsive rules intact.

- [ ] **Step 1: Write failing browser-level checks** in the Task 6 harness for the lobby roster, JOIN/READY/START gating, two-player HUD, game-over owner-only actions, and spectator read-only. (DOM assertions, not unit tests.)
- [ ] **Step 2: Run** the harness → FAIL (no lobby/controls).
- [ ] **Step 3: Implement** the UI and canvas rendering in `StarDefender.tsx`/`App.css`; reuse the existing drawing helpers for enemies/bullets/particles, add a second ship color per seat and owner-tagged bullet colors.
- [ ] **Step 4: Run** the harness → PASS for the lobby/start/HUD/spectator checks; run `pnpm test`, `pnpm lint`, `pnpm build`.
- [ ] **Step 5:** Commit `feat: lobby, multiplayer HUD, and shared-board rendering`.

## Task 5: App wiring, responsive tests, gates

**Files:**
- Modify: `src/App.tsx`, `src/components/StarDefender.tsx`, `tests/starDefender.test.mjs`, `tests/responsive-layout.test.mjs` only if a rule must change (avoid changing rules unless the implementation requires it)
- Modify: `README.md`/`AGENTS.md` only after behavior is verified

- [ ] **Step 1:** Wire the hook into `App.tsx`; remove the old single-player `begin`/share flow from the game component or adapt it to the lobby/game-over panels; ensure the app still shows a clear "must run inside Free4Talk" state when opened standalone.
- [ ] **Step 2:** Run `pnpm test`, `pnpm lint`, `pnpm build`; fix errors. Keep the responsive test green without weakening it.
- [ ] **Step 3:** Run the production preview from the built output and smoke-load it; confirm no console errors and the standalone guard still works.
- [ ] **Step 4:** Commit `fix: wire multiplayer session into app shell`.

## Task 6: Two-client mock-parent harness and verification

**Files:**
- Create: `tests/harness/harness.html` (served at `http://localhost:6969/`, iframes the app from `http://localhost:3456/`)
- Create: `tests/harness/run-harness.mjs` or a browser-script driver (Playwright-free, using the browser tool or a static server + scripted checks)
- Modify: `package.json` only if a new test script is justified; otherwise document the commands

**Harness rules:**
- Serve the built app on `http://localhost:3456/` so the vendored client's dev parent origin is `http://localhost:6969`; serve the harness parent on `6969`. Do not modify the vendored library's origin logic.
- The parent simulates three participants: owner `p1` OWNER, guest `p2` GUEST, spectator `p3` GUEST. `ME` goes to each; `PARTICIPANT_LIST` is remote-only (owner sees p2/p3, guest sees p1/p3, spectator sees p1/p2); send READY; forward `MESSAGE` payloads by `to` with the real `from`.
- Scenario: guest joins lobby → READY → owner READY → START → both ships move and fire → assert one shared board (both scores advance, shared enemies), spectator HUD read-only and no controls, pause/resume via display mode, rematch/back-to-lobby, stale/duplicate/malformed message rejection, and host-lost when the owner stops responding.
- Use the built app (`pnpm build` + preview/static server on 3456), not dev source, and force a fresh server so stale assets cannot hide failures.

- [ ] **Step 1: Write the harness and the first scenario** (lobby → join/ready/start → shared board).
- [ ] **Step 2: Run it against the built app** → FAIL until the lobby/start path works.
- [ ] **Step 3: Extend** to spectator read-only, pause/resume, rematch/back to lobby, refresh/new id, stale/malformed messages, and host-lost.
- [ ] **Step 4: Run the full matrix** and fix failures at the layer they belong to (pure logic → session → hook → UI). Record the exact results.
- [ ] **Step 5:** If a real Free4Talk developer-mode room with two browser profiles is available, run the reviewer's exact scenario there; if not, state clearly that verification was the mock-parent harness plus gates, and do not claim a real-room pass.

## Task 7: Docs and resubmission note

**Files:**
- Modify: `AGENTS.md` (multiplayer architecture, authority/seat rules, test/verify commands)
- Modify: `docs/Integration-Protocol.md` (gameplay message protocol, bootstrap, snapshot/revision, lobby actions)
- Modify: `README.md`/`FREE4TALK.md` only if they describe the old single-player flow
- Create: the resubmission email text (do not send without explicit approval)

- [ ] **Step 1:** Update docs to match the implemented behavior and the verified test counts.
- [ ] **Step 2:** Draft the resubmission email with the same subject/required fields, a short note that the requested functionality is implemented, and how it was verified (lobby, shared two-player board, spectator read-only, harness/gate results). Keep the repo public, Pages enabled, and the app path unchanged.
- [ ] **Step 3:** Ask before sending; publication is not guaranteed and another review may follow.

## Execution

Native: the implementing agent works tasks 1-7 in order, running the listed commands after each task and committing only verified increments. Do not push unless asked. If the builder-check subagent returns new questions after this plan, fold only answerable ones into the affected task before implementing; do not stall the build on process questions.

## As-Built and Verification Ledger

As-built note: the implementation uses `src/multiplayer/roomController.ts` + `useMultiplayerRoom.ts` + `roomState.ts` (rather than the initially named `useMultiplayerSession.ts`) and the pure world `createLobby`/`applyAction`/`stepWorld`; behavior matches this plan.

Status: Tasks 1-6 implemented and verified; Task 7 docs/email drafted. `AGENTS.md` update was blocked by a protected-file approval prompt (not retried); `docs/multiplayer-architecture.md` carries the architecture/authority/testing/harness notes.

Verification:

- `pnpm test`: 29 pass / 0 fail (multiplayerWorld, roomState, session, responsive).
- `pnpm lint`: clean.
- `pnpm build`: success (254.91 kB JS / 5.31 kB CSS, gzip).
- Mock-parent harness: lobby/roster, guest join/ready, owner ready/start, both playing wave 1 with shared scores/lives, spectator SPECTATOR + only mute + no lobby actions, MINIMIZED pause/NORMAL resume, END ROUND back to the lobby with seat 2 cleared and rejoin. A driver helper bug was fixed (click result/element serialization); the app behavior was correct. Mock parent only; no real Free4Talk room pass claimed.
- Working tree: branch `feat/star-defender-multiplayer`; changes are uncommitted and not pushed (the protected `AGENTS.md` write was blocked; docs were added). Commit/push on request.