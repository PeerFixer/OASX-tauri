export type ArgumentType =
  | "boolean"
  | "string"
  | "multi_line"
  | "number"
  | "integer"
  | "enum"
  | "date_time"
  | "time_delta"
  | "time"
  | string;

export interface ArgumentItem {
  name: string;
  value: unknown;
  type: ArgumentType;
  description?: string | null;
  enumEnum?: string[];
  minimum?: number | null;
  maximum?: number | null;
  defaultValue?: unknown;
}

export interface ArgumentGroup {
  groupName: string;
  members: ArgumentItem[];
}

export function ensureTimeDeltaString(value: unknown): string {
  if (typeof value === "string" && /^\d{2}\s\d{2}:\d{2}:\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const totalSeconds = Math.max(0, Math.trunc(value));
    const days = Math.min(99, Math.floor(totalSeconds / 86400));
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${pad2(days)} ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parts = value.trim().split(/\D+/).filter(Boolean);
    if (parts.length >= 4) {
      return `${pad2(Number(parts[0]))} ${pad2(Number(parts[1]))}:${pad2(Number(parts[2]))}:${pad2(Number(parts[3]))}`;
    }
  }
  return "00 00:00:00";
}

export function ensureDateTimeString(value: unknown): string {
  if (typeof value === "string" && value.trim().length > 0) {
    const parts = value.trim().split(/\D+/).filter(Boolean);
    if (parts.length >= 6) {
      return `${parts[0].padStart(4, "0")}-${pad2(Number(parts[1]))}-${pad2(Number(parts[2]))} ${pad2(Number(parts[3]))}:${pad2(Number(parts[4]))}:${pad2(Number(parts[5]))}`;
    }
  }
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
}

export function ensureTimeString(value: unknown): string {
  if (typeof value === "string" && value.trim().length > 0) {
    const parts = value.trim().split(/\D+/).filter(Boolean);
    if (parts.length >= 3) {
      return `${pad2(Number(parts[0]))}:${pad2(Number(parts[1]))}:${pad2(Number(parts[2]))}`;
    }
  }
  return "00:00:00";
}

export function pad2(num: number): string {
  const safe = Number.isFinite(num) ? Math.max(0, Math.trunc(num)) : 0;
  return safe < 10 ? `0${safe}` : String(safe);
}
