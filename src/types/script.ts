export type ScriptState = "inactive" | "running" | "warning" | "updating";

export function parseScriptState(value: unknown): ScriptState {
  switch (value) {
    case 0:
      return "inactive";
    case 1:
      return "running";
    case 2:
      return "warning";
    case 3:
      return "updating";
    default:
      return "inactive";
  }
}

export interface TaskItem {
  taskName: string;
  nextRun: string;
}

export interface SchedulePayload {
  running: TaskItem | null;
  pending: TaskItem[];
  waiting: TaskItem[];
}

export interface ScriptInstanceState {
  name: string;
  state: ScriptState;
  startedAt?: number | null;
  runningTask: TaskItem | null;
  pendingTasks: TaskItem[];
  waitingTasks: TaskItem[];
}

export type WsStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "closed"
  | "error";
