# Draft: Free4Talk resubmission

> DRAFT ONLY. Do not send without explicit approval. Publication is not guaranteed and another review may follow.

To: free4talk.help@gmail.com
Subject: Request to Publish an External App on Free4Talk

App Name: Star Defender
App Description: A React-based space shooter with a lobby and owner-authoritative two-player multiplayer (third participants watch), where you dodge waves of enemies and survive as long as you can.
GitHub Username: aurthoo
GitHub Repository: f4t-star-defender
App Path: /
Contact Email: <your contact email>

Hello Free4Talk Team,

Thank you for the review. I've implemented the requested multiplayer functionality and resubmitted the app.

What changed:

- A lobby where participants join before the game starts. The owner is seat 1, a guest takes seat 2 when it is open, and other participants join as read-only spectators. The owner starts the game once both seats are filled and both players are ready.
- Name and avatar profile iframes in the lobby roster, built from each participant's ID and rendered by Free4Talk; the app does not collect or store names or avatars.
- A shared, owner-authoritative two-player arena. Both players see the same enemies, bullets, waves, scores, and lives; each ship has its own 3 lives and its own score. Actions are synchronized over TCP with session snapshots/revisions and resync, so a late join is a spectator and cannot take a seat mid-game.
- Spectators see the same board and HUD but have no input or game controls. The owner can pause/resume (including when the app is minimized) and return to the lobby; leaving the host is handled without takeover.

How it was verified:

- Unit tests: 31 passing, covering the shared two-seat world, protocol/session sync and rejection rules, roster/seat helpers, profile URL construction, and the responsive layout.
- Mock-parent harness: three real app clients (owner, guest, spectator) under a mock Free4Talk parent. Verified the lobby/roster, guest join/ready, owner ready/start, both players playing on one shared board with shared scores/lives, the spectator's read-only view (SPECTATOR badge, mute only), pause/resume via display mode, and end-round/lobby reset with seat 2 cleared and rejoin.
- Build/lint/type gates: `pnpm build`, `pnpm lint`, and `pnpm test` all pass.

This is still a static app with no server, database, or accounts; all synchronization happens through the room's Free4Talk messages. The repository remains public and GitHub Pages is enabled, with the app path unchanged.

Please let me know if you need anything else.

Best regards,
Aurtho