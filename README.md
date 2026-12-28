# Ant Jump - Free4Talk External App

**Ant Jump** is a React-based arcade game where an ant climbs platforms, built as an External App for [Free4Talk](https://free4talk.com). The game runs inside an iframe within Free4Talk rooms, enabling participant interaction through the Free4Talk Integration Protocol.

## Overview

Ant Jump is a side-scrolling platformer where players control an ant that must bounce off platforms to climb as high as possible. The game features:

- **Procedurally generated platforms** with varying types (normal, moving, fragile, spring)
- **Physics-based gameplay** with gravity, jumping, and movement
- **Best score tracking** using local storage
- **Sound toggle** for bounce/spring/crack/death effects
- **Share score** functionality

The app follows the [Free4Talk External App Integration Protocol](https://github.com/daoquangphuong/app-store), communicating with Free4Talk via `window.postMessage` and rendering participant profiles using iframes.

## Development

### Prerequisites

- Node.js 18+ and pnpm
- Free4Talk account with Developer Mode enabled
- The app runs inside an iframe within Free4Talk rooms

### Local Development

```bash
# Start development server
pnpm dev

# Build for production
pnpm build

# Lint code
pnpm lint

# Preview production build
pnpm preview
```

### Project Structure

```
f4t-ant-jump/
├── src/
│   ├── App.tsx          # Root component with Free4Talk integration
│   ├── main.tsx         # React root rendering
│   ├── components/Game.tsx  # Main game logic and canvas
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
├── vite.config.ts       # Vite configuration
├── eslint.config.js     # ESLint configuration
├── tsconfig.json        # TypeScript config
├── tsconfig.app.json    # App TypeScript config
├── tsconfig.node.json   # Node TypeScript config
└── package.json         # Dependencies
```

### Free4Talk Integration

The app integrates with Free4Talk using the official protocol:

1. **Initialization**: `window.Free4Talk()` is called in `App.tsx` to initialize the Free4Talk context
2. **Ready state**: `free4Talk.sendReady()` sends initialization complete signal
3. **Participant info**: Receives `ME`, `PARTICIPANT_LIST`, and `DISPLAY_MODE` events
4. **Message handling**: Sends and receives TCP/UDP messages between participants
5. **Profile rendering**: Renders participant name and avatar iframes
6. **Display mode handling**: Auto-mutes audio when display mode is MINIMIZED

Key event listeners in `App.tsx`:

- `free4talk:me` - Current participant info `{ id, role }`
- `free4talk:participant-list` - Array of participant objects
- `free4talk:display-mode` - `'NORMAL'` or `'MINIMIZED'`
- `free4talk:ready` - Initialization complete
- `free4talk:message` - Message from another participant

API via `window.antFree4Talk` (exported from `src/assets/main.js`):

- `getMyId()` - Returns current participant ID
- `getMyRole()` - Returns `'OWNER'` or `'GUEST'`
- `getParticipantList()` - Returns array of participant objects
- `getDisplayMode()` - Returns `'NORMAL'` or `'MINIMIZED'`
- `sendMessage(to, message)` - Send message to participant
- `sendTcpMessage(to, message)` - Send TCP-reliable message
- `sendUdpMessage(to, message)` - Send UDP-best-effort message
- `renderName(id, styles)` - Create participant name iframe
- `renderAvatar(id, styles)` - Create participant avatar iframe
- `toggleMuted()` - Toggle game audio mute

### Testing Locally

1. Open Free4Talk with developer mode:
   ```
   https://www.free4talk.com/room/abcde?app-store-dev=true
   ```
2. Open App Store and Add New App
3. Load your app at `http://localhost:5173/`
4. Verify:
   - `free4talk:ready` event received
   - `free4talk:me` event received with participant ID
   - `free4talk:participant-list` updated correctly
   - `free4talk:display-mode` handled (mute/unmute)
   - Messages sent and received via TCP/UDP

### Publishing Requirements

#### Required Files

- `index.html` - Main application entry point
- `icon.png` - 48×48 pixel PNG icon (must exist in `public/`)

#### Hosting

- Public GitHub repository with GitHub Pages enabled
- App accessible via `https://username.github.io/repo/path/`

#### Publishing Request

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

#### Content Policy

- ✅ Free and non-commercial
- ✅ No advertisements or monetization
- ✅ No personal information collection
- ✅ No prohibited authentication systems
- ✅ Follow Integration Protocol
- ✅ No negative performance impact on Free4Talk

#### Important Notes

- Keep GitHub repository public
- Do not rename/move app directory after publication
- Do not remove `index.html` or `icon.png`
- Contact Free4Talk if changing repository or app path

## Available Scripts

| Script         | Description                                       |
| -------------- | ------------------------------------------------- |
| `pnpm dev`     | Start development server at http://localhost:5173 |
| `pnpm build`   | Build production bundle                           |
| `pnpm preview` | Preview production build                          |
| `pnpm lint`    | Run ESLint type checking                          |

## License

MIT License - feel free to use this code for your own Free4Talk External App.

```

```
