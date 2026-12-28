import { create } from "zustand";

export interface Free4TalkParticipant {
  id: string;
  role: "OWNER" | "GUEST";
}

export type Free4TalkDisplayMode = "NORMAL" | "MINIMIZED";

interface Free4TalkStore {
  me: Free4TalkParticipant | null;
  participantList: Free4TalkParticipant[];
  participantScores: Record<string, number>; // id → best height in meters
  displayMode: Free4TalkDisplayMode | null;
  isReady: boolean;
  myBestHeight: number; // local player's best height in pixels (for sharing)
  setMe: (me: Free4TalkParticipant | null) => void;
  setParticipantList: (participantList: Free4TalkParticipant[]) => void;
  setParticipantScore: (id: string, score: number) => void;
  setMyBestHeight: (height: number) => void;
  setDisplayMode: (displayMode: Free4TalkDisplayMode | null) => void;
  setReady: (isReady: boolean) => void;
}

export const useFree4TalkStore = create<Free4TalkStore>()((set) => ({
  me: null,
  participantList: [],
  participantScores: {},
  myBestHeight: 0,
  displayMode: null,
  isReady: false,
  setMe: (me) => set({ me }),
  setParticipantList: (participantList) => set({ participantList }),
  setParticipantScore: (id, score) =>
    set((state) => {
      const scores = { ...state.participantScores };
      scores[id] = score;
      return { participantScores: scores };
    }),
  setMyBestHeight: (height) => set({ myBestHeight: height }),
  setDisplayMode: (displayMode) => set({ displayMode }),
  setReady: (isReady) => set({ isReady }),
}));
