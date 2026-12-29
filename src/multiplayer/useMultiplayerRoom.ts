import { useCallback, useEffect, useSyncExternalStore, useState } from "react";
import type { GameAction } from "../utils/starDefender.ts";
import {
  createRoomController,
  type RoomController,
  type RoomState,
} from "./roomController.ts";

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

export interface MultiplayerRoom extends RoomState {
  sendAction(action: GameAction): void;
}

export function useMultiplayerRoom() {
  const [controller, setController] = useState<RoomController | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);

  useEffect(() => {
    let created: RoomController | null = null;
    try {
      created = createRoomController();
      // The controller is an external store created once per mount; this effect
      // owns its lifecycle and disposes it on cleanup (including StrictMode).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setController(created);
    } catch (caught) {
      setStartupError(
        caught instanceof Error
          ? caught.message
          : "Could not start the room.",
      );
    }
    return () => {
      created?.dispose();
    };
  }, []);

  const subscribe = useCallback(
    (listener: () => void) => controller?.subscribe(listener) ?? (() => {}),
    [controller],
  );

  const snapshot = useSyncExternalStore(
    subscribe,
    () => controller?.getSnapshot() ?? EMPTY_STATE,
    () => controller?.getSnapshot() ?? EMPTY_STATE,
  );

  const sendAction = useCallback(
    (action: GameAction) => {
      controller?.sendAction(action);
    },
    [controller],
  );

  return {
    ...snapshot,
    error: startupError ?? snapshot.error,
    sendAction,
  };
}