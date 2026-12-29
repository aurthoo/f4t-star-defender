import {
  createLobby,
  stepWorld,
  type GameAction,
  type Seat,
  type WorldState,
} from "../utils/starDefender.ts";
import {
  createMultiplayerSession,
  type MultiplayerDiagnostic,
  type MultiplayerSession,
} from "../net/session.ts";
import { createFree4TalkTransport, type Free4TalkClientLike } from "../net/free4talkTransport.ts";
import {
  BOOTSTRAP_KIND,
  createBootstrapRequest,
  createRoomSessionId,
  isBootstrapRequest,
  isBootstrapResponse,
  parseBootstrapResponse,
} from "../net/protocol.ts";
import type { SessionSnapshot } from "../net/protocol.ts";
import type {
  Free4TalkDisplayMode,
  Free4TalkParticipant,
} from "./free4TalkTypes.ts";
import {
  canResume,
  localSeat,
  rosterWithLocal,
  type RoomStatus,
} from "./roomState.ts";

export interface RoomState {
  snapshot: WorldState | null;
  status: RoomStatus;
  localId: string | null;
  localSeat: Seat | null;
  isOwner: boolean;
  synchronized: boolean;
  roster: Free4TalkParticipant[];
  displayMode: Free4TalkDisplayMode | null;
  error: string | null;
}

export interface RoomController {
  getSnapshot(): RoomState;
  subscribe(listener: () => void): () => void;
  sendAction(action: GameAction): void;
  dispose(): void;
}

export interface RoomControllerOptions {
  client?: Free4TalkClientLike;
}

const EMPTY_STATE: RoomState = {
  snapshot: null,
  status: "connecting",
  localId: null,
  localSeat: null,
  isOwner: false,
  synchronized: false,
  roster: [],
  displayMode: null,
  error: null,
};

function isParticipant(value: unknown): value is Free4TalkParticipant {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Free4TalkParticipant).id === "string" &&
    ((value as Free4TalkParticipant).role === "OWNER" ||
      (value as Free4TalkParticipant).role === "GUEST")
  );
}

export function createRoomController(
  options: RoomControllerOptions = {},
): RoomController {
  const client = options.client ?? window.Free4Talk();
  const now = Date.now;
  const transport = createFree4TalkTransport(client);
  const listeners = new Set<() => void>();

  let me: Free4TalkParticipant | null = null;
  let remoteParticipants: Free4TalkParticipant[] = [];
  let displayMode: Free4TalkDisplayMode | null = null;
  let ready = false;
  let hostLost = false;
  let ownerSeen = false;
  let ownerSession: MultiplayerSession | null = null;
  let guestSession: MultiplayerSession | null = null;
  let bootstrapRequestId: string | null = null;
  let bootstrapOwnerId: string | null = null;
  let bootstrapCounter = 0;
  let lastSnapshotAt = 0;
  let startupTimer = 0;
  let seatVacant = new Set<string>();
  let departurePaused = false;
  let error: string | null = null;
  let state: RoomState = EMPTY_STATE;

  const roster = () => rosterWithLocal(remoteParticipants, me);
  const snapshot = () =>
    ownerSession?.getSnapshot() ?? guestSession?.getSnapshot() ?? null;

  const publish = () => {
    const current = snapshot();
    const isOwnerRole = me?.role === "OWNER";
    const synchronized = isOwnerRole
      ? Boolean(ownerSession)
      : Boolean(guestSession?.isSynchronized());
    const phase = current?.state.phase ?? null;

    let nextStatus: RoomStatus = "connecting";
    if (error) nextStatus = "error";
    else if (hostLost) nextStatus = "host-lost";
    else if (!ready || !me) nextStatus = "connecting";
    else if (!synchronized) nextStatus = "connecting";
    else if (phase) nextStatus = phase;

    state = {
      snapshot: current?.state ?? null,
      status: nextStatus,
      localId: me?.id ?? null,
      localSeat: current && me ? localSeat(current.state, me.id) : null,
      isOwner: isOwnerRole,
      synchronized,
      roster: roster(),
      displayMode,
      error,
    };
    listeners.forEach((listener) => listener());
  };

  const ensureOwnerSession = (): MultiplayerSession | null => {
    if (!me || me.role !== "OWNER") return null;
    if (ownerSession) return ownerSession;

    const owners = roster().filter((participant) => participant.role === "OWNER");
    if (owners.length !== 1 || owners[0].id !== me.id) {
      error = "This room has multiple hosts; multiplayer is unsupported.";
      publish();
      return null;
    }

    const sessionId = createRoomSessionId(me.id);
    ownerSession = createMultiplayerSession({
      transport,
      localPlayerId: me.id,
      isOwner: true,
      initialSnapshot: {
        sessionId,
        revision: 0,
        ownerId: me.id,
        state: createLobby(me.id),
      },
      step: (world, dt) => stepWorld(world, dt).state,
      recipients: () => roster().map((participant) => participant.id),
      isAuthorizedParticipant: (_world, senderId) =>
        roster().some((participant) => participant.id === senderId),
      onDiagnostic: (diagnostic: MultiplayerDiagnostic) => {
        if (diagnostic.level === "error") {
          error = diagnostic.code;
          publish();
        }
      },
    });
    ownerSession.subscribe(() => publish());
    return ownerSession;
  };

  const ensureGuestSession = (
    sessionId: string,
    ownerId: string,
  ): MultiplayerSession | null => {
    if (!me || me.role !== "GUEST") return null;
    if (guestSession && guestSession.getSnapshot().sessionId === sessionId) {
      guestSession.requestSnapshot();
      return guestSession;
    }

    guestSession?.dispose();
    const placeholder: SessionSnapshot<WorldState> = {
      sessionId,
      revision: 0,
      ownerId,
      state: createLobby(ownerId),
    };
    guestSession = createMultiplayerSession({
      transport,
      localPlayerId: me.id,
      isOwner: false,
      initialSnapshot: placeholder,
      step: (world, dt) => stepWorld(world, dt).state,
      isAuthorizedParticipant: (_world, senderId) =>
        roster().some((participant) => participant.id === senderId),
      onDiagnostic: () => {
        // Diagnostics are surfaced by the owner-side session and the UI status.
      },
    });
    guestSession.subscribe(() => {
      lastSnapshotAt = now();
      publish();
    });
    guestSession.requestSnapshot();
    return guestSession;
  };

  const requestBootstrap = () => {
    if (!me || me.role !== "GUEST" || hostLost) return;
    const owner = remoteParticipants.find(
      (participant) => participant.role === "OWNER",
    );
    if (!owner) {
      if (ownerSeen) {
        hostLost = true;
        guestSession?.dispose();
        guestSession = null;
        publish();
      }
      return;
    }
    if (guestSession?.isSynchronized()) return;
    if (bootstrapRequestId) return;

    bootstrapOwnerId = owner.id;
    bootstrapRequestId = `boot-${++bootstrapCounter}`;
    client.sendTcpMessage(
      owner.id,
      createBootstrapRequest(bootstrapRequestId, owner.id, me.id),
    );
  };

  const handleBootstrapResponse = (data: unknown) => {
    if (!me || me.role !== "GUEST") return;
    const response = parseBootstrapResponse(
      data,
      bootstrapRequestId ?? "",
      bootstrapOwnerId ?? "",
      me.id,
    );
    if (!response) return;

    bootstrapRequestId = null;
    bootstrapOwnerId = null;
    ensureGuestSession(response.sessionId, response.ownerId);
  };

  const handleBootstrapRequest = (data: unknown) => {
    if (!me || me.role !== "OWNER") return;
    if (!isBootstrapRequest(data) || data.ownerId !== me.id) return;

    const session = ensureOwnerSession();
    if (!session) return;

    client.sendTcpMessage(data.guestId, {
      kind: BOOTSTRAP_KIND,
      type: "RESPONSE",
      requestId: data.requestId,
      ownerId: me.id,
      guestId: data.guestId,
      sessionId: session.getSnapshot().sessionId,
    } as const);
  };

  const handleRemoteParticipants = (remote: Free4TalkParticipant[]) => {
    remoteParticipants = remote.filter(isParticipant);

    if (me?.role === "OWNER") {
      const owners = remote.filter(
        (participant) => participant.role === "OWNER",
      );
      if (owners.length > 1) {
        error = "This room has multiple hosts; multiplayer is unsupported.";
        publish();
        return;
      }
    }

    if (me?.role === "GUEST") {
      if (remote.some((participant) => participant.role === "OWNER")) {
        ownerSeen = true;
      }
      if (ownerSeen && !remote.some((participant) => participant.role === "OWNER")) {
        hostLost = true;
        guestSession?.dispose();
        guestSession = null;
      }
    }

    if (me?.role === "OWNER" && ownerSession) {
      const world = ownerSession.getSnapshot().state;
      for (const seat of ["1", "2"] as const) {
        const player = world.players[seat];
        if (!player || player.id === me.id) continue;
        if (remote.some((participant) => participant.id === player.id)) {
          seatVacant.delete(player.id);
          continue;
        }
        if (!seatVacant.has(player.id)) {
          seatVacant.add(player.id);
          if (world.phase === "playing") {
            departurePaused = true;
            ownerSession.dispatch({ type: "PAUSE" });
          }
        }
      }

      if (
        departurePaused &&
        seatVacant.size === 0 &&
        world.phase === "paused" &&
        canResume(world, roster(), me.id)
      ) {
        departurePaused = false;
        ownerSession.dispatch({ type: "RESUME" });
      }
    }

    publish();
  };

  const handleDisplayMode = (mode: Free4TalkDisplayMode | null) => {
    displayMode = mode;
    if (me?.role === "OWNER" && ownerSession) {
      const world = ownerSession.getSnapshot().state;
      if (mode === "MINIMIZED" && world.phase === "playing") {
        ownerSession.dispatch({ type: "PAUSE" });
      } else if (
        mode === "NORMAL" &&
        world.phase === "paused" &&
        !departurePaused &&
        canResume(world, roster(), me.id)
      ) {
        ownerSession.dispatch({ type: "RESUME" });
      }
    }
    publish();
  };

  const handleMe = (next: Free4TalkParticipant) => {
    if (startupTimer) {
      window.clearTimeout(startupTimer);
      startupTimer = 0;
    }
    me = next;
    if (next.role === "OWNER") {
      hostLost = false;
      ownerSeen = true;
      ensureOwnerSession();
    } else {
      ownerSeen = false;
      hostLost = false;
      seatVacant = new Set();
      departurePaused = false;
      requestBootstrap();
    }
    publish();
  };

  const handleReady = () => {
    ready = true;
    if (me?.role === "GUEST") requestBootstrap();
    if (me?.role === "OWNER") ensureOwnerSession();
    publish();
  };

  const handleMessage = ({ data }: { from: string; data: unknown }) => {
    if (isBootstrapResponse(data)) handleBootstrapResponse(data);
    else if (isBootstrapRequest(data)) handleBootstrapRequest(data);
  };

  const onMe = (event: Event) => {
    const detail = (event as CustomEvent<{ from: string; data: Free4TalkParticipant }>)
      .detail;
    if (detail?.data) handleMe(detail.data);
  };
  const onParticipants = (event: Event) => {
    const detail = (event as CustomEvent<{ from: string; data: Free4TalkParticipant[] }>)
      .detail;
    if (Array.isArray(detail?.data)) handleRemoteParticipants(detail.data);
  };
  const onDisplayMode = (event: Event) => {
    const detail = (event as CustomEvent<{ from: string; data: Free4TalkDisplayMode }>)
      .detail;
    handleDisplayMode(detail?.data ?? null);
  };
  const onReady = () => handleReady();

  const unsubscribeTransport = transport.subscribe(handleMessage);
  window.addEventListener("free4talk:me", onMe);
  window.addEventListener("free4talk:participant-list", onParticipants);
  window.addEventListener("free4talk:display-mode", onDisplayMode);
  window.addEventListener("free4talk:ready", onReady);

  const readyTimer = window.setTimeout(() => client.sendReady(), 1000);
  const ownerTick = window.setInterval(() => {
    if (ownerSession && me?.role === "OWNER") ownerSession.tick();
  }, 16);
  startupTimer = window.setTimeout(() => {
    if (!me && !error) {
      error = "Open this app inside a Free4Talk room to play multiplayer.";
      publish();
    }
  }, 2500);
  const bootstrapTimer = window.setInterval(() => {
    if (
      me?.role === "GUEST" &&
      guestSession &&
      now() - lastSnapshotAt > 10000
    ) {
      guestSession.dispose();
      guestSession = null;
      bootstrapRequestId = null;
      bootstrapOwnerId = null;
    }
    requestBootstrap();
  }, 5000);

  publish();

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sendAction(action: GameAction) {
      if (ownerSession) ownerSession.dispatch(action);
      else if (guestSession) guestSession.dispatch(action);
    },
    dispose() {
      window.clearTimeout(readyTimer);
      window.clearTimeout(startupTimer);
      window.clearInterval(ownerTick);
      window.clearInterval(bootstrapTimer);
      window.removeEventListener("free4talk:me", onMe);
      window.removeEventListener("free4talk:participant-list", onParticipants);
      window.removeEventListener("free4talk:display-mode", onDisplayMode);
      window.removeEventListener("free4talk:ready", onReady);
      unsubscribeTransport();
      ownerSession?.dispose();
      guestSession?.dispose();
      ownerSession = null;
      guestSession = null;
      listeners.clear();
    },
  };
}