import { ref, shallowRef } from "vue";

export interface LogBufferOptions {
  maxLines?: number;
  maxBuffer?: number;
  maxBurst?: number;
  flushIntervalMs?: number;
}

export class LogBuffer {
  readonly maxLines: number;
  readonly maxBuffer: number;
  readonly maxBurst: number;
  readonly flushIntervalMs: number;

  readonly lines = shallowRef<string[]>([]);
  readonly autoScroll = ref(true);
  readonly savedScrollTop = ref(0);

  private pending: string[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: LogBufferOptions = {}) {
    this.maxLines = options.maxLines ?? 200;
    this.maxBuffer = options.maxBuffer ?? 1000;
    this.maxBurst = options.maxBurst ?? 50;
    this.flushIntervalMs = options.flushIntervalMs ?? 50;
  }

  start(): void {
    if (this.timer !== null) return;
    this.timer = globalThis.setInterval(() => {
      this.flush();
    }, this.flushIntervalMs);
  }

  dispose(): void {
    if (this.timer !== null) {
      globalThis.clearInterval(this.timer);
      this.timer = null;
    }
  }

  push(line: string): void {
    this.pending.push(line);
    if (this.timer === null) {
      this.start();
    }
  }

  flush(): boolean {
    if (this.pending.length === 0) return false;

    let current = this.lines.value.slice();

    // Prune overflow across current + pending above maxBuffer
    const totalSize = current.length + this.pending.length;
    if (totalSize > this.maxBuffer) {
      let overflow = totalSize - this.maxBuffer;
      if (overflow > 0 && current.length > 0) {
        const dropFromCurrent = Math.min(overflow, current.length);
        current = current.slice(dropFromCurrent);
        overflow -= dropFromCurrent;
      }
      if (overflow > 0 && this.pending.length > 0) {
        const dropFromPending = Math.min(overflow, this.pending.length);
        this.pending.splice(0, dropFromPending);
      }
    }

    const burst = Math.min(this.maxBurst, Math.max(1, this.pending.length));
    const batch = this.pending.splice(0, burst);
    current.push(...batch);

    // When autoScroll is enabled, keep only the latest maxLines lines
    if (this.autoScroll.value && current.length > this.maxLines) {
      current = current.slice(current.length - this.maxLines);
    }

    this.lines.value = current;
    return true;
  }

  clear(): void {
    this.pending = [];
    this.lines.value = [];
    this.savedScrollTop.value = 0;
  }

  setAutoScroll(enabled: boolean): void {
    this.autoScroll.value = enabled;
    if (enabled && this.lines.value.length > this.maxLines) {
      this.lines.value = this.lines.value.slice(
        this.lines.value.length - this.maxLines
      );
    }
  }

  getAllText(): string {
    return this.lines.value.join("\n");
  }
}
