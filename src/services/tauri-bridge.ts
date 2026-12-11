import type {
  RuntimeValidationResult,
  ServerLogPayload,
  ServerStatusPayload,
} from "@/types/server";

export function isTauriEnvironment(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getPlatform(): Promise<"macos" | "windows" | "other"> {
  if (isTauriEnvironment()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = await invoke<string>("get_platform");
      if (res === "macos" || res === "windows") return res;
    } catch {
      // Fallback below
    }
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent.toLowerCase() : "";
  if (ua.includes("mac")) return "macos";
  if (ua.includes("win")) return "windows";
  return "other";
}

export async function pickDirectory(title?: string): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title,
  });
  return typeof selected === "string" ? selected : null;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriEnvironment()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function revealPathDir(path: string): Promise<void> {
  if (!isTauriEnvironment()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("reveal_path_dir", { path });
}

export async function validateOasRoot(
  root: string
): Promise<RuntimeValidationResult> {
  if (!isTauriEnvironment()) {
    return {
      valid: false,
      root,
      python: null,
      git: null,
      adb: null,
      error: "Tauri desktop runtime is required to validate local OAS paths.",
    };
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<RuntimeValidationResult>("validate_oas_root", { root });
}

export async function readDeployYaml(root: string): Promise<string> {
  if (!isTauriEnvironment()) {
    throw new Error("Tauri desktop runtime is required to read deploy.yaml.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("read_deploy_yaml", { root });
}

export async function writeDeployYaml(
  root: string,
  content: string
): Promise<RuntimeValidationResult> {
  if (!isTauriEnvironment()) {
    throw new Error("Tauri desktop runtime is required to write deploy.yaml.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<RuntimeValidationResult>("write_deploy_yaml", {
    root,
    content,
  });
}

export async function startOasServer(root: string): Promise<void> {
  if (!isTauriEnvironment()) {
    throw new Error("Tauri desktop runtime is required to start OAS server.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("start_oas_server", { root });
}

export async function stopOasServer(): Promise<void> {
  if (!isTauriEnvironment()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("stop_oas_server");
}

export async function getServerStatus(): Promise<ServerStatusPayload> {
  if (!isTauriEnvironment()) {
    return { running: false, phase: "idle" };
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ServerStatusPayload>("get_server_status");
}

export async function listenServerLog(
  handler: (payload: ServerLogPayload) => void
): Promise<() => void> {
  if (!isTauriEnvironment()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<ServerLogPayload>("oas-server-log", (event) => {
    handler(event.payload);
  });
}

export async function listenServerState(
  handler: (payload: ServerStatusPayload) => void
): Promise<() => void> {
  if (!isTauriEnvironment()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<ServerStatusPayload>("oas-server-state", (event) => {
    handler(event.payload);
  });
}
