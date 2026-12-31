# Star Defender Multiplayer - Architecture and Verification

> Note: `AGENTS.md` still describes the older single-player layout. This document is the authoritative architecture note for the implemented multiplayer version; it can be folded into `AGENTS.md` when a file update is approved.

## Overview

Star Defender is a React + TypeScript + Vite External App for Free4Talk rooms. It is lobby-based and owner-authoritative: the host opens a lobby, up to two participants take seats (seat 1 = host, seat 2 = guest), and every other participant watches read-only. The ship auto-fires; the player moves it with the mouse, touch, or arrow keys / A-D. There are 3 lives, endless waves, escalating enemy speed and fire rate, and a persistent local best score.

The old single-player-only flow is gone. The app requires a Free4Talk room; opened standalone it shows a clear room-required/connecting state instead of pretending to be a solo game.

## Development Commands

| Command        | Description                                       |
| -------------- | ------------------------------------------------- |
| `pnpm dev`     | Start development server at http://localhost:5173 |
| `pnpm build`   | Build production bundle (`tsc -b && vite build`)  |
| `pnpm preview` | Preview production build                          |
| `pnpm lint`    | Run ESLint                                        |
| `pnpm test`    | Run unit tests (`node --test tests/*.test.mjs`)    |

Last full gate run: 29 tests pass / 0 fail, ESLint clean, `tsc -b` + Vite build succeed.

### Mock-parent harness

`tests/harness/harness.html` runs the built app in three iframes (owner p1, guest p2, spectator p3) under a mock Free4Talk parent on `http://localhost:6969`. The app must be served on `http://localhost:3456` so the vendored client's parent origin is 6969. Build first, then serve the built output on 3456 and the static harness on 6969, and drive the lobby/join/ready/start/pause/end-round scenario with the browser tool or a Playwright-free CDP driver. See `tests/harness/README.md` for the exact steps and observed results. Do not modify `public/free4talk.js` or its origin logic.

## Architecture

### Shared two-seat world (`src/utils/starDefender.ts`, pure)

No DOM, no audio, no React. Constants: `WIDTH` (460), `HEIGHT` (640), `SHIP_WIDTH` (34), `SHIP_HEIGHT` (30), `SHIP_Y` (566), `START_LIVES` (3), `WAVE_CLEAR_BONUS` (25), `ENEMY_COLORS`.

Types: `Seat` ("1" | "2"), `Phase` ("lobby" | "playing" | "paused" | "over"), `Ship`, `PlayerState` (id, seat, lives, score, ready, eliminated, ship), `WorldState` (schemaVersion 1, epoch, ownerId, phase, players by seat, enemies, bullets, enemyBullets, particles, stars, wave, waveT, shake, flash, fireCd per seat, inputs per seat, winner, banner), `GameAction` (JOIN, READY, UNREADY, START, INPUT, PAUSE, RESUME, REMATCH, BACK_TO_LOBBY), `WorldEvent`, `StepResult`.

- `createLobby(ownerId, epoch = 0)`: owner seated in seat 1, seat 2 empty, phase lobby.
- `applyAction(state, action, senderId)`: pure; returns the same reference for invalid/no-op actions. JOIN: the owner cannot take seat 2; a guest takes seat 2 only in the lobby while it is empty, otherwise is a spectator (late join mid-game is ignored for seating). READY/UNREADY apply to seated players. START is owner-only and requires both seats filled and both ready (lobby -> playing). INPUT updates `inputs[seat]` only while that seat is seated and the phase is playing. PAUSE/RESUME are owner-only (paused/playing with both seats present; the room layer additionally checks that all participants are present via `canResume`). REMATCH is owner-only in the over phase, keeps seats, resets scores/lives/ready/wave, and increments the epoch. BACK_TO_LOBBY is owner-only, clears seat 2, and returns to the lobby (seat 1 remains). Invalid/out-of-turn actions return the original state reference.
- `stepWorld(state, dt)`: 60 Hz frame-unit dt; consumes inputs, moves both ships, shared auto-fire, enemies, bullets, collisions, per-seat fire cooldowns, lives/scores, wave clear, and elimination/winner rules. A bullet hit scores the firing seat and costs the touched ship a life; enemy contact costs that ship a life. Simultaneous elimination compares scores, then draws. Wave-clear bonus goes to non-eliminated seats and advances the wave. Lobby/paused/over decorative updates still run. It is non-mutating and returns events for sound/feedback. An identical INPUT returns the same state reference.
- Helpers: `enemySpeed`, `enemyFireGap`, `medalFor`.

### Room/session (`src/net`, `src/multiplayer`)

- `src/net/protocol.ts`: v1 protocol. `PROTOCOL_VERSION` 1, `STATE_SCHEMA_VERSION` 1, `BOOTSTRAP_KIND` "STAR_DEFENDER_ROOM_BOOTSTRAP_V1". `GameEnvelope` (protocolVersion, sessionId, messageId, per-sender sequence, senderId, type, payload, sentAt); `SnapshotEnvelope` adds revision/ownerId; `GameSnapshotPayload` (schemaVersion, state); `SnapshotRequestPayload` (knownRevision); bootstrap request/response (requestId/ownerId/guestId/sessionId). Strict guards: `isWorldState`, `isGameAction`, `isBootstrapRequest/Response`, `parseBootstrapResponse`, `parseSnapshotEnvelope`, `createRoomSessionId`.
- `src/net/session.ts`: `createMultiplayerSession` owner-authoritative. The owner queues actions; `tick()` drains them in order, steps, publishes immediately on phase changes and at `publishIntervalMs` (30 ms), and broadcasts to all. Guests dispatch `SESSION_ACTION`, request snapshots with bounded retries, and ignore stale/duplicate per-sender sequences, non-owner snapshots, and malformed payloads; they resync on a missed/invalid snapshot. Options: transport, localPlayerId, isOwner, initialSnapshot, step, recipients, now, publishIntervalMs, isAuthorizedParticipant, onDiagnostic.
- `src/net/free4talkTransport.ts`: adapts `window.Free4Talk().sendTcpMessage(to, data)` and the `free4talk:message` CustomEvent (`{ from, data }`) into a `GameTransport`; validates `from`, ignores non-objects, and sends TCP only (UDP is not used for authoritative data).
- `src/multiplayer/roomController.ts`: owns the Free4Talk client/room lifecycle. Handles `ME`/`PARTICIPANT_LIST`/`DISPLAY_MODE`/`READY` and `free4talk:message`; synthesizes the local participant into the roster. The owner creates an owner session; a guest bootstraps (request/response correlation) and requests a snapshot. Runs the owner 60 Hz tick with 30 Hz publishing. Pauses on MINIMIZED and on a seat departure while playing; resumes on NORMAL only when both seats and participants are valid (`canResume`); latches host-lost when the owner disappears from the roster; uses a 5 s bootstrap interval and a 10 s stale-snapshot resync. Exposes `RoomState` (`snapshot`, `status`, `localId`, `localSeat`, `isOwner`, `synchronized`, `roster`, `displayMode`, `error`) and `sendAction`. Status precedence: error > host-lost > connecting (not ready/not synchronized) > phase.
- `src/multiplayer/roomState.ts`: pure helpers `rosterWithLocal` (prepend local, drop duplicate), `localSeat` (seat 1/2 by player id, else null), `canResume` (paused, both seats present, neither eliminated, local id present in participants), `phaseOf`, `isSeated`.
- `src/multiplayer/useMultiplayerRoom.ts`: React binding via `useSyncExternalStore`; creates/disposes the controller once, surfaces startup errors, and returns `MultiplayerRoom` (RoomState + `sendAction`).
- `src/App.tsx` calls `useMultiplayerRoom` and renders `<StarDefender room={room} />`.

### UI (`src/components/StarDefender.tsx`, `src/App.css`)

- Lobby: roster with role/seat/ready/YOU badges, open-seat guidance, JOIN SEAT (a guest when the lobby has an open seat), READY/UNREADY, START GAME (owner; disabled until both are ready), and owner-only waiting text. A participant who cannot take the open seat sees "Spectating".
- HUD: P1/P2 cards with scores/lives, WAVE, local YOU badges, a SPECTATOR badge when not seated and not in the lobby, and the mute control.
- Overlays: connecting/error/standalone guard, lobby, pause (owner RESUME/END ROUND; others "waiting for the host"), game over (both scores, winner/draw, local NEW RECORD/best, owner REMATCH/BACK TO LOBBY, non-owner "waiting for the host"), and host-lost. Spectators get no input/action buttons; the pure layer rejects their actions anyway.
- Canvas stays 460x640 (`width={WIDTH} height={HEIGHT}`) with two ships, owner-tagged bullet colors, shared enemies/effects, and a wave banner. The `.wrap`/overlay responsive rules are intact; the test asserts the 460x640 aspect and the clamp layout.

## Authority and Seat Rules (invariant)

- One OWNER is the only writer; no election/takeover. If multiple owners are observed, fail closed. Third+ participants are app-level spectators.
- Seat 2 is filled only by a JOIN in the lobby while empty; a late JOIN mid-game is a spectator. The owner cannot take seat 2. Only a host BACK_TO_LOBBY clears seat 2; REMATCH keeps seats.
- Spectator INPUT/READY/START/PAUSE/RESUME/REMATCH/BACK_TO_LOBBY is rejected by the pure layer and the UI exposes no controls to them.
- Host loss latches; no takeover. MINIMIZED pauses; NORMAL resumes only with both seats and all participants present (`canResume`), otherwise it stays paused/host-lost.
- No shared game state in localStorage/IndexedDB; the local best is a local preference only.

## Project Structure

```
f4t-star-defender/
├── src/
│   ├── App.tsx                  # Root: useMultiplayerRoom -> StarDefender
│   ├── main.tsx                 # React root
│   ├── components/
│   │   └── StarDefender.tsx    # Lobby/HUD/overlays/canvas (multiplayer)
│   ├── multiplayer/
│   │   ├── roomController.ts   # Room lifecycle, sessions, pause/resume, host-lost
│   │   ├── roomState.ts        # Pure roster/seat/resume helpers
│   │   ├── useMultiplayerRoom.ts # React binding / external store
│   │   └── free4TalkTypes.ts   # Participant/display-mode types
│   ├── net/
│   │   ├── protocol.ts         # Envelopes, bootstrap, strict parsers
│   │   ├── session.ts          # Owner-authoritative session/tick/resync
│   │   └── free4talkTransport.ts
│   ├── store/
│   │   └── gameStore.ts        # Local best/mute only
│   ├── utils/
│   │   └── starDefender.ts     # Pure two-seat world
│   └── ...
├── public/
│   ├── free4talk.js           # Vendored Free4Talk client (do not modify)
│   ├── icon.png               # 48x48 app icon
│   ├── favicon.svg
│   └── icons.svg
├── tests/
│   ├── harness/harness.html   # Mock parent: owner/guest/spectator iframes
│   ├── multiplayerWorld.test.mjs
│   ├── roomState.test.mjs
│   ├── session.test.mjs
│   └── responsive-layout.test.mjs
├── vite.config.ts
├── eslint.config.js
├── tsconfig*.json
└── package.json
```

There is no `src/assets/` or `public/assets/` directory; the Free4Talk library is `public/free4talk.js`, loaded by `index.html`. The old `src/store/free4talkStore.ts` and `tests/free4talkStore.test.mjs` were removed; Free4Talk shared state is owned by `roomController.ts`.

## Free4Talk Integration

### Initialization

```typescript
const free4Talk = window.Free4Talk();
// After setting up event listeners:
free4Talk.sendReady();
```

The library is vendored at `public/free4talk.js` and loaded by `index.html`.

### Event Handling

Listen for these CustomEvents on `window`:

| Event                        | Detail                                    | Description                      |
| ---------------------------- | ----------------------------------------- | -------------------------------- |
| `free4talk:me`               | `{ from, data: { id, role } }`            | Current participant info         |
| `free4talk:participant-list` | `{ from, data: [{ id, role }] }`          | Updated participant list         |
| `free4talk:display-mode`     | `{ from, data: 'NORMAL' \| 'MINIMIZED' }` | Display mode change              |
| `free4talk:ready`            | `{ from, data }`                          | Initialization complete          |
| `free4talk:message`          | `{ from, data: unknown }`                 | Relayed room protocol payload    |

The room controller consumes `free4talk:message` as its transport: it forwards TCP envelopes to the owner/guest sessions and replies over TCP. The app does not use UDP for authoritative data.

### Display Mode Handling

When display mode is `MINIMIZED`, the owner's round is paused and all audio is muted. On `NORMAL`, the round resumes only when both seats and all participants are valid (`canResume`); otherwise it stays paused/host-lost. The pre-minimize mute preference is restored rather than blindly unmuting. This logic lives in `roomController.ts`; the mute button toggles the same `muted` store value in `gameStore`.

### Free4Talk API

`public/free4talk.js` exposes `window.Free4Talk()` with:

| Function                    | Description                          |
| --------------------------- | ------------------------------------ |
| `sendReady()`               | Signal initialization complete       |
| `sendMessage(to, data, options?)` | Send a message to participants |
| `sendTcpMessage(to, data)`  | Send a TCP-reliable message          |
| `sendUdpMessage(to, data)`  | Send a UDP-best-effort message       |

The app uses `sendTcpMessage` for the room protocol and does not modify the library or its protocol.

## Testing

### Local Tests

`pnpm test` runs the Node test runner over `tests/*.test.mjs` (29 tests, 0 failures as of the last full run):

- `tests/multiplayerWorld.test.mjs` — pure world: lobby shape, START gates/seat assignment, late join spectator, spectator action rejection, input isolation, per-seat scoring, life costs, elimination/winner/draw, wave-clear bonus, REMATCH/BACK_TO_LOBBY epoch and seat/score reset, non-mutation and identical-INPUT reference.
- `tests/roomState.test.mjs` — roster synthesis, local seat derivation, `canResume`, phase/isSeated.
- `tests/session.test.mjs` — bootstrap correlation, guest snapshot sync, input coalescing, stale/malformed/non-owner rejection, pause/resume authorization.
- `tests/responsive-layout.test.mjs` — overlay scaling to the 460x640 canvas and the `.wrap` clamp/aspect contract.

Run a single file with `node --test tests/multiplayerWorld.test.mjs` (etc.).

### Mock-Parent Harness

See `tests/harness/README.md` for the servers, scenario, driver, and exact results. The harness is a mock parent (three iframes), not a real Free4Talk room; a real-room pass is not claimed.

### Manual Checklist (multiplayer)

- [ ] Open the app inside a Free4Talk room (developer mode); standalone shows the room-required/connecting state
- [ ] Owner sees the lobby with P1 HOST YOU; guest/spectator see the roster and an open seat (or "Spectating" when full)
- [ ] Guest JOIN SEAT -> P2 YOU; READY; owner READY; START GAME enabled; both PLAYING WAVE 1 with shared scores/lives
- [ ] Spectator sees SPECTATOR, the same wave/scores, and only mute (no JOIN/READY/START/input)
- [ ] Pause via MINIMIZED: owner/guest see PAUSED; NORMAL resumes with valid seats; a mid-round seat departure pauses and auto-resumes when refilled; owner departure latches host-lost (no takeover)
- [ ] Owner END ROUND / game over: REMATCH keeps seats and resets scores; BACK TO LOBBY clears seat 2; non-owner sees "waiting for the host"
- [ ] Reload: lobby/best/mute restore; the local best persists while shared state does not
- [ ] Share score / messages (if used); profile iframes render for each roster participant
- [ ] `pnpm test`, `pnpm lint`, `pnpm build` green

## Publishing

Send the resubmission to `free4talk.help@gmail.com` using the draft in `docs/resubmission-email.md` (same subject/required fields; the feature set is the lobby, shared two-player arena, read-only spectators, pause/resume, and host-loss handling). Publication is not guaranteed and another review may follow.

The GitHub remote is `https://github.com/aurthoo/f4t-star-defender.git` (public, Pages enabled); the app path is `/`.

## License

MIT License - feel free to use this code for your own Free4Talk External App.