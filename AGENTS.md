# Ant Jump - Agents Documentation

This document provides guidelines and instructions for agents working on the Ant Jump Free4Talk External App project.

## Project Overview

Ant Jump is a React + TypeScript + Vite-based arcade game that runs as an External App within Free4Talk rooms. The game involves an ant bouncing off platforms to climb as high as possible.

## Development Commands

| Command        | Description                                       |
| -------------- | ------------------------------------------------- |
| `pnpm dev`     | Start development server at http://localhost:5173 |
| `pnpm build`   | Build production bundle (`tsc -b && vite build`)  |
| `pnpm preview` | Preview production build                          |
| `pnpm lint`    | Run ESLint type checking                          |
| `pnpm test`    | Run tests (if applicable)                         |

## Code Style Guidelines

### TypeScript

- Use TypeScript with strict mode enabled
- `tsconfig.json` includes `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`
- Import extensions are allowed (`allowImportingTsExtensions: true`)
- Use `global.d.ts` for global type declarations

### React Components

- Functional components with hooks
- Use `useEffect` for side effects
- Use `useRef` for DOM references and mutable values
- Components should be pure where possible
- Export default for component usage

### Game Store (Zustand)

- Store located at `src/store/gameStore.ts`
- Uses `persist` middleware with name `antjump-store`
- State: `best` (number), `muted` (boolean)
- Actions: `setBest`, `toggleMuted`

### Free4Talk Store (Zustand)

- Store located at `src/store/free4talkStore.ts`
- In-memory shared state: `me`, `participantList`, `displayMode`, and `isReady`
- Actions: `setMe`, `setParticipantList`, `setDisplayMode`, `setReady`
- The Free4Talk client stays outside the store and is cached in `App.tsx` with a ref

### Game Utilities

- Constants defined in `src/utils/game.ts`
- Export types: `GameState`, `PlatformType`, `Platform`, `Ant`, `Particle`, `Camera`
- Export functions: `rand`, `gapRange`, `makePlatform`, `fillPlatforms`, `createWorld`, `meters`, `medalFor`

## Project Structure

```
f4t-ant-jump/
├── src/
│   ├── App.tsx          # Root with Free4Talk integration
│   ├── main.tsx         # React root
│   ├── components/
│   │   └── Game.tsx     # Canvas game component
│   ├── store/
│   │   ├── free4talkStore.ts # Free4Talk shared state
│   │   └── gameStore.ts      # Game state
│   ├── utils/
│   │   └── game.ts      # Game constants/types
│   └── assets/
│       ├── free4talk.js # Free4Talk API
│       └── main.js      # Main integration
├── public/
│   ├── assets/
│   │   ├── free4talk.js
│   │   └── main.js
│   ├── index.html       # Entry point
│   └── favicon.svg
├── vite.config.ts
├── eslint.config.js
├── tsconfig*.json
└── package.json
```

## Free4Talk Integration Guidelines

### Initialization

```typescript
const free4Talk = window.Free4Talk();
// After setting up event listeners:
free4Talk.sendReady();
```

### Event Handling

Listen for these CustomEvents on `window`:

| Event                        | Detail                                    | Description                      |
| ---------------------------- | ----------------------------------------- | -------------------------------- |
| `free4talk:me`               | `{ from, data: { id, role } }`            | Current participant info         |
| `free4talk:participant-list` | `{ from, data: [{ id, role }] }`          | Updated participant list         |
| `free4talk:display-mode`     | `{ from, data: 'NORMAL' \| 'MINIMIZED' }` | Display mode change              |
| `free4talk:ready`            | `{ from, data }`                          | Initialization complete          |
| `free4talk:message`          | `{ from, data: string }`                  | Message from another participant |

### Display Mode Handling

When display mode is `MINIMIZED`, mute all audio:

```typescript
window.addEventListener("free4talk:display-mode", (event) => {
  const displayMode = event.detail.data;
  if (displayMode === "MINIMIZED") {
    if (window.toggleMuted) {
      window.toggleMuted();
    }
  } else if (displayMode === "NORMAL") {
    if (window.toggleMuted) {
      window.toggleMuted();
    }
  }
});
```

### API via `window.antFree4Talk`

Functions available from `main.js`:

| Function                      | Description                          |
| ----------------------------- | ------------------------------------ |
| `getMyId()`                   | Returns current participant ID       |
| `getMyRole()`                 | Returns `'OWNER'` or `'GUEST'`       |
| `getParticipantList()`        | Returns array of participant objects |
| `getDisplayMode()`            | Returns `'NORMAL'` or `'MINIMIZED'`  |
| `sendMessage(to, message)`    | Send message to participant          |
| `sendTcpMessage(to, message)` | Send TCP-reliable message            |
| `sendUdpMessage(to, message)` | Send UDP-best-effort message         |
| `renderName(id, styles)`      | Create participant name iframe       |
| `renderAvatar(id, styles)`    | Create participant avatar iframe     |
| `toggleMuted()`               | Toggle game audio mute               |

## Testing

### Local Testing

1. Open Free4Talk with developer mode:
   ```
   https://www.free4talk.com/room/abcde?app-store-dev=true
   ```
2. Load app at `http://localhost:5173/`
3. Verify all Free4Talk events fire correctly

### Manual Checklist

- [ ] `free4talk:ready` event received
- [ ] `free4talk:me` event received with participant ID
- [ ] `free4talk:participant-list` updated correctly
- [ ] `free4talk:display-mode` handled (mute/unmute)
- [ ] Messages sent and received via TCP/UDP
- [ ] Profile iframes render correctly

## Publishing

### Required Files

- `index.html` must exist in public root
- `icon.png` (48×48px) must exist in public root

### Hosting

- Public GitHub repository
- GitHub Pages enabled
- App accessible via `https://username.github.io/repo/path/`

### Publish Request

Send email to `free4talk.help@gmail.com` with:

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
- ✅ Follow Integration Protocol
- ✅ No negative performance impact

## License

MIT License - feel free to use this code for your own Free4Talk External App.
