# Mock-parent harness

This harness runs the built Star Defender app in three iframes under a mock Free4Talk parent, so the multiplayer lobby/session/UI can be exercised without a real Free4Talk room.

## Layout

- Parent: `tests/harness/harness.html`, served at `http://localhost:6969/`.
- App: the built app served at `http://localhost:3456/` (the vendored client's parent origin for this host is 6969; do not modify `public/free4talk.js` or its origin logic).
- Participants: owner `p1` (OWNER), guest `p2` (GUEST), spectator `p3` (GUEST). The parent sends each iframe its `ME`, the remote-only `PARTICIPANT_LIST`, `DISPLAY_MODE`, and `READY`; it forwards `MESSAGE` payloads by `to` with the real `from`.

## Serve

From the repo root (`/Users/hasib/Documents/Projects/f4t-star-defender`):

```bash
pnpm build
npx vite preview --port 3456 --strictPort
# in a second terminal:
python3 -m http.server 6969 --directory tests/harness
```

Open `http://localhost:6969/harness.html` in the browser. (Any static server on 6969 works; the app must be on 3456.)

## Scenario

Use a Playwright-free browser/CDP driver (the Hermes browser tool works; a plain browser with devtools works too):

1. Wait for all three frames to reach the lobby (owner P1 HOST YOU; guest P2 with an open seat; spectator P3 with an open seat before the guest joins).
2. Guest: click JOIN SEAT, then READY. The guest becomes P2 YOU; the spectator should switch to "Spectating" (no open seat).
3. Owner: click READY, then START GAME (enabled once both are ready).
4. Wait ~3 s. Assert:
   - owner and guest both show PLAYING / WAVE 1 / their score and 3 hearts;
   - the guest is P2 · YOU and the owner is P1 · YOU;
   - the spectator shows PLAYING / WAVE 1 / SPECTATOR and only the mute button (no JOIN/READY/START/END ROUND/input).
5. Pause: send `DISPLAY_MODE` MINIMIZED to the owner (or click the owner's pause control). Assert owner and guest show PAUSED; send NORMAL and assert both return to PLAYING.
6. End round: from the owner's pause overlay click END ROUND. Assert everyone is back in the lobby, seat 2 is cleared (P2 shows "—"), and the guest/spectator can rejoin the open seat.
7. Optional: mid-game late join stays a spectator (the pure logic covers it; the UI has no lobby controls during play); stale/malformed/non-owner snapshots are covered by `tests/session.test.mjs`.

## Driver notes

The browser tool's `cdp` helper evaluates in the top frame; use `Page.createIsolatedWorld` per frame plus `Runtime.evaluate` to read/click inside each iframe. A click helper should return "clicked"/"missing" from an IIFE (element handles do not serialize by value). The harness re-sends ME/PARTICIPANT_LIST/DISPLAY_MODE/READY when an app sends READY and forwards MESSAGE payloads with `cmd`/`protocol`; these are harness-only fixes so the apps are ready before their listeners mount.

## Observed results (last full run)

All checks passed:

- owner lobby with roster and START GAME;
- guest joins as P2, sees READY, no JOIN SEAT;
- spectator switches to Spectating with no JOIN/READY once the seat fills;
- owner READY + START GAME; both owner and guest PLAYING WAVE 1 with `0 · ❤❤❤` and shared scores;
- spectator PLAYING / SPECTATOR with only the mute button and no lobby actions;
- MINIMIZED pauses owner and guest; NORMAL resumes both;
- owner END ROUND returns everyone to the lobby, clears seat 2, and the guest/spectator can rejoin.

An earlier driver run had harness bugs (a click helper that returned "no-button" after successfully clicking, and an element-handle check that could not serialize by value), not app failures; the corrected driver passes the checks above. This is a mock parent, not a real Free4Talk room; a real-room pass is not claimed.