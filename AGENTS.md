# Star Defender - Agents Documentation

This document provides guidelines and instructions for agents working on the Star Defender Free4Talk External App project.

## Project Overview

Star Defender is a React + TypeScript + Vite-based space shooter that runs as an External App within Free4Talk rooms. The player's ship auto-fires; they move it with the mouse, touch, or arrow keys / A-D to dodge enemy waves and survive as long as possible. The game has 3 lives, endless waves, escalating enemy speed and fire rate, and a persistent best score.

## Development Commands

| Command        | Description                                       |
| -------------- | ------------------------------------------------- |
| `pnpm dev`     | Start development server at http://localhost:5173 |
| `pnpm build`   | Build production bundle (`tsc -b && vite build`)  |
| `pnpm preview` | Preview production build                          |
| `pnpm lint`    | Run ESLint                                        |
| `pnpm test`    | Run unit tests (Node test runner)                 |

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
- Uses `persist` middleware with name `stardefender-store`
- State: `best` (number, score), `muted` (boolean)
- Actions: `setBest`, `toggleMuted`, `setMuted`

### Free4Talk Store (Zustand)

- Store located at `src/store/free4talkStore.ts`
- In-memory shared state: `me`, `participantList`, `participantScores`, `displayMode`, `isReady`, and `myBestScore`
- Actions: `setMe`, `setParticipantList`, `setParticipantScore`, `setMyBestScore`, `setDisplayMode`, `setReady`
- The Free4Talk client stays outside the store and is cached in `App.tsx` with a ref

### Game Utilities

- Pure game logic lives in `src/utils/starDefender.ts`: no DOM, no audio, no React
- Constants: `WIDTH` (460), `HEIGHT` (640), `SHIP_WIDTH` (34), `SHIP_HEIGHT` (30), `SHIP_Y` (566), `ENEMY_COLORS`
- Types: `GamePhase`, `Ship`, `Enemy`, `Bullet`, `EnemyBullet`, `Particle`, `Star`, `GameState`, `GameInput`, `GameEvent`, `UpdateResult`
- Functions: `enemySpeed`, `enemyFireGap`, `medalFor`, `createGameState`, `startGame`, `updateGame`
- `updateGame(state, dt, input, best)` returns `{ state, events }`; events are data the component turns into sound/feedback
- The component owns the canvas, rAF loop, input, React HUD/overlays, audio, and best-score persistence

## Project Structure

```
f4t-star-defender/
├── src/
│   ├── App.tsx             # Root with Free4Talk integration
│   ├── main.tsx            # React root
│   ├── components/
│   │   └── StarDefender.tsx # Canvas game component
│   ├── store/
│   │   ├── free4talkStore.ts # Free4Talk shared state
│   │   └── gameStore.ts      # Game best score/mute state
│   ├── utils/
│   │   └── starDefender.ts   # Pure game constants/types/update
│   └── ...
├── public/
│   ├── free4talk.js       # Free4Talk API library
│   ├── icon.png           # 48x48 app icon
│   ├── favicon.svg
│   └── icons.svg
├── tests/
│   ├── free4talkStore.test.mjs
│   ├── responsive-layout.test.mjs
│   └── starDefender.test.mjs
├── vite.config.ts
├── eslint.config.js
├── tsconfig*.json
└── package.json
```

There is no `src/assets/` or `public/assets/` directory in the current app; the Free4Talk library is `public/free4talk.js`, loaded by `index.html`.

## Free4Talk Integration Guidelines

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
| `free4talk:message`          | `{ from, data: string }`                  | Message from another participant |

### Display Mode Handling

When display mode is `MINIMIZED`, mute all audio. When it returns to `NORMAL`, restore the previous mute state rather than blindly toggling:

```typescript
const onDisplayMode = (event: Event) => {
  const displayMode = (event as CustomEvent<{ from: string; data: string }>)
    .detail.data;
  useFree4TalkStore.getState().setDisplayMode(displayMode);
  useGameStore.getState().setMuted(displayMode === "MINIMIZED");
};
```

`App.tsx` implements this inline. The game's audio is optional and guarded by the `muted` store value.

### Free4Talk API

`public/free4talk.js` exposes `window.Free4Talk()` with:

| Function            | Description                          |
| ------------------- | ------------------------------------ |
| `sendReady()`       | Signal initialization complete        |
| `sendMessage(to, data, options?)` | Send a message to participants |
| `sendTcpMessage(to, data)` | Send a TCP-reliable message     |
| `sendUdpMessage(to, data)` | Send a UDP-best-effort message  |

The app also calls `sendMessage("room", ...)` for in-room messages when needed. Do not modify the library or its protocol.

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
- [ ] `free4talk:display-mode` handled (audio mutes on MINIMIZED)
- [ ] Start a game; HUD score, wave, and lives advance
- [ ] Lose all lives; game-over overlay shows score, medal, best, and NEW RECORD when applicable
- [ ] PLAY AGAIN resets score, wave, and lives
- [ ] Reload; start overlay shows the persisted best and mute state
- [ ] Share score copies the score/wave/URL (or falls back cleanly)
- [ ] Messages sent and received via TCP/UDP (if used)
- [ ] Profile iframes render correctly

### Game Logic Tests

`pnpm test` runs the Node test runner over `tests/*.test.mjs`:

- Free4Talk store snapshot and `myBestScore`
- Responsive layout CSS/component fixture
- Pure Star Defender logic: wave spawn, auto-fire, enemy kill scoring, ship/enemy and enemy-bullet collisions, lives, game over, record detection, wave clear bonus, pointer steering, medal thresholds, and state immutability

The pure module has no DOM/audio/React dependencies, so these tests run in Node.

## Publishing

### Required Files

- `index.html` must exist in the project root
- `icon.png` (48×48px) must exist in `public/`

### Hosting

- Public GitHub repository
- GitHub Pages enabled
- App accessible via `https://username.github.io/repo/path/`

### Publish Request

Send email to `free4talk.help@gmail.com` with:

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
- ✅ Follow Integration Protocol
- ✅ No negative performance impact

## License

MIT License - feel free to use this code for your own Free4Talk External App.