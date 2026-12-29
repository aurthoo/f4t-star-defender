import type {
  GameAction,
  PlayerState,
  WorldState,
} from "../utils/starDefender";

export const PROTOCOL_VERSION = 1;
export const STATE_SCHEMA_VERSION = 1;
export const BOOTSTRAP_KIND = "STAR_DEFENDER_ROOM_BOOTSTRAP_V1";

export type SessionType =
  | "SESSION_ACTION"
  | "SESSION_SNAPSHOT"
  | "SESSION_SNAPSHOT_REQUEST";

export interface GameEnvelope<TPayload> {
  protocolVersion: number;
  sessionId: string;
  messageId: string;
  sequence: number;
  senderId: string;
  type: SessionType;
  payload: TPayload;
  sentAt: number;
}

export interface SessionSnapshot<TState> {
  sessionId: string;
  revision: number;
  ownerId: string;
  state: TState;
}

export interface GameSnapshotPayload {
  schemaVersion: number;
  state: WorldState;
}

export interface SnapshotRequestPayload {
  knownRevision: number;
}

export interface SnapshotEnvelope extends GameEnvelope<GameSnapshotPayload> {
  revision: number;
  ownerId: string;
}

export type GameActionMessage = GameEnvelope<GameAction>;
export type SnapshotMessage = GameEnvelope<GameSnapshotPayload>;
export type SnapshotRequestMessage = GameEnvelope<SnapshotRequestPayload>;

export interface BootstrapRequest {
  kind: typeof BOOTSTRAP_KIND;
  type: "REQUEST";
  requestId: string;
  ownerId: string;
  guestId: string;
}

export interface BootstrapResponse {
  kind: typeof BOOTSTRAP_KIND;
  type: "RESPONSE";
  requestId: string;
  ownerId: string;
  guestId: string;
  sessionId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPlayer(value: unknown): value is PlayerState {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    (value.seat === "1" || value.seat === "2") &&
    isFiniteNumber(value.lives) &&
    isFiniteNumber(value.score) &&
    typeof value.ready === "boolean" &&
    typeof value.eliminated === "boolean" &&
    isRecord(value.ship) &&
    isFiniteNumber(value.ship.x) &&
    isFiniteNumber(value.ship.targetX) &&
    isFiniteNumber(value.ship.y)
  );
}

function isEnemy(value: unknown): value is WorldState["enemies"][number] {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.w) &&
    isFiniteNumber(value.h) &&
    isFiniteNumber(value.row) &&
    isFiniteNumber(value.t) &&
    isFiniteNumber(value.fireT) &&
    typeof value.alive === "boolean"
  );
}

function isBullet(value: unknown): value is WorldState["bullets"][number] {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.vy) &&
    (value.owner === "1" || value.owner === "2")
  );
}

function isEnemyBullet(
  value: unknown,
): value is WorldState["enemyBullets"][number] {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.vx) &&
    isFiniteNumber(value.vy)
  );
}

function isParticle(value: unknown): value is WorldState["particles"][number] {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.vx) &&
    isFiniteNumber(value.vy) &&
    isFiniteNumber(value.life) &&
    typeof value.color === "string" &&
    isFiniteNumber(value.size)
  );
}

function isStar(value: unknown): value is WorldState["stars"][number] {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.s) &&
    isFiniteNumber(value.r)
  );
}

function isInput(value: unknown): value is WorldState["inputs"]["1"] {
  if (!isRecord(value)) return false;
  return (
    typeof value.left === "boolean" &&
    typeof value.right === "boolean" &&
    (value.pointerX === null || isFiniteNumber(value.pointerX))
  );
}

export function isWorldState(value: unknown): value is WorldState {
  if (!isRecord(value)) return false;
  const state = value as unknown as WorldState;
  if (state.schemaVersion !== STATE_SCHEMA_VERSION) return false;
  if (typeof state.ownerId !== "string" || state.ownerId.length === 0) return false;
  if (
    state.phase !== "lobby" &&
    state.phase !== "playing" &&
    state.phase !== "paused" &&
    state.phase !== "over"
  ) {
    return false;
  }
  if (!Number.isInteger(state.epoch) || state.epoch < 0) return false;
  if (!isRecord(state.players)) return false;
  if (state.players["1"] !== null && !isPlayer(state.players["1"])) return false;
  if (state.players["2"] !== null && !isPlayer(state.players["2"])) return false;
  if (!Array.isArray(state.enemies) || state.enemies.length > 200) return false;
  if (!state.enemies.every(isEnemy)) return false;
  if (!Array.isArray(state.bullets) || state.bullets.length > 500) return false;
  if (!state.bullets.every(isBullet)) return false;
  if (
    !Array.isArray(state.enemyBullets) ||
    state.enemyBullets.length > 500
  ) {
    return false;
  }
  if (!state.enemyBullets.every(isEnemyBullet)) return false;
  if (!Array.isArray(state.particles) || state.particles.length > 500) return false;
  if (!state.particles.every(isParticle)) return false;
  if (!Array.isArray(state.stars) || state.stars.length !== 60) return false;
  if (!state.stars.every(isStar)) return false;
  if (!Number.isFinite(state.wave) || state.wave < 0) return false;
  if (!Number.isFinite(state.waveT)) return false;
  if (!Number.isFinite(state.shake) || !Number.isFinite(state.flash)) return false;
  if (!isRecord(state.fireCd)) return false;
  if (
    !Number.isFinite(state.fireCd["1"]) ||
    !Number.isFinite(state.fireCd["2"])
  ) {
    return false;
  }
  if (
    !isRecord(state.inputs) ||
    !isInput(state.inputs["1"]) ||
    !isInput(state.inputs["2"])
  ) {
    return false;
  }
  if (
    state.winner !== null &&
    state.winner !== "1" &&
    state.winner !== "2" &&
    state.winner !== "draw"
  ) {
    return false;
  }
  return true;
}

export function isGameAction(value: unknown): value is GameAction {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case "JOIN":
    case "READY":
    case "UNREADY":
    case "START":
    case "PAUSE":
    case "RESUME":
    case "REMATCH":
    case "BACK_TO_LOBBY":
      return true;
    case "INPUT":
      return isInput(value.input);
    default:
      return false;
  }
}

export function createBootstrapRequest(
  requestId: string,
  ownerId: string,
  guestId: string,
): BootstrapRequest {
  return {
    kind: BOOTSTRAP_KIND,
    type: "REQUEST",
    requestId,
    ownerId,
    guestId,
  };
}

export function isBootstrapRequest(value: unknown): value is BootstrapRequest {
  if (!isRecord(value)) return false;
  return (
    value.kind === BOOTSTRAP_KIND &&
    value.type === "REQUEST" &&
    typeof value.requestId === "string" &&
    value.requestId.length > 0 &&
    typeof value.ownerId === "string" &&
    value.ownerId.length > 0 &&
    typeof value.guestId === "string" &&
    value.guestId.length > 0
  );
}

export function isBootstrapResponse(value: unknown): value is BootstrapResponse {
  if (!isRecord(value)) return false;
  return (
    value.kind === BOOTSTRAP_KIND &&
    value.type === "RESPONSE" &&
    typeof value.requestId === "string" &&
    value.requestId.length > 0 &&
    typeof value.ownerId === "string" &&
    value.ownerId.length > 0 &&
    typeof value.guestId === "string" &&
    value.guestId.length > 0 &&
    typeof value.sessionId === "string" &&
    value.sessionId.length > 0
  );
}

export function createRoomSessionId(ownerId: string): string {
  const token =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `star-defender:${encodeURIComponent(ownerId)}:${token}`;
}

export function parseBootstrapResponse(
  value: unknown,
  expectedRequestId: string,
  expectedOwnerId: string,
  expectedGuestId: string,
): BootstrapResponse | null {
  if (!isRecord(value)) return null;
  if (
    value.kind !== BOOTSTRAP_KIND ||
    value.type !== "RESPONSE" ||
    value.requestId !== expectedRequestId ||
    value.ownerId !== expectedOwnerId ||
    value.guestId !== expectedGuestId ||
    typeof value.sessionId !== "string" ||
    value.sessionId.length === 0
  ) {
    return null;
  }
  return {
    kind: BOOTSTRAP_KIND,
    type: "RESPONSE",
    requestId: expectedRequestId,
    ownerId: expectedOwnerId,
    guestId: expectedGuestId,
    sessionId: value.sessionId,
  };
}

export function parseSnapshotEnvelope(
  value: unknown,
  expectedSessionId: string,
  expectedOwnerId: string,
): SessionSnapshot<WorldState> | null {
  if (!isRecord(value)) return null;
  if (
    value.protocolVersion !== PROTOCOL_VERSION ||
    value.type !== "SESSION_SNAPSHOT" ||
    value.sessionId !== expectedSessionId ||
    value.senderId !== expectedOwnerId ||
    value.ownerId !== expectedOwnerId ||
    !Number.isSafeInteger(value.revision) ||
    (value.revision as number) < 0 ||
    !isRecord(value.payload)
  ) {
    return null;
  }
  const payload = value.payload as unknown as GameSnapshotPayload;
  if (payload.schemaVersion !== STATE_SCHEMA_VERSION) return null;
  if (!isWorldState(payload.state)) return null;
  return {
    sessionId: expectedSessionId,
    revision: value.revision as number,
    ownerId: expectedOwnerId,
    state: payload.state,
  };
}