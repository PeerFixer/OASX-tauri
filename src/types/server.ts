export interface RuntimeValidationResult {
  valid: boolean;
  root: string;
  python: string | null;
  git: string | null;
  adb: string | null;
  error: string | null;
}

export interface ServerLogPayload {
  line: string;
}

export interface ServerStatusPayload {
  running: boolean;
  phase: "idle" | "installer" | "server" | string;
}
