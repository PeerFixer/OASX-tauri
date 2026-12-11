import type { WsStatus } from "@/types/script";
import { normalizeBaseAddress } from "./http";

export type WsMessageListener = (message: string) => void;
export type WsStatusListener = (status: WsStatus) => void;
export type WebSocketFactory = (url: string) => WebSocket;

export const WS_MAX_RECONNECT = 10;
export const WS_RECONNECT_INTERVAL_MS = 2000;

export class ManagedWebSocket {
  readonly name: string;
  readonly url: string;
  status: WsStatus = "connecting";

  private socket: WebSocket | null = null;
  private shouldReconnect = true;
  private reconnectCount = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingCommands: string[] = [];
  private readonly messageListeners = new Set<WsMessageListener>();
  private readonly statusListeners = new Set<WsStatusListener>();
  private readonly factory: WebSocketFactory;

  constructor(
    name: string,
    url: string,
    factory: WebSocketFactory = (u) => new WebSocket(u)
  ) {
    this.name = name;
    this.url = url;
    this.factory = factory;
  }

  addMessageListener(listener: WsMessageListener): void {
    this.messageListeners.add(listener);
  }

  addStatusListener(listener: WsStatusListener): void {
    this.statusListeners.add(listener);
  }

  clearListeners(): void {
    this.messageListeners.clear();
    this.statusListeners.clear();
  }

  connect(): void {
    this.clearReconnectTimer();
    this.shouldReconnect = true;
    this.setStatus("connecting");

    try {
      const ws = this.factory(this.url);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.reconnectCount = 0;
        this.setStatus("connected");
        if (this.pendingCommands.length > 0) {
          const queued = this.pendingCommands.splice(0);
          for (const cmd of queued) {
            try {
              ws.send(cmd);
            } catch {
              // Ignore failed flush
            }
          }
        }
      };

      ws.onmessage = (event) => {
        if (this.socket !== ws) return;
        if (typeof event.data === "string") {
          for (const listener of this.messageListeners) {
            listener(event.data);
          }
        }
      };

      ws.onerror = () => {
        if (this.socket !== ws) return;
        this.setStatus("error");
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.socket = null;
        this.scheduleReconnect();
      };
    } catch {
      this.setStatus("error");
      this.scheduleReconnect();
    }
  }

  send(command: "start" | "stop" | "get_state" | string): boolean {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(command);
      return true;
    }
    if (this.socket && this.socket.readyState === 0) {
      this.pendingCommands.push(command);
      return true;
    }
    return false;
  }

  close(allowReconnect = false): void {
    this.shouldReconnect = allowReconnect;
    this.pendingCommands = [];
    this.clearReconnectTimer();
    const ws = this.socket;
    this.socket = null;
    if (ws) {
      try {
        ws.close(1000, "normal close");
      } catch {
        // Ignore close errors
      }
    }
    this.setStatus("closed");
    if (!allowReconnect) {
      this.clearListeners();
    }
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect) {
      this.setStatus("closed");
      return;
    }
    this.reconnectCount += 1;
    if (this.reconnectCount > WS_MAX_RECONNECT) {
      this.setStatus("error");
      return;
    }
    this.setStatus("reconnecting");
    this.clearReconnectTimer();
    this.reconnectTimer = globalThis.setTimeout(() => {
      if (this.shouldReconnect) {
        this.connect();
      }
    }, WS_RECONNECT_INTERVAL_MS);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      globalThis.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setStatus(next: WsStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }
}

export class WebSocketManager {
  private readonly clients = new Map<string, ManagedWebSocket>();
  private readonly factory: WebSocketFactory;

  constructor(factory?: WebSocketFactory) {
    this.factory = factory ?? ((u) => new WebSocket(u));
  }

  connect(
    name: string,
    address: string,
    listener?: WsMessageListener,
    statusListener?: WsStatusListener,
    force = false
  ): ManagedWebSocket {
    const existing = this.clients.get(name);
    if (existing && !force) {
      if (listener) existing.addMessageListener(listener);
      if (statusListener) existing.addStatusListener(statusListener);
      return existing;
    }
    if (existing && force) {
      existing.close(false);
      this.clients.delete(name);
    }

    const host = normalizeBaseAddress(address);
    const url = `ws://${host}/ws/${encodeURIComponent(name)}`;
    const client = new ManagedWebSocket(name, url, this.factory);
    if (listener) client.addMessageListener(listener);
    if (statusListener) client.addStatusListener(statusListener);
    this.clients.set(name, client);
    client.connect();
    return client;
  }

  send(name: string, command: "start" | "stop" | "get_state" | string): boolean {
    const client = this.clients.get(name);
    return client ? client.send(command) : false;
  }

  getStatus(name: string): WsStatus {
    return this.clients.get(name)?.status ?? "closed";
  }

  close(name: string): void {
    const client = this.clients.get(name);
    if (client) {
      client.close(false);
      this.clients.delete(name);
    }
  }

  closeAll(): void {
    for (const client of this.clients.values()) {
      client.close(false);
    }
    this.clients.clear();
  }
}

export const wsManager = new WebSocketManager();
