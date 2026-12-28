# Star Defender - Free4Talk External App

**Star Defender** is a React-based space shooter where your ship fires automatically; you steer with the mouse, touch, or arrow keys / A-D to dodge enemy waves and survive as long as possible. Built as an External App for [Free4Talk](https://free4talk.com), it runs inside a room iframe through the [Free4Talk External App Integration Protocol](https://github.com/daoquangphuong/app-store).

## Overview

- Endless enemy waves with escalating speed and fire rate
- Auto-firing ship; move to aim and dodge
- 3 lives; enemies ram you or shoot
- Best score persisted locally (Zustand + localStorage)
- Sound toggle; audio auto-mutes when the Free4Talk display is minimized
- Share score (score, wave, URL)
- Free4Talk integration: participant/room events, READY handshake, display-mode mute

The app follows the Free4Talk External App Integration Protocol, communicating with Free4Talk via `window.postMessage` and receiving the expected CustomEvents on `window`.

## Development

### Prerequisites

- Node.js 18+ and pnpm
- Free4Talk account with Developer Mode enabled (only for in-room testing)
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

# Run unit tests
pnpm test
```

### Project Structure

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
├── vite.config.ts                # Vite configuration
├── eslint.config.js              # ESLint configuration
├── tsconfig.json                 # TypeScript config
├── tsconfig.app.json             # App TypeScript config
├── tsconfig.node.json            # Node TypeScript config
└── package.json                  # Dependencies
```

There is no `src/assets/` or `public/assets/` directory; the Free4Talk library is `public/free4talk.js`.

### Free4Talk Integration

1. **Initialization**: `window.Free4Talk()` is called in `App.tsx` to initialize the Free4Talk context.
2. **Ready state**: `free4Talk.sendReady()` is sent after a 1s delay so listeners can attach.
3. **Participant info**: Receives `ME`, `PARTICIPANT_LIST`, and `DISPLAY_MODE` events.
4. **Display mode handling**: audio mutes on MINIMIZED and restores the pre-minimize mute preference on NORMAL.
5. **Best score**: `App.tsx` mirrors the persisted game best into the in-memory `myBestScore` field.
6. **Messages**: incoming `free4talk:message` events are logged; the app does not send gameplay messages. The library exposes `sendMessage` / `sendTcpMessage` / `sendUdpMessage` if you extend it.

Key event listeners in `App.tsx`:

- `free4talk:me` - Current participant info `{ id, role }`
- `free4talk:participant-list` - Array of participant objects
- `free4talk:display-mode` - `'NORMAL'` or `'MINIMIZED'`
- `free4talk:ready` - Initialization complete
- `free4talk:message` - Message from another participant

The game owns the canvas, rAF loop, input, audio, and HUD/overlays in `StarDefender.tsx`; the pure logic in `src/utils/starDefender.ts` is DOM-free and unit-tested in Node.

### Testing Locally

1. Open Free4Talk with developer mode:
   ```
   https://www.free4talk.com/room/abcde?app-store-dev=true
   ```
2. Load your app at `http://localhost:5173/`
3. Verify:
   - `free4talk:ready` event received
   - `free4talk:me` event received with participant ID
   - `free4talk:participant-list` updated correctly
   - `free4talk:display-mode` handled (mute on MINIMIZED, restore on NORMAL)
   - Start a game; HUD score, wave, and lives advance
   - Lose all lives; game-over overlay shows score, medal, best, and NEW RECORD when applicable
   - PLAY AGAIN resets score, wave, and lives
   - Reload; start overlay shows the persisted best and mute state
   - Share score copies the score/wave/URL (or falls back cleanly)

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

App Name: Star Defender
App Description: A React-based space shooter where you dodge waves of enemies and survive as long as you can.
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
| `pnpm lint`    | Run ESLint                                        |
| `pnpm test`    | Run unit tests (Node test runner)                 |

## License

MIT License - feel free to use this code for your own Free4Talk External App.