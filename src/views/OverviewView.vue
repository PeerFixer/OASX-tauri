<script setup lang="ts">
import { computed } from "vue";
import { Play, Square, SlidersHorizontal, Wifi, WifiOff } from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiBadge from "@/components/ui/UiBadge.vue";
import UiDataRow from "@/components/ui/UiDataRow.vue";
import LogPanel from "@/components/log/LogPanel.vue";
import { useAppStore } from "@/stores/app";
import { useNavStore } from "@/stores/nav";
import { useScriptStore } from "@/stores/script";
import { t } from "@/i18n";

const appStore = useAppStore();
const navStore = useNavStore();
const scriptStore = useScriptStore();

const scriptName = computed(() => navStore.selectedScript);
const instance = computed(() => scriptStore.ensureInstance(scriptName.value));
const wsStatus = computed(() => scriptStore.wsStatusMap[scriptName.value] ?? "closed");
const logBuffer = computed(() => scriptStore.getLogBuffer(scriptName.value));

const stateMeta = computed(() => {
  switch (instance.value.state) {
    case "running":
      return { tone: "accent" as const, label: t("Running") };
    case "warning":
      return { tone: "warning" as const, label: t("Warning") };
    case "updating":
      return { tone: "info" as const, label: t("Updating") };
    default:
      return { tone: "neutral" as const, label: t("Idle") };
  }
});

const isRunning = computed(() => instance.value.state === "running");

function handleToggle(): void {
  scriptStore.toggleScript(scriptName.value);
}

function goTaskSetting(taskName: string): void {
  void navStore.switchContent(taskName);
}

function handleCopied(): void {
  appStore.pushToast(t("Tip"), t("Copy success"), "success");
}
</script>

<template>
  <div class="overview-grid">
    <UiCard step="01 · SCHEDULER" :title="t('scheduler')">
      <template #head-extra>
        <div class="overview-head-controls">
          <UiBadge :tone="stateMeta.tone">{{ stateMeta.label }}</UiBadge>
          <UiButton
            :variant="isRunning ? 'danger-solid' : 'primary'"
            size="sm"
            @click="handleToggle"
          >
            <Square v-if="isRunning" :size="14" :stroke-width="1.8" aria-hidden="true" />
            <Play v-else :size="14" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ isRunning ? t("Stop") : t("Start") }}</span>
          </UiButton>
        </div>
      </template>

      <div class="overview-ws-bar">
        <span class="overview-ws-chip">
          <Wifi
            v-if="wsStatus === 'connected'"
            :size="15"
            :stroke-width="1.8"
            class="ws-icon--ok"
          />
          <WifiOff v-else :size="15" :stroke-width="1.8" class="ws-icon--off" />
          <span>
            WebSocket:
            {{
              wsStatus === "connected"
                ? t("Connected")
                : wsStatus === "reconnecting"
                  ? t("Reconnecting")
                  : t("Disconnected")
            }}
          </span>
        </span>
      </div>

      <div class="queue-section">
        <h3 class="queue-heading">{{ t("Running") }}</h3>
        <dl v-if="instance.runningTask" class="queue-list">
          <UiDataRow
            :label="t(instance.runningTask.taskName)"
            :subtitle="instance.runningTask.nextRun"
          >
            <UiButton
              variant="secondary"
              size="sm"
              @click="goTaskSetting(instance.runningTask.taskName)"
            >
              <SlidersHorizontal :size="14" :stroke-width="1.8" aria-hidden="true" />
              <span>{{ t("Task Setting") }}</span>
            </UiButton>
          </UiDataRow>
        </dl>
        <p v-else class="queue-empty">{{ t("No tasks") }}</p>
      </div>

      <div class="queue-section">
        <div class="queue-heading-row">
          <h3 class="queue-heading">{{ t("Pendings") }}</h3>
          <span class="queue-count tabular-nums">{{ instance.pendingTasks.length }}</span>
        </div>
        <dl v-if="instance.pendingTasks.length > 0" class="queue-list queue-list--scroll">
          <UiDataRow
            v-for="(task, idx) in instance.pendingTasks"
            :key="`pending-${task.taskName}-${idx}`"
            :label="t(task.taskName)"
            :subtitle="task.nextRun"
          >
            <UiButton
              variant="secondary"
              size="sm"
              @click="goTaskSetting(task.taskName)"
            >
              <SlidersHorizontal :size="14" :stroke-width="1.8" aria-hidden="true" />
              <span>{{ t("Task Setting") }}</span>
            </UiButton>
          </UiDataRow>
        </dl>
        <p v-else class="queue-empty">{{ t("No tasks") }}</p>
      </div>

      <div class="queue-section">
        <div class="queue-heading-row">
          <h3 class="queue-heading">{{ t("Waitings") }}</h3>
          <span class="queue-count tabular-nums">{{ instance.waitingTasks.length }}</span>
        </div>
        <dl v-if="instance.waitingTasks.length > 0" class="queue-list queue-list--scroll-lg">
          <UiDataRow
            v-for="(task, idx) in instance.waitingTasks"
            :key="`waiting-${task.taskName}-${idx}`"
            :label="t(task.taskName)"
            :subtitle="task.nextRun"
          >
            <UiButton
              variant="secondary"
              size="sm"
              @click="goTaskSetting(task.taskName)"
            >
              <SlidersHorizontal :size="14" :stroke-width="1.8" aria-hidden="true" />
              <span>{{ t("Task Setting") }}</span>
            </UiButton>
          </UiDataRow>
        </dl>
        <p v-else class="queue-empty">{{ t("No tasks") }}</p>
      </div>
    </UiCard>

    <LogPanel
      step="02 · STREAM"
      :title="t('Log')"
      :buffer="logBuffer"
      min-height="560px"
      @copied="handleCopied"
    />
  </div>
</template>

<style scoped>
.overview-grid {
  display: grid;
  grid-template-columns: minmax(340px, 0.9fr) minmax(0, 1.35fr);
  gap: var(--space-7);
  align-items: start;
}

.overview-head-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.overview-ws-bar {
  margin-bottom: 18px;
}

.overview-ws-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
}

.ws-icon--ok {
  color: var(--accent);
}

.ws-icon--off {
  color: var(--text-tertiary);
}

.queue-section {
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.queue-section + .queue-section {
  margin-top: 16px;
}

.queue-heading-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.queue-heading {
  margin: 0 0 6px;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
}

.queue-heading-row .queue-heading {
  margin-bottom: 0;
}

.queue-count {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.queue-list {
  margin: 0;
}

.queue-list--scroll {
  max-height: 180px;
  overflow-y: auto;
  padding-right: 4px;
}

.queue-list--scroll-lg {
  max-height: 280px;
  overflow-y: auto;
  padding-right: 4px;
}

.queue-empty {
  margin: 8px 0 4px;
  color: var(--text-tertiary);
  font-size: 13.5px;
}

@media (max-width: 1180px) {
  .overview-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
