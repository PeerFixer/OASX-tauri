import { defineStore } from "pinia";
import { markRaw, ref } from "vue";
import { STORAGE_KEYS } from "@/constants/endpoints";
import { LogBuffer } from "@/services/log-buffer";
import { readStorage, writeStorage } from "@/services/storage";
import {
  getServerStatus,
  listenServerLog,
  listenServerState,
  readDeployYaml,
  startOasServer,
  stopOasServer,
  validateOasRoot,
  writeDeployYaml,
} from "@/services/tauri-bridge";
import type { RuntimeValidationResult } from "@/types/server";

export const useServerStore = defineStore("server", () => {
  const rootPath = ref("");
  const validation = ref<RuntimeValidationResult>({
    valid: false,
    root: "",
    python: null,
    git: null,
    adb: null,
    error: null,
  });
  const deployYaml = ref("");
  const deployError = ref<string | null>(null);
  const savingDeploy = ref(false);
  const running = ref(false);
  const phase = ref<"idle" | "installer" | "server" | string>("idle");

  const logBuffer = markRaw(new LogBuffer());
  let listenersBound = false;
  let unlistenLog: (() => void) | null = null;
  let unlistenState: (() => void) | null = null;

  async function init(): Promise<void> {
    logBuffer.start();

    if (!listenersBound) {
      listenersBound = true;
      unlistenLog = await listenServerLog((payload) => {
        logBuffer.push(payload.line);
      });
      unlistenState = await listenServerState((payload) => {
        running.value = payload.running;
        phase.value = payload.phase;
      });
    }

    const status = await getServerStatus();
    running.value = status.running;
    phase.value = status.phase;

    const savedRoot = await readStorage<string>(STORAGE_KEYS.rootPathServer, "");
    if (savedRoot) {
      await setRootPath(savedRoot);
    }
  }

  async function setRootPath(nextRoot: string): Promise<void> {
    rootPath.value = nextRoot;
    await writeStorage(STORAGE_KEYS.rootPathServer, nextRoot);
    await refreshValidationAndYaml();
  }

  async function refreshValidationAndYaml(): Promise<void> {
    if (!rootPath.value.trim()) {
      validation.value = {
        valid: false,
        root: "",
        python: null,
        git: null,
        adb: null,
        error: null,
      };
      deployYaml.value = "";
      deployError.value = null;
      return;
    }

    const res = await validateOasRoot(rootPath.value);
    validation.value = res;
    if (!res.valid && res.error) {
      logBuffer.push(`ERROR: ${res.error}`);
    }

    try {
      deployYaml.value = await readDeployYaml(rootPath.value);
      deployError.value = null;
    } catch (err) {
      deployYaml.value = "";
      deployError.value = err instanceof Error ? err.message : String(err);
    }
  }

  async function saveDeploy(content: string): Promise<boolean> {
    savingDeploy.value = true;
    deployYaml.value = content;
    try {
      const res = await writeDeployYaml(rootPath.value, content);
      validation.value = res;
      deployError.value = null;
      if (!res.valid && res.error) {
        logBuffer.push(`ERROR: ${res.error}`);
      }
      return true;
    } catch (err) {
      deployError.value = err instanceof Error ? err.message : String(err);
      logBuffer.push(`ERROR: ${deployError.value}`);
      return false;
    } finally {
      savingDeploy.value = false;
    }
  }

  async function startServer(): Promise<boolean> {
    if (running.value) return false;
    logBuffer.clear();
    await refreshValidationAndYaml();
    if (!validation.value.valid) {
      return false;
    }
    try {
      await startOasServer(rootPath.value);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logBuffer.push(`ERROR: ${msg}`);
      return false;
    }
  }

  async function stopServer(): Promise<void> {
    await stopOasServer();
    running.value = false;
    phase.value = "idle";
  }

  function dispose(): void {
    unlistenLog?.();
    unlistenState?.();
    unlistenLog = null;
    unlistenState = null;
    listenersBound = false;
    logBuffer.dispose();
  }

  return {
    rootPath,
    validation,
    deployYaml,
    deployError,
    savingDeploy,
    running,
    phase,
    logBuffer,
    init,
    setRootPath,
    refreshValidationAndYaml,
    saveDeploy,
    startServer,
    stopServer,
    dispose,
  };
});
