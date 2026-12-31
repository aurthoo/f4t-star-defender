# Integration Protocol - Star Defender Free4Talk App

This document explains how External Apps communicate with Free4Talk using postMessage, handle participants, and handle display mode. Star Defender listens to the five CustomEvents on `window`, renders participant name/avatar profile iframes in the lobby roster, and uses TCP for its owner-authoritative room protocol (bootstrap, snapshots, and actions); the parent app only relays MESSAGE payloads.

## 1. Initialize Free4Talk

```javascript
// In your app's initialization code (src/App.tsx)
const free4Talk = window.Free4Talk();

// After setting up event listeners:
setTimeout(() => {
  free4Talk.sendReady();
}, 1000);
```

The app caches the client in a ref so the Strict Mode replay does not create a second instance. The library is vendored at `public/free4talk.js` and loaded by `index.html`.

## 2. Receive Initial Information

Free4Talk sends initial data in this order:

1. **`ME`** - Current participant `{ id, role }`
2. **`PARTICIPANT_LIST`** - Array of `{ id, role }`
3. **`DISPLAY_MODE`** - `'NORMAL'` or `'MINIMIZED'`
4. **`READY`** - Initialization complete

## 3. Handle Events

The following CustomEvents are dispatched on `window`:

| Event                        | Detail                                    | Description                      |
| ---------------------------- | ----------------------------------------- | -------------------------------- |
| `free4talk:me`               | `{ from, data: { id, role } }`            | Current participant info         |
| `free4talk:participant-list` | `{ from, data: [{ id, role }] }`          | Updated participant list         |
| `free4talk:display-mode`     | `{ from, data: 'NORMAL' \| 'MINIMIZED' }` | Display mode change              |
| `free4talk:ready`            | `{ from, data }`                          | Initialization complete          |
| `free4talk:message`          | `{ from, data: string }`                  | Message from another participant |

### Example Event Handlers

```javascript
// Current participant info
window.addEventListener("free4talk:me", (event) => {
  const { from, data: me } = event.detail;
  console.info("FROM", from, "me", me);
});

// Updated participant list
window.addEventListener("free4talk:participant-list", (event) => {
  const { from, data: participantList } = event.detail;
  console.info("FROM", from, "participantList", participantList);
});

// Display mode change
window.addEventListener("free4talk:display-mode", (event) => {
  const { from, data: displayMode } = event.detail;
  console.info("FROM", from, "display-mode", displayMode);
  // App.tsx also writes these to the stores:
  // useFree4TalkStore.getState().setDisplayMode(displayMode);
  // useGameStore.getState().setMuted(displayMode === "MINIMIZED");
});

// Initialization complete
window.addEventListener("free4talk:ready", (event) => {
  console.info("FREE4TALK READY", event.detail);
});

// Message from another participant
window.addEventListener("free4talk:message", (event) => {
  const { from, data: message } = event.detail;
  console.info("MESSAGE from", from, ":", message);
});
```

## 4. Send Messages

### Send a Message

```javascript
free4Talk.sendMessage("participant-id", "Hello!");
```

There is no `window.antFree4Talk` export in this app; use the object returned by `window.Free4Talk()`.

### Send TCP Message (Reliable)

```javascript
free4Talk.sendTcpMessage("participant-id", "Important data");
```

### Send UDP Message (Best-Effort, Real-Time)

```javascript
free4Talk.sendUdpMessage("participant-id", "Real-time data");
```

Star Defender sends its room protocol over TCP (bootstrap, snapshots, and actions); incoming `free4talk:message` events carry those envelopes, and the app replies with TCP. UDP is unused for authoritative data.

## 5. Display Participant Profiles

Star Defender renders a name iframe and an avatar iframe for every participant in the lobby roster, using the participant ID from `PARTICIPANT_LIST`. The profile content comes from Free4Talk; the app does not collect or store names or avatars. The participant list is still stored in the in-memory `free4talkStore` for diagnostics/logging. Use the profile iframe URLs from the Integration Guide directly in the app, not a `window.antFree4Talk` export (it does not exist here).

## 6. Display Mode Handling

When `DISPLAY_MODE` is `MINIMIZED`, the app must mute all audio. On `NORMAL` it restores the mute preference that was active before the minimize, rather than blindly unmuting:

```javascript
const mutedBeforeMinimizeRef = useRef(false);
const hasMinimizedRef = useRef(false);

const onDisplayMode = (event: Event) => {
  const { from, data: displayMode } = event.detail;
  useFree4TalkStore.getState().setDisplayMode(displayMode);

  if (displayMode === "MINIMIZED") {
    mutedBeforeMinimizeRef.current = useGameStore.getState().muted;
    hasMinimizedRef.current = true;
    useGameStore.getState().setMuted(true);
  } else if (hasMinimizedRef.current) {
    useGameStore.getState().setMuted(mutedBeforeMinimizeRef.current);
    hasMinimizedRef.current = false;
  }

  console.info("FROM", from, "display-mode", displayMode);
};
```

`App.tsx` implements this inline. The game's mute button toggles the same `muted` store value.

## 7. Full Integration Example

```javascript
import { useEffect, useRef } from "react";
import { useFree4TalkStore } from "./store/free4talkStore";
import { useGameStore } from "./store/gameStore";

function Free4TalkIntegration() {
  const free4TalkRef = useRef<ReturnType<typeof window.Free4Talk> | null>(null);
  const mutedBeforeMinimizeRef = useRef(false);
  const hasMinimizedRef = useRef(false);

  useEffect(() => {
    const free4Talk =
      free4TalkRef.current ?? (free4TalkRef.current = window.Free4Talk());

    const onMe = (event: Event) => {
      const { from, data: me } = (event as CustomEvent<{ from: string; data: { id: string; role: string } }>).detail;
      useFree4TalkStore.getState().setMe(me);
      console.info("ME", me);
    };

    const onParticipantList = (event: Event) => {
      const { from, data: participantList } = (
        event as CustomEvent<{ from: string; data: { id: string; role: string }[] }>
      ).detail;
      useFree4TalkStore.getState().setParticipantList(participantList);
      console.info("PARTICIPANT_LIST", participantList);
    };

    const onDisplayMode = (event: Event) => {
      const { from, data: displayMode } = (
        event as CustomEvent<{ from: string; data: "NORMAL" | "MINIMIZED" }>
      ).detail;
      useFree4TalkStore.getState().setDisplayMode(displayMode);

      if (displayMode === "MINIMIZED") {
        mutedBeforeMinimizeRef.current = useGameStore.getState().muted;
        hasMinimizedRef.current = true;
        useGameStore.getState().setMuted(true);
      } else if (hasMinimizedRef.current) {
        useGameStore.getState().setMuted(mutedBeforeMinimizeRef.current);
        hasMinimizedRef.current = false;
      }

      console.info("FROM", from, "display-mode", displayMode);
    };

    const onReady = (event: Event) => {
      console.info("FREE4TALK READY", event.detail);
    };

    const onMessage = (event: Event) => {
      const { from, data: message } = (
        event as CustomEvent<{ from: string; data: string }>
      ).detail;
      console.info("MESSAGE from", from, ":", message);
    };

    window.addEventListener("free4talk:me", onMe);
    window.addEventListener("free4talk:participant-list", onParticipantList);
    window.addEventListener("free4talk:display-mode", onDisplayMode);
    window.addEventListener("free4talk:ready", onReady);
    window.addEventListener("free4talk:message", onMessage);

    const timeoutId = setTimeout(() => {
      free4Talk.sendReady();
    }, 1000);

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("free4talk:me", onMe);
      window.removeEventListener("free4talk:participant-list", onParticipantList);
      window.removeEventListener("free4talk:display-mode", onDisplayMode);
      window.removeEventListener("free4talk:ready", onReady);
      window.removeEventListener("free4talk:message", onMessage);
    };
  }, []);

  return null;
}

export default Free4TalkIntegration;
```

## 8. Direct API Usage

`window.Free4Talk()` returns an object with these functions:

| Function                       | Description                                   |
| ------------------------------ | --------------------------------------------- |
| `sendReady()`                  | Signal initialization complete                 |
| `sendMessage(to, data, options?)` | Send a message to participants             |
| `sendTcpMessage(to, data)`     | Send a TCP-reliable message                    |
| `sendUdpMessage(to, data)`     | Send a UDP-best-effort message                 |

`to` is one participant id or ids joined by `|`. Trust the message's `from`, never a sender id inside the payload. There is no `window.antFree4Talk` export.

## 9. Message Protocol Details

### Message Object Structure

```javascript
{
  cmd: "MESSAGE",           // Message command
  protocol: "TCP" | "UDP",  // Protocol type
  to: "participant-id",     // Target participant ID (or "id1|id2" for multiple)
  data: "message content"   // Message data string
}
```

### Sending Messages

```javascript
// TCP (reliable)
free4Talk.sendTcpMessage("participant-id", "Important data");

// UDP (best-effort, real-time)
free4Talk.sendUdpMessage("participant-id", "Real-time data");

// Direct API
free4Talk.sendMessage("participant-id", "Hello!", { protocol: "TCP" });
free4Talk.sendMessage("participant-id", "Hello!", { protocol: "UDP" });
```

## 10. Best Practices

- Always validate `event.origin` before processing messages (the vendored library handles this)
- Handle all five event types: `free4talk:me`, `free4talk:participant-list`, `free4talk:display-mode`, `free4talk:ready`, `free4talk:message`
- Mute audio when display mode is MINIMIZED and restore the pre-minimize preference on NORMAL
- Use TCP for important data, UDP for real-time time-sensitive data
- Participant IDs are temporary - subscribe to `free4talk:participant-list` for updates
- Keep UI responsive during message handling
- Do not rely on `window.antFree4Talk`; it is not exported by this app

## 11. Star Defender Room Protocol (TCP)

Star Defender's multiplayer is owner-authoritative and uses only TCP messages through the vendored client. The parent app relays `free4talk:message` payloads; it does not interpret them.

### Bootstrap

Guest -> owner (TCP):
```js
{
  kind: "STAR_DEFENDER_ROOM_BOOTSTRAP_V1",
  type: "REQUEST",
  requestId: "<uuid>",
  ownerId: "<owner participant id>",
  guestId: "<guest participant id>"
}
```
Owner -> guest (TCP):
```js
{
  kind: "STAR_DEFENDER_ROOM_BOOTSTRAP_V1",
  type: "RESPONSE",
  requestId: "<same request id>",
  ownerId: "<owner participant id>",
  guestId: "<guest participant id>",
  sessionId: "star-defender:<ownerId>:<uuid>"
}
```
The guest requests a snapshot after the response; mismatched request/owner/guest ids are ignored.

### Envelopes

After bootstrap, messages are envelopes:
```js
{
  protocolVersion: 1,
  sessionId: "star-defender:<ownerId>:<uuid>",
  messageId: "<senderId>:<sequence>",
  sequence: <per-sender monotonic int>,
  senderId: "<participantId>",
  type: "SESSION_SNAPSHOT" | "SESSION_ACTION" | "SESSION_SNAPSHOT_REQUEST",
  payload: <see below>,
  sentAt: <epoch ms>,
  revision: <number>,        // snapshots only
  ownerId: "<owner id>"      // snapshots only
}
```
- `SESSION_SNAPSHOT` payload: `{ schemaVersion: 1, state: WorldState }` (`GameSnapshotPayload`).
- `SESSION_ACTION` payload: a `GameAction` (`JOIN`, `READY`, `UNREADY`, `START`, `INPUT` with `{left,right,pointerX}`, `PAUSE`, `RESUME`, `REMATCH`, `BACK_TO_LOBBY`).
- `SESSION_SNAPSHOT_REQUEST` payload: `{ knownRevision: <number> }`.

The owner is the only snapshot sender. Receivers reject snapshots with a lower/duplicate per-sender sequence, a non-owner `senderId`, a malformed state, or a stale revision; they request a fresh snapshot instead of applying partial state. Per-sender sequences and the owner session/epoch prevent cross-room or old-session applies. Actions are validated by the pure world layer; the owner ignores actions from non-participants/spectators and applies only valid seat/phase transitions.

### Lobby actions

| Action | Sender | Rule |
| --- | --- | --- |
| `JOIN` | guest | Seat 2 only in the lobby while empty; otherwise a spectator (a late join mid-game is ignored for seating) |
| `READY` / `UNREADY` | seated | Lobby/playing readiness |
| `START` | owner | Both seats filled and both ready; lobby -> playing |
| `INPUT` | seated | Updates that seat's input while playing |
| `PAUSE` | owner | Playing -> paused (also on MINIMIZED or a seat departure) |
| `RESUME` | owner | Paused -> playing only when both seats and all participants are valid (`canResume`) |
| `REMATCH` | owner | Over -> keeps seats, resets scores/lives/ready/wave, increments epoch |
| `BACK_TO_LOBBY` | owner | Clears seat 2 and returns to the lobby (seat 1 remains) |

Spectator actions are rejected; the UI exposes no controls to them.

### Publishing and resync

The owner ticks at 60 Hz and publishes snapshots at 30 Hz (immediately on phase/epoch changes). Guests apply snapshots, ignore stale/duplicate ones, and request a fresh snapshot after a missed/invalid snapshot. A guest that no longer sees the owner in `PARTICIPANT_LIST` latches `host-lost` (no takeover). MINIMIZED pauses the owner; NORMAL resumes only with both seats and participants present.

Authoritative implementation/tests: `src/net/protocol.ts`, `src/net/session.ts`, `src/multiplayer/roomController.ts`, `src/utils/starDefender.ts`, and `tests/session.test.mjs` / `tests/multiplayerWorld.test.mjs`.