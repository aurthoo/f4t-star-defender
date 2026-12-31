# Free4Talk External App Integration for Star Defender

This document explains the Free4Talk External App integration for the Star Defender game.
Based on the Free4Talk External App Integration Protocol.

## Before You Start

### Prerequisites

- Node.js 18+ and pnpm/yarn
- Free4Talk account with Developer Mode enabled
- The app runs inside an iframe within Free4Talk rooms

### Key Concepts

- **External Apps** run inside iframes in Free4Talk rooms
- Communication via `window.postMessage` with `window.parent`
- Participant IDs are temporary and room-scoped
- Three display modes: `NORMAL`, `MINIMIZED`, and custom
- Two protocols for messages: `TCP` (reliable) and `UDP` (best-effort)

### Star Defender App Features

- ✅ Initialize Free4Talk and send READY after listeners attach
- ✅ Receive `ME`, `PARTICIPANT_LIST`, and `DISPLAY_MODE` events
- ✅ Mute audio when DISPLAY_MODE is MINIMIZED and restore the pre-minimize mute preference on NORMAL
- ✅ Track the local best score and expose it in the in-memory Free4Talk store
- ✅ Receive and log incoming participant messages
- ✅ Play endless waves, auto-fire, score kills/wave bonuses, and track 3 lives

### Unsupported / Limited Features

- ❌ Permanent user identification (IDs change per room)
- ❌ Backend integration (use your own HTTPS backend if needed)
- ❌ Monetization (Free4Talk apps must be free and non-commercial)
- ❌ Collecting personal information
- ✅ Render participant name and avatar profile iframes in the lobby roster
- ❌ Sending gameplay messages (the app logs incoming messages only)

## Integration Protocol

### 1. Initialize Free4Talk

```javascript
// In src/App.tsx
const free4Talk = window.Free4Talk();
// After setting up event listeners:
setTimeout(() => {
  free4Talk.sendReady();
}, 1000);
```

The app caches the client in a ref so the Strict Mode replay does not create a second instance. The library is vendored at `public/free4talk.js` and loaded by `index.html`.

### 2. Receive Initial Information

Free4Talk sends initial data in this order:

1. `ME` - Current participant `{ id, role }`
2. `PARTICIPANT_LIST` - Array of `{ id, role }`
3. `DISPLAY_MODE` - `'NORMAL'` or `'MINIMIZED'`
4. `READY` - Initialization complete

### 3. Handle Events

The following CustomEvents are dispatched on `window`:

| Event                        | Detail                                    | Description                      |
| ---------------------------- | ----------------------------------------- | -------------------------------- |
| `free4talk:me`               | `{ from, data: { id, role } }`            | Current participant info         |
| `free4talk:participant-list` | `{ from, data: [{ id, role }] }`          | Updated participant list         |
| `free4talk:display-mode`     | `{ from, data: 'NORMAL' \| 'MINIMIZED' }` | Display mode change              |
| `free4talk:ready`            | `{ from, data }`                          | Initialization complete          |
| `free4talk:message`          | `{ from, data: string }`                  | Message from another participant |

### 4. Send Messages

The library exposes the messaging API directly:

```javascript
free4Talk.sendMessage("participant-id", "Hello!");
free4Talk.sendTcpMessage("participant-id", "Important data");
free4Talk.sendUdpMessage("participant-id", "Real-time data");
```

There is no `window.antFree4Talk` export in this app. Star Defender logs incoming `free4talk:message` events but does not send gameplay messages; add sends only when a feature needs them.

### 5. Display Participant Profiles

This app renders a name iframe and an avatar iframe for every participant in the lobby roster, using the participant ID from `PARTICIPANT_LIST`. The profile content comes from Free4Talk; the app does not collect or store names or avatars. The participant list is still stored in the in-memory `free4talkStore` for diagnostics/logging.

### 6. Display Mode Handling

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

## Project Structure

```
f4t-star-defender/
├── src/
│   ├── App.tsx                   # Root component with Free4Talk integration
│   ├── main.tsx                  # React root rendering
│   ├── components/StarDefender.tsx # Canvas, HUD, overlays, input, audio
│   ├── store/free4talkStore.ts    # In-memory Free4Talk participant/room state
│   ├── store/gameStore.ts         # Persisted best score/mute state
│   ├── utils/starDefender.ts      # Pure game logic/constants/types
│   └── ...
├── public/
│   ├── free4talk.js              # Vendored Free4Talk API library
│   ├── icon.png                  # 48x48 app icon
│   ├── favicon.svg
│   └── icons.svg
├── tests/
│   ├── free4talkStore.test.mjs
│   ├── responsive-layout.test.mjs
│   └── starDefender.test.mjs
└── vite.config.ts
```

There is no `src/assets/` or `public/assets/` directory; the Free4Talk library is `public/free4talk.js`.

## Files Modified for Free4Talk

### `index.html`

- Added `<script src="/free4talk.js"></script>` to load the vendored library
- Removed the old `/assets/main.js` entry; the React app is mounted through `/src/main.tsx`

### `src/App.tsx`

- Creates and caches `window.Free4Talk()` in a ref
- Registers the five Free4Talk event listeners
- Sends READY after a 1s delay
- Syncs the persisted game best into `myBestScore`
- Handles display mode with mute-on-MINIMIZED and restore-on-NORMAL

### `src/store/free4talkStore.ts`

- In-memory `me`, `participantList`, `participantScores`, `displayMode`, `isReady`, and `myBestScore`
- Setters for each field; no persistence and no network calls

### `src/store/gameStore.ts`

- Persisted `best` score and `muted` preference under the `stardefender-store` key

### `src/utils/starDefender.ts` and `src/components/StarDefender.tsx`

- Pure game logic and the canvas/React game shell

### `public/free4talk.js`

- Vendored Free4Talk library (not modified)

## Testing Locally

### Developer Mode

1. Open Free4Talk with developer mode:

   ```
   https://www.free4talk.com/room/abcde?app-store-dev=true
   ```

2. Load your app at `http://localhost:5173/`
3. Verify:
   - The app initializes and sends READY
   - Receives `ME`, `PARTICIPANT_LIST`, and `DISPLAY_MODE`
   - Audio mutes on MINIMIZED and restores the prior preference on NORMAL
   - A game starts, scores, and ends correctly
   - PLAY AGAIN resets the run and reload preserves the best/mute state

### Local Development

```bash
# Start dev server
pnpm dev

# Build for production
pnpm build

# Lint
pnpm lint

# Unit tests
pnpm test
```

## Publishing Requirements

### Required Files

- `index.html` - Main application entry point
- `icon.png` - 48×48 pixel PNG icon
- All JavaScript, CSS, and assets

### Hosting

- Public GitHub repository
- GitHub Pages enabled
- App accessible via `https://username.github.io/repo/path/`

### Publishing Request

Send email to: `free4talk.help@gmail.com`

```
Subject: Request to Publish an External App on Free4Talk

App Name: Star Defender
App Description: A React-based space shooter where you dodge waves of enemies and survive as long as you can.
GitHub Username: your-username
GitHub Repository: your-repo
App Path: /
Contact Email: developer@example.com
```

### Content Policy

- ✅ Free and non-commercial
- ✅ No advertisements or monetization
- ✅ No personal information collection
- ✅ No prohibited authentication systems
- ✅ Follow Integration Protocol
- ✅ No negative performance impact on Free4Talk

### Important Notes

- Keep GitHub repository public
- Do not rename/move app directory after publication
- Do not remove `index.html` or `icon.png`
- Contact Free4Talk if changing repository or app path

## Development Checklist

### Before Testing

- [ ] Free4Talk Developer Mode enabled
- [ ] App loaded in a Free4Talk room
- [ ] `window.parent` available (running in iframe)
- [ ] Origin validation working

### During Testing

- [ ] `free4talk:ready` event received
- [ ] `free4talk:me` event received with participant ID
- [ ] `free4talk:participant-list` updated correctly
- [ ] `free4talk:display-mode` handled (mute on MINIMIZED, restore on NORMAL)
- [ ] Start a game; HUD score/wave/lives advance
- [ ] Lose all lives; overlay shows score, medal, best, and NEW RECORD when applicable
- [ ] PLAY AGAIN resets score/wave/lives
- [ ] Reload shows the persisted best and mute state
- [ ] Share score copies the score/wave/URL (or falls back cleanly)
- [ ] Messages sent and received via TCP/UDP (if used)
- [ ] Profile iframes render for each roster participant

### Before Publishing

- [ ] All required files present (`index.html`, `icon.png`)
- [ ] GitHub Pages configured
- [ ] No advertisements or monetization
- [ ] Privacy policy reviewed
- [ ] Integration Protocol followed
- [ ] Email sent to Free4Talk team