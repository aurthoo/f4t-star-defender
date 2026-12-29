import type { GameTransport } from "./session";

export interface Free4TalkClientLike {
  sendReady(): void;
  sendTcpMessage(to: string | readonly string[], data: unknown): void;
}

export interface Free4TalkTransport extends GameTransport {
  dispose(): void;
}

export function createFree4TalkTransport(
  client: Free4TalkClientLike,
): Free4TalkTransport {
  const subscribers = new Set<
    (message: { from: string; data: unknown }) => void
  >();

  const handleMessage = (event: Event) => {
    const detail = (
      event as CustomEvent<{ from?: string; data?: unknown }>
    ).detail;
    if (!detail || typeof detail.from !== "string") return;
    for (const subscriber of subscribers) {
      subscriber({ from: detail.from, data: detail.data });
    }
  };

  window.addEventListener("free4talk:message", handleMessage);

  return {
    send(to, payload) {
      const recipientList =
        typeof to === "string" ? to : Array.from(to).join("|");
      client.sendTcpMessage(recipientList, payload);
      return true;
    },
    subscribe(handler) {
      subscribers.add(handler);
      return () => {
        subscribers.delete(handler);
      };
    },
    dispose() {
      window.removeEventListener("free4talk:message", handleMessage);
      subscribers.clear();
    },
  };
}