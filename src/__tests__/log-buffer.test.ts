import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LogBuffer } from "@/services/log-buffer";

describe("LogBuffer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("flushes buffered lines on 50ms interval and caps at 200 lines when autoScroll is on", () => {
    const buf = new LogBuffer({ maxLines: 200, maxBuffer: 1000, maxBurst: 50, flushIntervalMs: 50 });
    for (let i = 1; i <= 260; i++) {
      buf.push(`line-${i}`);
    }
    vi.advanceTimersByTime(50 * 6);
    expect(buf.lines.value).toHaveLength(200);
    expect(buf.lines.value[0]).toBe("line-61");
    expect(buf.lines.value[199]).toBe("line-260");
    buf.dispose();
  });

  it("keeps up to 1000 lines when autoScroll is paused and prunes overflow", () => {
    const buf = new LogBuffer({ maxLines: 200, maxBuffer: 1000, maxBurst: 50, flushIntervalMs: 50 });
    buf.setAutoScroll(false);
    for (let i = 1; i <= 1150; i++) {
      buf.push(`entry-${i}`);
    }
    vi.advanceTimersByTime(50 * 25);
    expect(buf.lines.value).toHaveLength(1000);
    expect(buf.lines.value[0]).toBe("entry-151");
    expect(buf.lines.value[999]).toBe("entry-1150");

    buf.setAutoScroll(true);
    expect(buf.lines.value).toHaveLength(200);
    expect(buf.lines.value[0]).toBe("entry-951");
    buf.dispose();
  });
});
