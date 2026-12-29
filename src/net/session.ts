import {
  applyAction,
  type GameAction,
  type WorldState,
} from "../utils/starDefender.ts";
import {
  PROTOCOL_VERSION,
  isGameAction,
  parseSnapshotEnvelope,
  type GameEnvelope,
  type SessionSnapshot,
  type SnapshotEnvelope,
  type SnapshotRequestPayload,
} from "./protocol.ts";

export interface GameTransport {
  send(to: string | readonly string[], payload: unknown): boolean;
  subscribe(
    handler: (message: { from: string; data: unknown }) => void,
  ): () => void;
}

export interface MultiplayerDiagnostic {
  code: string;
  level: "info" | "warning" | "error";
  details?: unknown;
}

export interface MultiplayerSessionOptions {
  transport: GameTransport;
  localPlayerId: string;
  isOwner: boolean;
  initialSnapshot: SessionSnapshot<WorldState>;
  step?: (state: WorldState, dt: number) => WorldState;
  recipients?: () => string[];
  now?: () => number;
  publishIntervalMs?: number;
  isAuthorizedParticipant?: (state: WorldState, senderId: string) => boolean;
  onDiagnostic?: (diagnostic: MultiplayerDiagnostic) => void;
}

export interface MultiplayerSession {
  getSnapshot(): SessionSnapshot<WorldState>;
  isSynchronized(): boolean;
  isSynchronizing(): boolean;
  requestSnapshot(): boolean;
  dispatch(action: GameAction): void;
  tick(): void;
  subscribe(listener: (snapshot: SessionSnapshot<WorldState>) => void): () => void;
  dispose(): void;
}

export function createMultiplayerSession(
  options: MultiplayerSessionOptions,
): MultiplayerSession {
  const now = options.now ?? Date.now;
  const publishIntervalMs = Math.max(0, options.publishIntervalMs ?? 30);
  const isAuthorized =
    options.isAuthorizedParticipant ??
    ((_state: WorldState, senderId: string) => senderId.length > 0);

  let snapshot = options.initialSnapshot;
  let outgoingSequence = 0;
  const lastSequenceBySender = new Map<string, number>();
  let awaitingSnapshot = false;
  let hasReceivedOwnerSnapshot = options.isOwner;
  let disposed = false;
  let snapshotRequestAttempts = 0;
  let snapshotRequestTimer: ReturnType<typeof setTimeout> | null = null;
  let lastPublishAt = 0;
  let publishedPhase = snapshot.state.phase;
  const pendingActions: { action: GameAction; senderId: string }[] = [];
  const listeners = new Set<(snapshot: SessionSnapshot<WorldState>) => void>();

  const diagnose = (
    code: string,
    level: MultiplayerDiagnostic["level"] = "warning",
    details?: unknown,
  ) => options.onDiagnostic?.({ code, level, details });

  const createEnvelope = <TPayload,>(
    type: GameEnvelope<TPayload>["type"],
    payload: TPayload,
  ): GameEnvelope<TPayload> => {
    outgoingSequence += 1;
    return {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: snapshot.sessionId,
      messageId: `${options.localPlayerId}:${outgoingSequence}`,
      sequence: outgoingSequence,
      senderId: options.localPlayerId,
      type,
      payload,
      sentAt: now(),
    };
  };

  const sendTo = (
    to: string | readonly string[],
    envelope: GameEnvelope<unknown>,
  ): boolean => {
    try {
      return options.transport.send(to, envelope);
    } catch {
      diagnose("session.send_threw", "error");
      return false;
    }
  };

  const snapshotPayload = () => ({
    schemaVersion: snapshot.state.schemaVersion,
    state: snapshot.state,
  });

  const createSnapshotEnvelope = (): SnapshotEnvelope => {
    outgoingSequence += 1;
    return {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: snapshot.sessionId,
      messageId: `${options.localPlayerId}:${outgoingSequence}`,
      sequence: outgoingSequence,
      senderId: options.localPlayerId,
      type: "SESSION_SNAPSHOT",
      revision: snapshot.revision,
      ownerId: snapshot.ownerId,
      payload: snapshotPayload(),
      sentAt: now(),
    };
  };

  const clearSnapshotRequestTimer = () => {
    if (snapshotRequestTimer !== null) clearTimeout(snapshotRequestTimer);
    snapshotRequestTimer = null;
  };

  const scheduleSnapshotRequest = () => {
    clearSnapshotRequestTimer();
    snapshotRequestTimer = setTimeout(() => {
      snapshotRequestTimer = null;
      if (disposed || !awaitingSnapshot) return;
      if (snapshotRequestAttempts >= 3) {
        diagnose("session.snapshot_timeout", "error", {
          attempts: snapshotRequestAttempts,
        });
        awaitingSnapshot = false;
        return;
      }
      snapshotRequestAttempts += 1;
      const sent = sendTo(
        snapshot.ownerId,
        createEnvelope("SESSION_SNAPSHOT_REQUEST", {
          knownRevision: snapshot.revision,
        }),
      );
      if (!sent) {
        awaitingSnapshot = false;
        diagnose("session.snapshot_retry", "error", {
          reason: "send_failed",
        });
        return;
      }
      scheduleSnapshotRequest();
    }, 3000);
  };

  const requestSnapshot = (): boolean => {
    if (disposed) return false;
    if (snapshot.ownerId === options.localPlayerId) return true;
    if (awaitingSnapshot) return true;

    awaitingSnapshot = true;
    snapshotRequestAttempts = 1;
    diagnose("session.snapshot_requested", "info", {
      attempt: 1,
      knownRevision: snapshot.revision,
    });
    const sent = sendTo(
      snapshot.ownerId,
      createEnvelope("SESSION_SNAPSHOT_REQUEST", {
        knownRevision: snapshot.revision,
      }),
    );
    if (!sent) {
      awaitingSnapshot = false;
      diagnose("session.snapshot_retry", "error", {
        reason: "initial_send_failed",
      });
      return false;
    }
    scheduleSnapshotRequest();
    return true;
  };

  const publishLocally = (next: SessionSnapshot<WorldState>) => {
    snapshot = next;
    lastPublishAt = now();
    listeners.forEach((listener) => listener(snapshot));
  };

  const applyIncomingSnapshot = (next: SessionSnapshot<WorldState>) => {
    if (next.revision < snapshot.revision) {
      diagnose("session.snapshot_rejected", "warning", {
        reason: "stale_revision",
        incoming: next.revision,
        current: snapshot.revision,
      });
      return;
    }
    if (!awaitingSnapshot && next.revision === snapshot.revision && next.state === snapshot.state) {
      return;
    }
    awaitingSnapshot = false;
    snapshotRequestAttempts = 0;
    clearSnapshotRequestTimer();
    hasReceivedOwnerSnapshot = true;
    publishLocally(next);
    diagnose("session.snapshot_received", "info", {
      revision: next.revision,
    });
  };

  const unsubscribe = options.transport.subscribe((message) => {
    if (disposed) return;
    const data = message.data;
    if (typeof data !== "object" || data === null) {
      diagnose("session.message_rejected", "warning", {
        reason: "not_an_object",
      });
      return;
    }
    const envelope = data as GameEnvelope<unknown>;
    if (envelope.protocolVersion !== PROTOCOL_VERSION) {
      diagnose("session.message_rejected", "warning", {
        reason: "protocol_version",
      });
      return;
    }
    if (envelope.sessionId !== snapshot.sessionId) {
      diagnose("session.message_rejected", "warning", {
        reason: "stale_session",
      });
      return;
    }
    if (
      typeof envelope.messageId !== "string" ||
      envelope.messageId.length === 0 ||
      !Number.isSafeInteger(envelope.sequence) ||
      envelope.sequence < 0 ||
      typeof envelope.senderId !== "string" ||
      envelope.senderId.length === 0
    ) {
      diagnose("session.message_rejected", "warning", {
        reason: "invalid_metadata",
      });
      return;
    }

    const lastSequence = lastSequenceBySender.get(envelope.senderId) ?? -1;
    const isSnapshot = envelope.type === "SESSION_SNAPSHOT";
    const isRecovery = isSnapshot && awaitingSnapshot;

    if (
      envelope.type !== "SESSION_SNAPSHOT_REQUEST" &&
      !isRecovery &&
      envelope.sequence <= lastSequence
    ) {
      diagnose("session.message_rejected", "warning", {
        reason: "stale_sequence",
        type: envelope.type,
      });
      return;
    }

    if (envelope.type === "SESSION_SNAPSHOT_REQUEST") {
      if (!options.isOwner || envelope.senderId === options.localPlayerId) return;
      const payload = envelope.payload as SnapshotRequestPayload | null;
      if (
        !payload ||
        !Number.isInteger(payload.knownRevision) ||
        payload.knownRevision < 0
      ) {
        return;
      }
      if (!isAuthorized(snapshot.state, envelope.senderId)) {
        diagnose("session.message_rejected", "warning", {
          reason: "unauthorized_sender",
        });
        return;
      }
      lastSequenceBySender.set(envelope.senderId, envelope.sequence);
      sendTo(
        envelope.senderId,
        createSnapshotEnvelope(),
      );
      return;
    }

    if (envelope.sequence > lastSequence) {
      lastSequenceBySender.set(envelope.senderId, envelope.sequence);
    }

    if (envelope.type === "SESSION_ACTION") {
      if (!options.isOwner) return;
      const action = envelope.payload as GameAction;
      if (!isGameAction(action)) {
        diagnose("session.action_rejected", "warning", {
          reason: "invalid_action",
        });
        return;
      }
      pendingActions.push({ action, senderId: envelope.senderId });
      return;
    }

    if (envelope.type === "SESSION_SNAPSHOT") {
      if (envelope.senderId !== snapshot.ownerId) {
        diagnose("session.snapshot_rejected", "warning", {
          reason: "unauthorized_sender",
        });
        return;
      }
      const next = parseSnapshotEnvelope(
        envelope as SnapshotEnvelope,
        snapshot.sessionId,
        snapshot.ownerId,
      );
      if (!next) {
        diagnose("session.snapshot_rejected", "warning", {
          reason: "invalid_payload",
        });
        if (!options.isOwner) requestSnapshot();
        return;
      }
      if (!isRecovery && next.revision < snapshot.revision) {
        diagnose("session.snapshot_rejected", "warning", {
          reason: "stale_revision",
          incoming: next.revision,
          current: snapshot.revision,
        });
        return;
      }
      applyIncomingSnapshot(next);
    }
  });

  const tick = () => {
    if (disposed || !options.isOwner) return;

    let discreteChanged = false;
    while (pendingActions.length > 0) {
      const entry = pendingActions.shift();
      if (!entry) break;
      if (!isGameAction(entry.action)) continue;
      const next = applyAction(snapshot.state, entry.action, entry.senderId);
      if (next !== snapshot.state) {
        snapshot = { ...snapshot, state: next, revision: snapshot.revision + 1 };
        discreteChanged = true;
      }
    }

    if (options.step) {
      const stepped = options.step(snapshot.state, 1);
      if (stepped !== snapshot.state) {
        snapshot = { ...snapshot, state: stepped };
      }
    }

    const phase = snapshot.state.phase;
    const phaseChanged = phase !== publishedPhase;
    const due =
      publishIntervalMs > 0 &&
      phase === "playing" &&
      now() - lastPublishAt >= publishIntervalMs;

    if (!discreteChanged && !phaseChanged && !due) return;

    publishedPhase = phase;
    lastPublishAt = now();
    const envelope = createSnapshotEnvelope();
    for (const recipient of options.recipients?.() ?? [options.localPlayerId]) {
      sendTo(recipient, envelope);
    }
    listeners.forEach((listener) => listener(snapshot));
  };

  const dispatch = (action: GameAction) => {
    if (disposed || !isGameAction(action)) return;
    if (snapshot.ownerId === options.localPlayerId) {
      pendingActions.push({ action, senderId: options.localPlayerId });
      return;
    }
    sendTo(snapshot.ownerId, createEnvelope("SESSION_ACTION", action));
  };

  return {
    getSnapshot: () => snapshot,
    isSynchronized: () => hasReceivedOwnerSnapshot,
    isSynchronizing: () => awaitingSnapshot,
    requestSnapshot,
    dispatch,
    tick,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearSnapshotRequestTimer();
      unsubscribe();
      listeners.clear();
      pendingActions.length = 0;
      lastSequenceBySender.clear();
      diagnose("session.disposed", "info");
    },
  };
}