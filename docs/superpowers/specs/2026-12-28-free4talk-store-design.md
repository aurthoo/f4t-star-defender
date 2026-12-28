# Free4Talk Shared State and Initialization

## Intent

Expose Free4Talk participant and room information through a dedicated Zustand store so any component can consume it. The current effect is not an infinite loop: React Strict Mode replays mount effects in development, and each call to `window.Free4Talk()` adds a `message` listener that the library does not remove.

## Goals and non-goals

- Store the current participant, participant list, display mode, and ready status as typed shared state.
- Keep the imperative Free4Talk client outside Zustand; cache it in a ref initialized from the effect so Strict Mode's effect replay reuses it.
- Keep incoming messages as events rather than introducing message-history behavior; there is no message consumer today.
- Do not modify the Free4Talk library, alter its protocol, or change its ready-message timing.

## Approaches

- **Selected: effect plus ref.** Small change limited to the React integration and a new store; it reuses the client across Strict Mode's effect replay.
- **Alternative: make `Free4Talk()` a singleton.** More robust across actual component remounts or hot reload, but requires changing the vendored integration library and is unnecessary for the current root-mounted app.

## Constraints and verification

Preserve current event handling and cleanup, use the documented Free4Talk event shapes, and keep TypeScript strict. Verify shared state updates and run the available build and lint checks.
