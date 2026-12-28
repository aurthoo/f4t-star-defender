interface Window {
  Free4Talk: () => {
    sendReady: () => void;
    sendMessage: (
      to: string | string[],
      data: unknown,
      options?: { protocol?: "TCP" | "UDP" },
    ) => void;
    sendTcpMessage: (to: string | string[], data: unknown) => void;
    sendUdpMessage: (to: string | string[], data: unknown) => void;
  };
}