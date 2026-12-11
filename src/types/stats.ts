export type ScriptStatisticsMetric =
  | "totalDuration"
  | "runCount"
  | "battleCount"
  | "battleAvgDuration"
  | "avgRunDuration";

export type ScriptStatisticsSortField = "data" | "time";

export type ScriptStatisticsStreamState =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error";

export interface ScriptStatisticsDateList {
  scriptName: string;
  dates: string[];
}

export interface ScriptStatisticsBattleSummary {
  count: number;
  avgDurationSeconds: number;
}

export interface ScriptTaskRunRecord {
  startTime: string;
  endTime: string;
  durationSeconds: number;
  battle: ScriptStatisticsBattleSummary | null;
}

export interface ScriptTaskStats {
  taskName: string;
  runCount: number;
  totalDurationSeconds: number;
  battle: ScriptStatisticsBattleSummary | null;
  runs: ScriptTaskRunRecord[];
}

export interface ScriptStatisticsDay {
  scriptName: string;
  dateKey: string;
  totalRuntimeSeconds: number;
  totalTaskRunCount: number;
  totalBattleCount: number;
  tasks: Record<string, ScriptTaskStats>;
}

export interface ScriptStatisticsUpdate {
  scriptName: string;
  totalRuntimeSeconds: number;
  totalTaskRunCount: number;
  totalBattleCount: number;
  changedTasks: Record<string, ScriptTaskStats>;
  removedTasks: string[];
}

export function getTaskMetricValue(
  task: ScriptTaskStats,
  metric: ScriptStatisticsMetric
): number {
  switch (metric) {
    case "totalDuration":
      return task.totalDurationSeconds;
    case "runCount":
      return task.runCount;
    case "battleCount":
      return task.battle?.count ?? 0;
    case "battleAvgDuration":
      return task.battle?.avgDurationSeconds ?? 0;
    case "avgRunDuration":
      return task.runCount > 0 ? task.totalDurationSeconds / task.runCount : 0;
  }
}

export function formatStatsDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0s";
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return seconds < 10 && !Number.isInteger(seconds)
      ? `${seconds.toFixed(1)}s`
      : `${rounded}s`;
  }
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) {
    return `${h}h ${m}m ${s}s`;
  }
  return `${m}m ${s}s`;
}

export function formatClockTimeRange(startTime: string, endTime: string): string {
  const extract = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return "--:--:--";
    const parts = trimmed.split(/[T\s]/);
    const clock = parts.length >= 2 ? parts[1]! : trimmed;
    return clock.slice(0, 8);
  };
  return `${extract(startTime)} – ${extract(endTime)}`;
}

export function todayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
