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

export const useScriptStore = defineStore("script", () => {
  const instances = reactive<Record<string, ScriptInstanceState>>({});
  const wsStatusMap = reactive<Record<string, WsStatus>>({});
  const logBuffers = new Map<string, LogBuffer>();
  const initialized = ref(false);

  function ensureInstance(name: string): ScriptInstanceState {
    if (!instances[name]) {
      instances[name] = {
        name,
        state: "updating",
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
        inst.state = parseScriptState(data.state);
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
    wsManager.connect(
      name,
      oasApi.getAddress(),
      (msg) => handleWsMessage(name, msg),
      (status) => {
        wsStatusMap[name] = status;
      },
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
  }

  function resetAll(): void {
    wsManager.closeAll();
    for (const buf of logBuffers.values()) {
      buf.dispose();
    }
    logBuffers.clear();
    for (const key of Object.keys(instances)) {
      delete instances[key];
    }
    for (const key of Object.keys(wsStatusMap)) {
      delete wsStatusMap[key];
    }
    initialized.value = false;
  }

  return {
    instances,
    wsStatusMap,
    initialized,
    ensureInstance,
    getLogBuffer,
    connectScript,
    initAllScripts,
    startScript,
    stopScript,
    toggleScript,
    canMutateConfig,
    disconnectScript,
    removeScript,
    resetAll,
  };
});
