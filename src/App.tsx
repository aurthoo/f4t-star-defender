import { useEffect, useRef } from "react";
import "./App.css";
import StarDefender from "./components/StarDefender";
import {
  useFree4TalkStore,
  type Free4TalkDisplayMode,
  type Free4TalkParticipant,
} from "./store/free4talkStore";
import { useGameStore } from "./store/gameStore";

type Free4TalkEvent<T> = CustomEvent<{ from: string; data: T }>;

function App() {
  const free4TalkRef = useRef<ReturnType<typeof window.Free4Talk> | null>(null);
  const mutedBeforeMinimizeRef = useRef(false);
  const hasMinimizedRef = useRef(false);
  const { best: gameBest } = useGameStore((s) => s);

  useEffect(() => {
    // Sync game best score to Free4Talk store
    useFree4TalkStore.getState().setMyBestScore(gameBest);
  }, [gameBest]);

  useEffect(() => {
    // Free4Talk integration
    const free4Talk =
      free4TalkRef.current ?? (free4TalkRef.current = window.Free4Talk());

    const unregister = () => {
      window.removeEventListener("free4talk:me", onMe);
      window.removeEventListener(
        "free4talk:participant-list",
        onParticipantList,
      );
      window.removeEventListener("free4talk:display-mode", onDisplayMode);
      window.removeEventListener("free4talk:ready", onReady);
      window.removeEventListener("free4talk:message", onMessage);
    };

    const onMe = (event: Event) => {
      const { from, data: me } = (event as Free4TalkEvent<Free4TalkParticipant>)
        .detail;
      useFree4TalkStore.getState().setMe(me);
      console.info("FROM", from, "me", me);
    };

    const onParticipantList = (event: Event) => {
      const { from, data: participantList } = (
        event as Free4TalkEvent<Free4TalkParticipant[]>
      ).detail;
      useFree4TalkStore.getState().setParticipantList(participantList);
      console.info("FROM", from, "participantList", participantList);
    };

    const onDisplayMode = (event: Event) => {
      const { from, data: displayMode } = (
        event as Free4TalkEvent<Free4TalkDisplayMode>
      ).detail;
      useFree4TalkStore.getState().setDisplayMode(displayMode);
      if (displayMode === "MINIMIZED") {
        mutedBeforeMinimizeRef.current = useGameStore.getState().muted;
        hasMinimizedRef.current = true;
        useGameStore.getState().setMuted(true);
      } else if (hasMinimizedRef.current) {
        useGameStore.getState().setMuted(mutedBeforeMinimizeRef.current);
        hasMinimizedRef.current = false;
      }
      console.info("FROM", from, "display-mode", displayMode);
    };

    const onReady = (event: Event) => {
      const detail = (event as Free4TalkEvent<unknown>).detail;
      useFree4TalkStore.getState().setReady(true);
      console.info("FREE4TALK READY", detail);
    };

    const onMessage = (event: Event) => {
      const { from, data: message } = (event as Free4TalkEvent<string>).detail;
      console.info("MESSAGE from", from, ":", message);
    };

    window.addEventListener("free4talk:me", onMe);
    window.addEventListener("free4talk:participant-list", onParticipantList);
    window.addEventListener("free4talk:display-mode", onDisplayMode);
    window.addEventListener("free4talk:ready", onReady);
    window.addEventListener("free4talk:message", onMessage);

    // Send ready after a short delay to allow Free4Talk to initialize
    const timeoutId = setTimeout(() => {
      free4Talk.sendReady();
    }, 1000);

    return () => {
      clearTimeout(timeoutId);
      unregister();
    };
  }, []);

  return (
    <>
      <main>
        <StarDefender />
      </main>
      <div className="footer">Made by Aurtho · v1.0.0</div>
    </>
  );
}

export default App;
