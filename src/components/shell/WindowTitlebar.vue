<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { Minus, Square, Copy, X } from "lucide-vue-next";

defineProps<{
  withRail?: boolean;
  breadcrumb?: string;
}>();

const platform = ref<"macos" | "windows" | "other">("other");
const isMaximized = ref(false);
let unlistenResize: (() => void) | null = null;

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function detectPlatform(): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = await invoke<string>("get_platform");
      if (res === "macos" || res === "windows") {
        platform.value = res;
        return;
      }
    } catch {
      // Fallback below
    }
  }
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) {
    platform.value = "macos";
  } else if (ua.includes("win")) {
    platform.value = "windows";
  }
}

async function syncMaximized(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    isMaximized.value = await getCurrentWindow().isMaximized();
  } catch {
    // Ignore outside Tauri window context
  }
}

async function handleMinimize(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

async function handleToggleMaximize(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().toggleMaximize();
  await syncMaximized();
}

async function handleClose(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}

onMounted(async () => {
  await detectPlatform();
  if (platform.value === "windows" && isTauriRuntime()) {
    await syncMaximized();
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      unlistenResize = await getCurrentWindow().onResized(() => {
        void syncMaximized();
      });
    } catch {
      // Ignore
    }
  }
});

onUnmounted(() => {
  unlistenResize?.();
});
</script>

<template>
  <header
    class="window-titlebar"
    :class="{ 'window-titlebar--with-rail': withRail }"
    role="banner"
  >
    <div
      v-if="withRail"
      class="window-titlebar__rail-slot"
      data-tauri-drag-region
    />
    <div
      class="window-titlebar__main-slot"
      :class="{
        'window-titlebar__main-slot--mac-pad':
          !withRail && platform === 'macos',
      }"
      data-tauri-drag-region
    >
      <div class="window-titlebar__drag" data-tauri-drag-region>
        <span
          v-if="breadcrumb"
          class="window-titlebar__crumb"
          data-tauri-drag-region
        >
          {{ breadcrumb }}
        </span>
      </div>
      <div
        v-if="platform === 'windows'"
        class="window-titlebar__win-controls"
        aria-label="Window controls"
      >
        <button
          class="window-ctrl-btn"
          type="button"
          aria-label="Minimize"
          title="Minimize"
          @click="handleMinimize"
        >
          <Minus :size="16" :stroke-width="1.8" />
        </button>
        <button
          class="window-ctrl-btn"
          type="button"
          :aria-label="isMaximized ? 'Restore' : 'Maximize'"
          :title="isMaximized ? 'Restore' : 'Maximize'"
          @click="handleToggleMaximize"
        >
          <Copy v-if="isMaximized" :size="14" :stroke-width="1.8" />
          <Square v-else :size="14" :stroke-width="1.8" />
        </button>
        <button
          class="window-ctrl-btn window-ctrl-btn--close"
          type="button"
          aria-label="Close"
          title="Close"
          @click="handleClose"
        >
          <X :size="16" :stroke-width="1.8" />
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.window-titlebar__main-slot--mac-pad {
  padding-left: 84px;
}

.window-titlebar__crumb {
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  padding-left: 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
