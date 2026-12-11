import { defineStore } from "pinia";
import { reactive, ref } from "vue";
import { oasApi } from "@/services/oas-api";
import { wsManager } from "@/services/ws-manager";
import { LogBuffer } from "@/services/log-buffer";
import {
  parseScriptState,
  type ScriptInstanceState,
  type TaskItem,
  type WsStatus,
} from "@/types/script";

export type BulkQuickScheduleMode = "none" | "runNow" | "waitNow";
export type BulkQuickScheduleResult =
  | "completed"
  | "timedOut"
  | "failed"
  | "skipped";

export const BULK_QUICK_SCHEDULE_TIMEOUT_MS = 5000;

export function formatScheduleDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export const useScriptStore = defineStore("script", () => {
  const instances = reactive<Record<string, ScriptInstanceState>>({});
  const wsStatusMap = reactive<Record<string, WsStatus>>({});
  const bulkScheduleModeMap = reactive<Record<string, BulkQuickScheduleMode>>({});
  const logBuffers = new Map<string, LogBuffer>();
  const wsHandlers = new Map<
    string,
    { onMessage: (msg: string) => void; onStatus: (status: WsStatus) => void }
  >();
  const initialized = ref(false);

  function ensureInstance(name: string): ScriptInstanceState {
    if (!instances[name]) {
      instances[name] = {
        name,
        state: "updating",
        startedAt: null,
        runningTask: null,
        pendingTasks: [],
        waitingTasks: [],
      };
    }
    if (!logBuffers.has(name)) {
      const buf = new LogBuffer();
      buf.start();
      logBuffers.set(name, buf);
    }
    if (!wsStatusMap[name]) {
      wsStatusMap[name] = "closed";
    }
    return instances[name];
  }

  function getLogBuffer(name: string): LogBuffer {
    ensureInstance(name);
    return logBuffers.get(name)!;
  }

  function handleWsMessage(name: string, message: string): void {
    const inst = ensureInstance(name);
    const trimmed = message.trim();

    if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
      getLogBuffer(name).push(message);
      return;
    }

    try {
      const data = JSON.parse(trimmed) as Record<string, unknown>;
      if ("state" in data) {
        const nextState = parseScriptState(data.state);
        if (nextState === "running" && inst.state !== "running") {
          inst.startedAt = Date.now();
        } else if (nextState !== "running") {
          inst.startedAt = null;
        }
        inst.state = nextState;
        return;
      }
      if ("schedule" in data && data.schedule && typeof data.schedule === "object") {
        const schedule = data.schedule as Record<string, unknown>;
        const rawRunning = schedule.running as Record<string, unknown> | undefined;
        const rawPending = Array.isArray(schedule.pending) ? schedule.pending : [];
        const rawWaiting = Array.isArray(schedule.waiting) ? schedule.waiting : [];

        inst.runningTask =
          rawRunning && typeof rawRunning.name === "string" && rawRunning.name.length > 0
            ? {
                taskName: rawRunning.name,
                nextRun: String(rawRunning.next_run ?? ""),
              }
            : null;

        inst.pendingTasks = rawPending.map(
          (e: Record<string, unknown>): TaskItem => ({
            taskName: String(e.name ?? ""),
            nextRun: String(e.next_run ?? ""),
          })
        );
        inst.waitingTasks = rawWaiting.map(
          (e: Record<string, unknown>): TaskItem => ({
            taskName: String(e.name ?? ""),
            nextRun: String(e.next_run ?? ""),
          })
        );
      }
    } catch {
      getLogBuffer(name).push(message);
    }
  }

  function connectScript(name: string, force = false): void {
    ensureInstance(name);
    let handlers = wsHandlers.get(name);
    if (!handlers) {
      handlers = {
        onMessage: (msg: string) => handleWsMessage(name, msg),
        onStatus: (status: WsStatus) => {
          wsStatusMap[name] = status;
          if (
            (status === "error" || status === "closed") &&
            instances[name]?.state === "running"
          ) {
            instances[name].state = "inactive";
            instances[name].startedAt = null;
          }
        },
      };
      wsHandlers.set(name, handlers);
    }
    wsManager.connect(
      name,
      oasApi.getAddress(),
      handlers.onMessage,
      handlers.onStatus,
      force
    );
  }

  async function initAllScripts(): Promise<void> {
    const scripts = await oasApi.getScriptList();
    for (const name of scripts) {
      connectScript(name);
    }
    initialized.value = true;
  }

  function startScript(name: string): void {
    connectScript(name);
    getLogBuffer(name).clear();
    wsManager.send(name, "start");
    wsManager.send(name, "get_state");
  }

  function stopScript(name: string): void {
    if (!instances[name]) return;
    wsManager.send(name, "stop");
  }

  function toggleScript(name: string): void {
    const inst = ensureInstance(name);
    if (inst.state === "running") {
      stopScript(name);
    } else {
      startScript(name);
    }
  }

  function canMutateConfig(name: string): boolean {
    const inst = instances[name];
    return !(inst && inst.state === "running");
  }

  function requestScheduleRefresh(name: string): void {
    wsManager.send(name, "get_schedule");
  }

  function canQuickScheduleTask(
    scriptName: string,
    taskName: string,
    runNow = true
  ): boolean {
    const normalized = taskName.trim();
    if (!normalized) return false;
    const inst = instances[scriptName];
    if (!inst) return false;
    if (!runNow) return true;
    const isRunning = inst.state === "running";
    const runningName = inst.runningTask?.taskName.trim() ?? "";
    return !isRunning || runningName !== normalized;
  }

  function quickSchedulableTaskNames(
    scriptName: string,
    runNow = true
  ): string[] {
    const inst = instances[scriptName];
    if (!inst) return [];
    const names: string[] = [];
    const seen = new Set<string>();
    const add = (raw?: string | null) => {
      const task = (raw ?? "").trim();
      if (!task || seen.has(task)) return;
      if (!canQuickScheduleTask(scriptName, task, runNow)) return;
      seen.add(task);
      names.push(task);
    };
    add(inst.runningTask?.taskName);
    for (const item of inst.pendingTasks) add(item.taskName);
    for (const item of inst.waitingTasks) add(item.taskName);
    return names;
  }

  function getBulkScheduleMode(scriptName: string): BulkQuickScheduleMode {
    return bulkScheduleModeMap[scriptName] ?? "none";
  }

  async function updateTaskNextRun(
    scriptName: string,
    taskName: string,
    nextRun: string
  ): Promise<boolean> {
    const source = scriptName.trim();
    const task = taskName.trim();
    const dt = nextRun.trim();
    if (!source || !task || !dt) return false;
    const ok = await oasApi.putScriptArg(
      source,
      task,
      "scheduler",
      "next_run",
      "next_run",
      dt
    );
    if (ok) {
      requestScheduleRefresh(source);
    }
    return ok;
  }

  async function quickScheduleTask(
    scriptName: string,
    taskName: string,
    runNow: boolean
  ): Promise<boolean> {
    const source = scriptName.trim();
    const task = taskName.trim();
    if (!source || !task) return false;
    if (!runNow) {
      const synced = await oasApi.syncScriptTaskNextRun(source, task, "");
      if (synced) {
        requestScheduleRefresh(source);
        return true;
      }
      return false;
    }
    const yesterday = new Date(Date.now() - 86_400_000);
    return updateTaskNextRun(source, task, formatScheduleDateTime(yesterday));
  }

  async function toggleTaskEnabled(
    scriptName: string,
    taskName: string,
    enable: boolean
  ): Promise<boolean> {
    const source = scriptName.trim();
    const task = taskName.trim();
    if (!source || !task) return false;
    const ok = await oasApi.putScriptArg(
      source,
      task,
      "scheduler",
      "enable",
      "boolean",
      enable
    );
    if (ok) {
      requestScheduleRefresh(source);
    }
    return ok;
  }

  async function bulkQuickScheduleTasks(
    scriptName: string,
    runNow: boolean,
    timeoutMs = BULK_QUICK_SCHEDULE_TIMEOUT_MS
  ): Promise<BulkQuickScheduleResult> {
    const source = scriptName.trim();
    if (!source) return "skipped";
    if (getBulkScheduleMode(source) !== "none") return "skipped";

    const taskNames = quickSchedulableTaskNames(source, runNow);
    if (taskNames.length === 0) return "skipped";

    bulkScheduleModeMap[source] = runNow ? "runNow" : "waitNow";

    const runAll = async (): Promise<boolean> => {
      let allSuccess = true;
      for (const taskName of taskNames) {
        try {
          const ok = await quickScheduleTask(source, taskName, runNow);
          allSuccess = ok && allSuccess;
        } catch {
          allSuccess = false;
        }
      }
      return allSuccess;
    };

    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const result = await Promise.race<boolean | null>([
        runAll(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), timeoutMs);
        }),
      ]);
      if (result === null) return "timedOut";
      return result ? "completed" : "failed";
    } finally {
      if (timer !== null) clearTimeout(timer);
      bulkScheduleModeMap[source] = "none";
    }
  }

  function disconnectScript(name: string): void {
    wsManager.close(name);
    wsStatusMap[name] = "closed";
  }

  function removeScript(name: string): void {
    disconnectScript(name);
    const buf = logBuffers.get(name);
    if (buf) {
      buf.dispose();
      logBuffers.delete(name);
    }
    delete instances[name];
    delete wsStatusMap[name];
    delete bulkScheduleModeMap[name];
    wsHandlers.delete(name);
  }

  function resetAll(): void {
    wsManager.closeAll();
    for (const buf of logBuffers.values()) {
      buf.dispose();
    }
    logBuffers.clear();
    wsHandlers.clear();
    for (const key of Object.keys(instances)) {
      delete instances[key];
    }
    for (const key of Object.keys(wsStatusMap)) {
      delete wsStatusMap[key];
    }
    for (const key of Object.keys(bulkScheduleModeMap)) {
      delete bulkScheduleModeMap[key];
    }
    initialized.value = false;
  }

  return {
    instances,
    wsStatusMap,
    bulkScheduleModeMap,
    initialized,
    ensureInstance,
    getLogBuffer,
    connectScript,
    initAllScripts,
    startScript,
    stopScript,
    toggleScript,
    canMutateConfig,
    requestScheduleRefresh,
    canQuickScheduleTask,
    quickSchedulableTaskNames,
    getBulkScheduleMode,
    updateTaskNextRun,
    quickScheduleTask,
    toggleTaskEnabled,
    bulkQuickScheduleTasks,
    disconnectScript,
    removeScript,
    resetAll,
  };
});
