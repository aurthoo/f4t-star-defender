# Star Defender multiplayer — design

Date: 2026-12-29
Status: owner approved approach 1 (shared arena co-op) on 2026-12-29. Pending builder check before the implementation plan.

## 1. Intent

Free4Talk review: the app must be an interactive shared experience, not a standalone game. Add a lobby and a shared two-player round in the same arena, with other room participants able to follow. Keep the existing canvas, ship feel, and pure-logic testability.

## 2. Goals, non-goals, anti-goals

Goals:

- Lobby with the participant roster; a guest takes the open seat with JOIN; both players READY; the owner STARTS only when both seats are filled and both are ready.
- Two ships in one arena, shared enemies and bullets, per-player score and lives. A kill scores for the shooter. The round ends when one player is eliminated; the other wins (higher score wins if both are eliminated in the same tick; otherwise draw).
- Third and later room participants are read-only spectators: they see the board and result, have no controls, and cannot ready or start.
- Owner-authoritative session over Free4Talk TCP: one writer, explicit seats, epoch/revision snapshots, resync on join/refresh, pause and host-lost rules, no stale/duplicate application.
- Keep the existing pure-logic module and Node test runner; add tests for the new rules and the session.

Non-goals:

- More than two players in the arena. A third participant is a spectator, not a third seat.
- Chat, emotes, avatars, profile iframes, names beyond the platform ids.
- Accounts, a game server, a database, or shared state in localStorage/IndexedDB. The local best score remains a local preference, not shared game state.
- Turn-based, asynchronous, or cross-room play.
- Client-authoritative movement, firing, scoring, or round end.

Anti-goals (explicit failures):

- A new participant id filling an empty seat mid-game or inheriting a seat, board, or score.
- Peer-to-peer movement with no owner, or owner election/takeover.
- Applying stale, duplicate, out-of-order, or malformed snapshots.
- Re-enabling input or restarting a paused/over/spectator state from a NEW_GAME or snapshot message.
- Gating lobby/ready/start on the local user appearing in PARTICIPANT_LIST (production sends remote-only rosters).

## 3. Constraints

- Static Vite + React + TypeScript app on GitHub Pages; no app server. Free4Talk protocol via the vendored `public/free4talk.js` (`sendTcpMessage`, `free4talk:message` with `{ from, data }`).
- Free4Talk defines only OWNER and GUEST. There is no spectator role; spectators are an app-level decision.
- Assume exactly one OWNER per app session. If runtime discovery shows zero, multiple, or changing owners, fail closed with a clear state rather than choosing a writer.
- The app may be opened outside Free4Talk; keep the existing "must run inside Free4Talk" behavior.
- Keep the bundle dependency-light. Vendor a trimmed copy of the proven owner-authoritative session code from `/Users/hasib/Documents/Projects/free4talk/packages/multiplayer/src/session.ts` and the room bootstrap helpers from `room-generation.ts`; do not re-derive the envelope/revision/resync rules.
- Canvas is 460x640 CSS pixels with device-pixel-ratio scaling. Pointer coordinates are canvas-relative (0..WIDTH) on both clients, so the same action space applies to both ships.
- Pure game logic stays free of DOM, audio, and React; the component owns canvas, rAF, input, audio, and HUD/overlays.

## 4. Approaches considered

A. Shared arena co-op (picked). The room opener owns one world. Both players get a ship in the same arena, share enemies and bullets, and a kill scores for the shooter. The round ends on elimination. Lobby shows participants, guests take the open seat with JOIN, both players READY, owner START. Third participants watch read-only. The proven owner-authoritative session code is vendored and adapted (owner tick coalesces inputs, publishes on change and at a fixed cadence). Cost: core game module changes plus lobby/HUD/overlays; the most work of the three, but the only one that gives the interaction the review asks for.

B. Mirrored single-player runs. Both clients run their own copy and sync positions. Cheaper, but enemies and scoring are separate, so there is no shared combat and the review's "interact with each other" is not met. Rejected.

C. Split-screen playfields. Two independent fields side by side. Same lack of shared interaction, plus more UI and layout work. Rejected.

Why A: it reuses the existing ship/enemy/collision model instead of inventing a second game, makes both players' actions causally visible (kills, hits, waves), and gives the reviewer the exact scenario: two profiles join, ready, owner starts, both shots appear on one board, a third profile watches read-only.

## 5. How it will be built

### 5.1 Authority and sessions

- The OWNER is the only writer. Guests submit actions (JOIN, READY/UNREADY, INPUT, REMATCH, BACK_TO_LOBBY). The owner validates against the roster, seats, epoch, phase, and local preconditions, then applies the change and publishes a snapshot.
- The owner runs one simulation loop. Inputs are queued; the tick drains the queue, applies actions in arrival order, steps the world at 60 Hz, and publishes snapshots immediately on lobby/start/over/pause changes and at ~30 Hz while playing. This coalesces two players' input into one broadcast instead of one snapshot per input.
- A guest never simulates authoritative state. It renders the latest snapshot and sends its own input actions.
- No owner takeover. If the owner leaves, guests show host-lost/ended. A later OWNER is a new session with a fresh lobby, not a resume.
- If more than one OWNER is observed, the app shows a fail-closed "room has multiple hosts; unsupported" state and does not act.

### 5.2 Seats, lobby, and identity

- Seat 1 is the OWNER, fixed while the host is present. Seat 2 is the first GUEST who sends JOIN. Everyone else is a spectator.
- Seats are per round. A new id never fills an empty seat mid-game. Pausing keeps the seat and board; a replacement requires a new round. After a round, the owner can return to the lobby and clear seat 2 so a new guest can take it.
- A same-id return can reclaim a seat when the roster includes them and the other seats are valid; a new id is a new participant and must not inherit an old seat or score.
- `ME` is the only local identity. `PARTICIPANT_LIST` is remote-only in production; the local entry is synthesized from `ME` for roster and seat logic. Readiness, start, and "in room" are never gated on self appearing in the roster.
- Roster events are full snapshots; repeats and out-of-order delivery are tolerated. A seated player's departure is latched (pause, seat logically empty, no replacement). A stale roster must not resurrect them.
- The guest bootstrap is a correlated request/response: guest sends `{ kind, type: 'REQUEST', requestId, ownerId, guestId }` to the owner; the owner replies with the same ids plus the owner-generated `sessionId`; only then does the guest open a session and request a snapshot. A guest never invents a session id. Duplicate bootstrap responses are ignored when a guest session already exists; the existing session resyncs.

### 5.3 Messages, epochs, revisions

- All game/state/control messages use TCP. UDP is not used for authoritative data.
- Envelope (trimmed from the proven implementation): `{ protocolVersion: 1, sessionId, messageId, sequence, senderId, type, payload, sentAt }`. Types: `SESSION_ACTION`, `SESSION_SNAPSHOT`, `SESSION_SNAPSHOT_REQUEST`.
- Actions: `JOIN`, `READY`, `UNREADY`, `START`, `INPUT { left, right, pointerX }`, `REMATCH`, `BACK_TO_LOBBY`. The sender id is the envelope `senderId`, never a value inside the payload. INPUT is only valid for a seated, non-eliminated player in `playing`.
- Snapshot payload: `{ schemaVersion: 1, state }`, wrapped with `sessionId`, `revision`, `ownerId`. Epoch is 0 in the lobby and increments per round/lobby reset; revision is monotonic per epoch and increments for every published snapshot. Clients accept a higher epoch, or the same epoch with a higher revision; they ignore older/duplicate messages. An epoch change resets the world and re-reads seats/scores.
- The owner publishes a full, versioned, JSON-safe snapshot on every discrete change and at ~30 Hz while animating. Snapshots include the board/grid, per-player state, scores, phase, result, seats/ids, and the shared particle/star fields needed to render. Invalid snapshots (schema, dimensions, finite numbers, expected counts) are ignored and trigger a resync request; never partially apply.
- A new game increments the epoch and rebuilds the world; it never inherits an old revision, seat, or board.

### 5.4 Game rules (shared arena)

- Two ships, seat 1 and seat 2, each with 3 lives and a separate score. Both auto-fire at the existing rate; from wave 4 both get the existing triple shot.
- Shared enemy waves and shared enemy bullets. Enemy bullets travel down; players dodge. Each seat has its own fire cooldown and ship position.
- Player bullets carry the firing seat. A hit kills the enemy and adds `(5 - enemy.row) * 10` to that seat's score, with a kill effect at the enemy position.
- Touching an enemy destroys it and costs that seat a life. An enemy reaching the bottom line damages every seat whose ship is within reach (`enemy.w/2 + SHIP_WIDTH/2` of the enemy x), removes that enemy, and pushes all enemies up by 60, as the current single-player rules do.
- Clearing a wave adds 25 to each non-eliminated seat's score and spawns the next wave.
- A seat with 0 lives is eliminated. When one seat remains, that seat wins. If both are eliminated in the same tick, the higher score wins; equal scores are a draw.
- Round end sets `phase: 'over'` and a winner. Rematch returns to the lobby with both seats kept, scores/lives reset, readiness cleared, epoch incremented; BACK TO LOBBY returns to the lobby with seat 2 cleared, epoch incremented. Either way the lobby gate applies again.

### 5.5 UI and UX

- Lobby: title, roster (every participant with role, seat badge P1/P2/—, ready state, "you" badge), phase, and the next action. Guest with an open seat sees JOIN; seated players see READY/UNREADY; the owner sees START (disabled with the reason: waiting for seat 2, waiting for both ready, or already started); spectators see "Spectating — no controls". No controls for spectators.
- HUD: both scores and lives, wave, phase, and a local best line. The canvas draws two distinctly colored ships, bullets tagged by seat, shared enemies/effects, and a wave banner.
- Game over: both scores, winner/draw, local new-record marker, and owner-only REMATCH / BACK TO LOBBY. The non-owner sees the result and "Waiting for host". A NEW_GAME/snapshot must not re-enable input or restart a paused/over/spectator state.
- Pause: owner minimizes/hides the tab → pause the authoritative round and broadcast paused; resume on return to NORMAL only if seats/players are still valid. A guest minimizing does not pause by default. Pause freezes simulation and input and changes neither board nor score.
- Host lost: guests show "Host disconnected — round ended" and stop sending actions. No takeover.
- The app keeps the existing mute-on-minimize behavior and restores the pre-minimize mute preference.

### 5.6 Edge cases

- Guest joins after the round started: spectator; cannot take the seat. Host can end the round and return to the lobby to reseat.
- Seated guest leaves: pause, keep the seat logically empty, no replacement. Same id returns with a resync and the roster includes them → reclaim; otherwise host ends the round/lobby.
- Owner refreshes/reopens: new owner session, fresh lobby; guests reconnect via bootstrap and become spectators if a round is live.
- Duplicate/late bootstrap responses, stale snapshots, malformed snapshots, duplicate actions: ignore or resync, never partially apply.
- Owner leaves: no takeover; host-lost. Owner is the only writer.
- Both players eliminate simultaneously: higher score wins, else draw.
- One player disconnects and returns with a new id: new participant, spectator; seat stays empty until the host ends the round.

## 7. Test matrix

Unit (Node, pure logic and protocol):

- JOIN assigns seat 2 only in the lobby; a second guest is a spectator; a new id cannot fill a seat mid-game.
- READY/UNREADY only for seated players; START only by the owner, only with both seats filled and both ready; START in the wrong phase is rejected.
- Two ships fire and share enemies; a kill scores the firing seat only; both scores update independently.
- Touch/enemy-bottom damage applies to the correct seat(s); elimination and winner/draw rules, including simultaneous elimination.
- Wave clear bonus per seat; next wave spawn; epoch increments on rematch/lobby reset; revision increments per snapshot.
- Stale/duplicate/out-of-order actions and snapshots ignored; malformed snapshot rejected without partial apply; resync request/response.
- Bootstrap request/response correlation; duplicate response ignored; guest never invents a session id.
- Role guard: spectator input/ready/start rejected.

Mock two-client (real app code, fake parent):

- Owner starts; guest joins/ready; both shots appear on one shared board; scores converge; third participant is read-only and cannot act; pause/resume; refresh/new id; rematch; host leave.

Browser/manual:

- Built app served from the final subpath; two client profiles in one Free4Talk room in developer mode; reviewer's exact scenario; small phone and desktop; minimize/restore; reload; host leave.

## 8. Publishing

After verification: keep the repo public and GitHub Pages enabled, keep the app path unchanged, resubmit by email to `free4talk.help@gmail.com` with the same subject and required fields, adding a short note that the requested functionality is implemented and how it was verified (lobby, two-player shared board, spectator read-only, two-client and build/test results). Publication is not guaranteed; be ready for another review.

## 9. Calls made by the builder (not owner)

- Both players READY, including the owner; owner STARTS.
- Elimination ends the round; simultaneous elimination compares score, then draw.
- Wave-clear bonus 25 per non-eliminated player.
- Snapshot cadence 30 Hz while playing, immediate on phase changes; owner tick 60 Hz.
- File layout: `src/net/` for the trimmed session/transport/protocol, `src/utils/starDefender.ts` refactored to the shared world, `src/multiplayer/` for the React hook and lobby/overlays. Exact names can be adjusted without changing behavior.

## 10. Left to the builder

Implement the above with failing-first tests, run `pnpm test`, `pnpm lint`, and `pnpm build`; verify the two-client mock scenario and, where available, real developer mode with two profiles; update `AGENTS.md`/`docs` only where they describe behavior that changes; prepare the resubmission note. Report what ran and what remains.