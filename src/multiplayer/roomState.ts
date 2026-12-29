import type { Free4TalkParticipant } from "./free4TalkTypes";
import type { Phase, Seat, WorldState } from "../utils/starDefender.ts";

export type RoomStatus =
  | "connecting"
  | "lobby"
  | "playing"
  | "paused"
  | "over"
  | "host-lost"
  | "error";

export function rosterWithLocal(
  remote: Free4TalkParticipant[],
  me: Free4TalkParticipant | null,
): Free4TalkParticipant[] {
  if (!me) return remote;
  return [me, ...remote.filter((participant) => participant.id !== me.id)];
}

export function localSeat(
  state: WorldState | null,
  playerId: string | null,
): Seat | null {
  if (!state || !playerId) return null;
  if (state.players["1"]?.id === playerId) return "1";
  if (state.players["2"]?.id === playerId) return "2";
  return null;
}

export function canResume(
  state: WorldState | null,
  participants: Free4TalkParticipant[],
  playerId: string | null,
): boolean {
  if (!state || state.phase !== "paused") return false;
  const playerOne = state.players["1"];
  const playerTwo = state.players["2"];
  if (!playerOne || !playerTwo) return false;
  if (playerOne.eliminated || playerTwo.eliminated) return false;
  if (!playerId) return false;
  const ids = new Set(participants.map((participant) => participant.id));
  return ids.has(playerOne.id) && ids.has(playerTwo.id) && ids.has(playerId);
}

export function phaseOf(snapshot: WorldState | null): Phase | null {
  return snapshot?.phase ?? null;
}

export function isSeated(state: WorldState | null, playerId: string | null): boolean {
  return localSeat(state, playerId) !== null;
}