import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import {
  WebSocketManager,
  wsManager,
  WS_MAX_RECONNECT,
  WS_RECONNECT_INTERVAL_MS,
} from "@/services/ws-manager";
import { useScriptStore } from "@/stores/script";

class MockWebSocket {
  static OPEN = 1;
  readyState = 0;
  url: string;
  sent: string[] = [];
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;

  constructor(url: string) {
    this.url = url;
  }

  emitOpen(): void {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.(new Event("open"));
  }

  emitMessage(data: string): void {
    this.onmessage?.({ data } as MessageEvent);
  }

  emitClose(): void {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
  }
}

describe("WebSocketManager", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = MockWebSocket;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("connects, delivers messages, sends commands, and stops reconnect on manual close", () => {
    const sockets: MockWebSocket[] = [];
    const manager = new WebSocketManager((url) => {
      const s = new MockWebSocket(url);
      sockets.push(s);
      return s as unknown as WebSocket;
    });

    const received: string[] = [];
    manager.connect("oas1", "127.0.0.1:22288", (msg) => received.push(msg));
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe("ws://127.0.0.1:22288/ws/oas1");

    sockets[0].emitOpen();
    expect(manager.getStatus("oas1")).toBe("connected");

    expect(manager.send("oas1", "start")).toBe(true);
    expect(sockets[0].sent).toEqual(["start"]);

    sockets[0].emitMessage('{"state":1}');
    expect(received).toEqual(['{"state":1}']);

    manager.close("oas1");
    vi.advanceTimersByTime(WS_RECONNECT_INTERVAL_MS * 3);
    expect(sockets).toHaveLength(1);
  });

  it("reconnects every 2s up to WS_MAX_RECONNECT times on unexpected close", () => {
    const sockets: MockWebSocket[] = [];
    const manager = new WebSocketManager((url) => {
      const s = new MockWebSocket(url);
      sockets.push(s);
      return s as unknown as WebSocket;
    });

    manager.connect("oas1", "127.0.0.1:22288");
    for (let i = 0; i <= WS_MAX_RECONNECT; i++) {
      sockets[sockets.length - 1].emitClose();
      vi.advanceTimersByTime(WS_RECONNECT_INTERVAL_MS);
    }

    // 1 initial + 10 retries = 11 sockets total
    expect(sockets).toHaveLength(WS_MAX_RECONNECT + 1);
    expect(manager.getStatus("oas1")).toBe("error");
  });

  it("does not duplicate log lines when scriptStore.connectScript is called multiple times", () => {
    setActivePinia(createPinia());
    const sockets: MockWebSocket[] = [];
    const origConnect = globalThis.WebSocket;
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = class extends MockWebSocket {
      constructor(url: string) {
        super(url);
        sockets.push(this);
      }
    };

    try {
      const scriptStore = useScriptStore();
      // Simulate initAllScripts -> switchScript -> startScript
      scriptStore.connectScript("oas1");
      scriptStore.connectScript("oas1");
      scriptStore.startScript("oas1");

      expect(sockets).toHaveLength(1);
      sockets[0].emitOpen();
      sockets[0].emitMessage("INFO     | 23:44:02.946 | Click (1162, 584)");

      vi.advanceTimersByTime(200);
      const buf = scriptStore.getLogBuffer("oas1");
      expect(buf.lines.value).toEqual(["INFO     | 23:44:02.946 | Click (1162, 584)"]);
      scriptStore.resetAll();
    } finally {
      wsManager.closeAll();
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = origConnect;
    }
  });
});
