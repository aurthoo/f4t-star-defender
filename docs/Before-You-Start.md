# Before You Start - Ant Jump Free4Talk App

This document explains important limitations, privacy requirements, supported features, and policies before starting development.

## Prerequisites

- **Node.js 18+** and **pnpm**/yarn
- **Free4Talk account** with Developer Mode enabled
- The app runs inside an iframe within Free4Talk rooms
- CORS and origin validation must be working

## Key Concepts

### External Apps

- External Apps run inside iframes in Free4Talk rooms
- Communication via `window.postMessage` with `window.parent`
- Participant IDs are temporary and room-scoped (change per room)
- Three display modes: `NORMAL`, `MINIMIZED`, and custom

### Supported Features in Ant Jump

✅ Send and receive messages between participants
✅ Display participant names and avatars via iframes
✅ Handle display mode changes (auto-mute when minimized)
✅ Owner/guest role management
✅ TCP and UDP message sending

### Unsupported / Limited Features

❌ Permanent user identification (IDs change per room)
❌ Backend integration (use your own HTTPS backend if needed)
❌ Monetization (Free4Talk apps must be free and non-commercial)
❌ Collecting personal information

## Technical Requirements

### Development Environment

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build

# Lint code
pnpm lint
```

### Free4Talk Developer Mode

To test locally, open Free4Talk with developer mode:

```
https://www.free4talk.com/room/abcde?app-store-dev=true
```

This enables the External App development features and allows your app to run in an iframe.

### Origin Validation

Your app must validate message origins:

```javascript
// In main.js handleMessage
if (event.origin !== PARENT_ORIGIN) return;
```

Where `PARENT_ORIGIN` is either:

- `http://localhost:6969` (development mode)
- `https://www.free4talk.com` (production mode)

### Required Files for Publication

- `index.html` - Main application entry point
- `icon.png` - 48×48 pixel PNG icon (must exist in `public/`)

## Privacy Requirements

- ❌ No personal information collection
- ❌ No prohibited authentication systems
- Participant IDs are temporary and room-scoped only
- Do not store or transmit user identifiers outside of Free4Talk context

## Policies

- Free4Talk apps must be **free and non-commercial**
- No advertisements or monetization allowed
- App must follow the [Integration Protocol](./Integration-Protocol.md)
- App must not have negative performance impact on Free4Talk
- GitHub repository must remain public after publication
- Do not rename or move app directory after publication

## Getting Started

1. Clone the repository
2. Install dependencies: `pnpm install`
3. Run development server: `pnpm dev`
4. Test with Free4Talk developer mode enabled
5. Follow the Integration Protocol for message handling
