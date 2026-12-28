# Free4Talk External App Integration for Ant Jump

This document explains the Free4Talk External App integration for the Ant Jump game.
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

### Supported Features in Ant Jump

- ✅ Send and receive messages between participants
- ✅ Display participant names and avatars via iframes
- ✅ Handle display mode changes (auto-mute when minimized)
- ✅ Owner/guest role management
- ✅ TCP and UDP message sending

### Unsupported / Limited Features

- ❌ Permanent user identification (IDs change per room)
- ❌ Backend integration (use your own HTTPS backend if needed)
- ❌ Monetization (Free4Talk apps must be free and non-commercial)
- ❌ Collecting personal information

## Integration Protocol

### 1. Initialize Free4Talk

```javascript
// In public/assets/main.js (already implemented)
const free4Talk = window.Free4Talk();
// After setting up event listeners:
free4Talk.sendReady();
```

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

#### Send a Message

```javascript
// Using the antFree4Talk API (included in main.js)
window.antFree4Talk.sendMessage("participant-id", "Hello!");
// Or directly:
free4Talk.sendMessage("participant-id", "Hello!");
```

#### Send TCP Message

```javascript
window.antFree4Talk.sendTcpMessage("participant-id", "Important data");
```

#### Send UDP Message

```javascript
window.antFree4Talk.sendUdpMessage("participant-id", "Real-time data");
```

### 5. Display Participant Profiles

#### Render Name iframe

```javascript
const iframe = window.antFree4Talk.renderName("participant-id", {
  fontSize: "14px",
  color: "#ffffff",
});
document.body.appendChild(iframe);
```

#### Render Avatar iframe

```javascript
const iframe = window.antFree4Talk.renderAvatar("participant-id", {
  width: "48px",
  height: "48px",
});
document.body.appendChild(iframe);
```

### 6. Display Mode Handling

When `DISPLAY_MODE` is `MINIMIZED`, your app **must mute all audio output**:

```javascript
window.addEventListener("free4talk:display-mode", (event) => {
  const displayMode = event.detail.data;
  if (displayMode === "MINIMIZED") {
    // Mute the game audio
    if (window.toggleMuted) {
      window.toggleMuted();
    }
  } else if (displayMode === "NORMAL") {
    // Unmute the game audio
    if (window.toggleMuted) {
      window.toggleMuted();
    }
  }
});
```

## Project Structure

```
f4t-ant-jump/
├── src/
│   ├── App.tsx          # Root component rendering Game canvas
│   ├── main.tsx         # React root rendering
│   ├── components/Game.tsx  # Main game logic
│   ├── store/free4talkStore.ts # Free4Talk participant and room state
│   ├── store/gameStore.ts     # Zustand store (best score, mute state)
│   ├── utils/game.ts    # Game constants, types, physics
│   └── assets/          # Internal source files
│       ├── free4talk.js # Free4Talk API library
│       └── main.js      # Main integration file
├── public/
│   ├── assets/
│   │   ├── free4talk.js # Vite-served Free4Talk library
│   │   └── main.js      # Vite-served main integration
│   ├── index.html       # HTML entry point
│   └── favicon.svg
└── vite.config.ts       # Vite configuration
```

## Files Modified for Free4Talk

### `index.html`

- Added `<script src="/assets/free4talk.js"></script>`
- Added `<script src="/assets/main.js"></script>`

### `src/assets/free4talk.js`

Core Free4Talk integration library handling:

- `window.Free4Talk()` initialization
- Message posting to `window.parent`
- Event listener for incoming messages
- Dispatches CustomEvents for app consumption

### `src/assets/main.js`

Main application integration:

- `MAIN_STATE` management (`me`, `participantList`, `displayMode`)
- All Free4Talk event handlers
- Auto-mute when display mode changes to MINIMIZED
- Exported `window.antFree4Talk` API

### `public/assets/` (copies)

Vite public directory copies for direct serving.

## window.antFree4Talk API

Export functions available from `main.js`:

| Function                      | Description                                   |
| ----------------------------- | --------------------------------------------- |
| `getMyId()`                   | Returns current participant ID                |
| `getMyRole()`                 | Returns current role (`'OWNER'` or `'GUEST'`) |
| `getParticipantList()`        | Returns array of participant objects          |
| `getDisplayMode()`            | Returns `'NORMAL'` or `'MINIMIZED'`           |
| `sendMessage(to, message)`    | Send a message to a participant               |
| `sendTcpMessage(to, message)` | Send TCP-reliable message                     |
| `sendUdpMessage(to, message)` | Send UDP-best-effort message                  |
| `renderName(id, styles)`      | Create participant name iframe                |
| `renderAvatar(id, styles)`    | Create participant avatar iframe              |
| `toggleMuted()`               | Toggle game audio mute                        |

## Testing Locally

### Developer Mode

1. Open Free4Talk with developer mode:

   ```
   https://www.free4talk.com/room/abcde?app-store-dev=true
   ```

2. Open App Store and Add New App

3. Load your app at `http://localhost:5173/`

4. The app should:
   - Initialize and send `READY` to Free4Talk
   - Receive `ME`, `PARTICIPANT_LIST`, `DISPLAY_MODE`
   - Handle display mode changes
   - Allow message sending/receiving

### Local Development

```bash
# Start dev server
pnpm dev

# Build for production
pnpm build

# Lint
pnpm lint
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

App Name: Ant Jump
App Description: A React-based arcade game where an ant climbs platforms.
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

```

## Development Checklist

### Before Testing
- [ ] Free4Talk Developer Mode enabled
- [ ] App loaded in a Free4Talk room
- [ ] `window.parent` available (running in iframe)
- [ ] CORS/origin validation working

### During Testing
- [ ] `free4talk:ready` event received
- [ ] `free4talk:me` event received with participant ID
- [ ] `free4talk:participant-list` updated correctly
- [ ] `free4talk:display-mode` handled (mute/unmute)
- [ ] Messages sent and received via TCP/UDP
- [ ] Profile iframes render correctly

### Before Publishing
- [ ] All required files present (`index.html`, `icon.png`)
- [ ] GitHub Pages configured
- [ ] No advertisements or monetization
- [ ] Privacy policy reviewed
- [ ] Integration Protocol followed
- [ ] Email sent to Free4Talk team
```
