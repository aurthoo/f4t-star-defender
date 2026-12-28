# Integration Protocol - Star Defender Free4Talk App

This document explains how External Apps communicate with Free4Talk using postMessage, handle participants, and handle display mode. Star Defender listens to the five CustomEvents on `window` and does not render profile iframes or send gameplay messages.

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

Star Defender does not send gameplay messages; incoming `free4talk:message` events are logged.

## 5. Display Participant Profiles

This app does not render participant name or avatar iframes. The participant list is stored in the in-memory `free4talkStore` for diagnostics/logging. If you add profile rendering, use the protocol's iframe helpers from the app code, not a `window.antFree4Talk` export (it does not exist here).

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