import { create } from "zustand";
import { persist } from "zustand/middleware";

interface GameStore {
  best: number;
  muted: boolean;
  setBest: (b: number) => void;
  toggleMuted: () => void;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      best: 0,
      muted: false,
      setBest: (b) => set({ best: b }),
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
    }),
    { name: "antjump-store" }
  )
);
