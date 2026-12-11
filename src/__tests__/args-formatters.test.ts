import { describe, expect, it } from "vitest";
import {
  ensureDateTimeString,
  ensureTimeDeltaString,
  ensureTimeString,
} from "@/types/args";

describe("Argument temporal formatters", () => {
  it("converts numeric seconds to DD HH:mm:ss for time_delta", () => {
    expect(ensureTimeDeltaString(0)).toBe("00 00:00:00");
    expect(ensureTimeDeltaString(90061)).toBe("01 01:01:01");
    expect(ensureTimeDeltaString(3665.9)).toBe("00 01:01:05");
    expect(ensureTimeDeltaString("02 14:30:00")).toBe("02 14:30:00");
  });

  it("normalizes date_time and time strings", () => {
    expect(ensureDateTimeString("2026-12-11T09:05:03")).toBe(
      "2026-12-11 09:05:03"
    );
    expect(ensureTimeString("7:5:9")).toBe("07:05:09");
  });
});
