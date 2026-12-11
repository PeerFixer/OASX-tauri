<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Play,
  Square,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  Zap,
  Clock,
  PowerOff,
  Search,
  X,
  Check,
  CalendarClock,
} from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiBadge from "@/components/ui/UiBadge.vue";
import LogPanel from "@/components/log/LogPanel.vue";
import IncomePanel from "@/components/workbench/IncomePanel.vue";
import StatisticsPanel from "@/components/workbench/StatisticsPanel.vue";
import ScreenPanel from "@/components/workbench/ScreenPanel.vue";
import ScrollsPanel from "@/components/workbench/ScrollsPanel.vue";
import ErrorLogPanel from "@/components/workbench/ErrorLogPanel.vue";
import DateTimeInput from "@/components/args/DateTimeInput.vue";
import { useAppStore } from "@/stores/app";
import { useNavStore } from "@/stores/nav";
import { useScriptStore } from "@/stores/script";
import type { TaskItem } from "@/types/script";
import { t } from "@/i18n";

type WorkbenchTab = "log" | "income" | "stats" | "screen" | "scrolls";
type LogSubTab = "info" | "errors";

const appStore = useAppStore();
const navStore = useNavStore();
const scriptStore = useScriptStore();

const activeTab = ref<WorkbenchTab>("log");
const logSubTab = ref<LogSubTab>("info");
const taskSearch = ref("");
const busyTaskKey = ref<string | null>(null);
const editingNextRunTask = ref<string | null>(null);
const editingNextRunValue = ref("");

const scriptName = computed(() => navStore.selectedScript);
const instance = computed(() => scriptStore.ensureInstance(scriptName.value));
const wsStatus = computed(() => scriptStore.wsStatusMap[scriptName.value] ?? "closed");
const logBuffer = computed(() => scriptStore.getLogBuffer(scriptName.value));

const bulkMode = computed(() => scriptStore.getBulkScheduleMode(scriptName.value));
const isBulkIdle = computed(() => bulkMode.value === "none");
const hasBulkTasks = computed(
  () => scriptStore.quickSchedulableTaskNames(scriptName.value).length > 0
);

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

function matchesSearch(task: TaskItem | null): boolean {
  if (!task) return false;
  const q = taskSearch.value.trim().toLowerCase();
  if (!q) return true;
  const translated = t(task.taskName).toLowerCase();
  return (
    task.taskName.toLowerCase().includes(q) || translated.includes(q)
  );
}

const filteredRunningTask = computed(() =>
  matchesSearch(instance.value.runningTask) ? instance.value.runningTask : null
);

const filteredPendingTasks = computed(() =>
  instance.value.pendingTasks.filter((task) => matchesSearch(task))
);

const filteredWaitingTasks = computed(() =>
  instance.value.waitingTasks.filter((task) => matchesSearch(task))
);

const rightTabs: Array<{ key: WorkbenchTab; labelKey: string; step: string }> = [
  { key: "log", labelKey: "Log", step: "02 · STREAM" },
  { key: "income", labelKey: "Income", step: "02 · INCOME" },
  { key: "stats", labelKey: "Statistics", step: "02 · STATS" },
  { key: "screen", labelKey: "Screen", step: "02 · SCREEN" },
  { key: "scrolls", labelKey: "Scrolls", step: "02 · SCROLLS" },
];

const activeRightTabMeta = computed(
  () => rightTabs.find((item) => item.key === activeTab.value) ?? rightTabs[0]!
);

function canQuickSchedule(taskName: string): boolean {
  return (
    isBulkIdle.value &&
    busyTaskKey.value === null &&
    scriptStore.canQuickScheduleTask(scriptName.value, taskName)
  );
}

function handleToggle(): void {
  scriptStore.toggleScript(scriptName.value);
}

function goTaskSetting(taskName: string): void {
  void navStore.switchContent(taskName);
}

async function handleBulkQuickSchedule(runNow: boolean): Promise<void> {
  const result = await scriptStore.bulkQuickScheduleTasks(
    scriptName.value,
    runNow
  );
  if (result === "completed") {
    appStore.pushToast(
      runNow ? t("Quick Run All") : t("Quick Wait All"),
      t("Bulk Quick Schedule Completed"),
      "success"
    );
  } else if (result === "timedOut") {
    appStore.pushToast(
      t("Tip"),
      t("Bulk Quick Schedule Timed Out"),
      "info"
    );
  } else if (result === "failed") {
    appStore.pushToast(
      t("Tip"),
      t("Bulk Quick Schedule Failed"),
      "error"
    );
  }
}

async function handleQuickSchedule(taskName: string, runNow: boolean): Promise<void> {
  if (!canQuickSchedule(taskName)) return;
  busyTaskKey.value = `${taskName}:${runNow ? "run" : "wait"}`;
  try {
    const ok = await scriptStore.quickScheduleTask(
      scriptName.value,
      taskName,
      runNow
    );
    appStore.pushToast(
      t(taskName),
      ok ? t("Quick Schedule Success") : t("Quick Schedule Failed"),
      ok ? "success" : "error",
      1800
    );
  } finally {
    busyTaskKey.value = null;
  }
}

async function handleDisableTask(taskName: string): Promise<void> {
  if (!canQuickSchedule(taskName)) return;
  busyTaskKey.value = `${taskName}:disable`;
  try {
    const ok = await scriptStore.toggleTaskEnabled(
      scriptName.value,
      taskName,
      false
    );
    appStore.pushToast(
      t(taskName),
      ok ? t("Task Disabled") : t("Quick Schedule Failed"),
      ok ? "success" : "error",
      1800
    );
  } finally {
    busyTaskKey.value = null;
  }
}

function startEditNextRun(task: TaskItem): void {
  editingNextRunTask.value = task.taskName;
  editingNextRunValue.value = task.nextRun;
}

function cancelEditNextRun(): void {
  editingNextRunTask.value = null;
  editingNextRunValue.value = "";
}

async function saveEditNextRun(taskName: string): Promise<void> {
  const dt = editingNextRunValue.value.trim();
  if (!dt) return;
  const ok = await scriptStore.updateTaskNextRun(scriptName.value, taskName, dt);
  if (ok) {
    appStore.pushToast(t(taskName), t("Quick Schedule Success"), "success", 1800);
    cancelEditNextRun();
  } else {
    appStore.pushToast(t(taskName), t("Quick Schedule Failed"), "error", 2200);
  }
}

function handleCopied(): void {
  appStore.pushToast(t("Tip"), t("Copy success"), "success");
}

watch(scriptName, () => {
  cancelEditNextRun();
});
</script>

<template>
  <div class="overview-grid">
    <!-- Left Column: Scheduler & Quick Dispatch -->
    <UiCard step="01 · SCHEDULER" :title="t('scheduler')">
      <template #head-extra>
        <div class="overview-head-controls">
          <UiBadge :tone="stateMeta.tone">{{ stateMeta.label }}</UiBadge>
          <UiButton
            variant="secondary"
            size="icon"
            :title="t('Quick Run All')"
            :aria-label="t('Quick Run All')"
            :loading="bulkMode === 'runNow'"
            :disabled="!isBulkIdle || !hasBulkTasks"
            data-testid="bulk-quick-run"
            @click="handleBulkQuickSchedule(true)"
          >
            <Zap :size="15" :stroke-width="1.8" aria-hidden="true" />
          </UiButton>
          <UiButton
            variant="secondary"
            size="icon"
            :title="t('Quick Wait All')"
            :aria-label="t('Quick Wait All')"
            :loading="bulkMode === 'waitNow'"
            :disabled="!isBulkIdle || !hasBulkTasks"
            data-testid="bulk-quick-wait"
            @click="handleBulkQuickSchedule(false)"
          >
            <Clock :size="15" :stroke-width="1.8" aria-hidden="true" />
          </UiButton>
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

      <div class="overview-top-bar">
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

        <div class="task-search">
          <Search :size="14" :stroke-width="1.8" class="task-search__icon" aria-hidden="true" />
          <input
            v-model="taskSearch"
            class="task-search__input"
            type="text"
            :placeholder="t('Search tasks')"
          />
          <button
            v-if="taskSearch"
            type="button"
            class="task-search__clear"
            aria-label="Clear"
            @click="taskSearch = ''"
          >
            <X :size="13" :stroke-width="2" />
          </button>
        </div>
      </div>

      <!-- Running -->
      <div class="queue-section">
        <h3 class="queue-heading">{{ t("Running") }}</h3>
        <div v-if="filteredRunningTask" class="queue-list">
          <div class="task-row task-row--running">
            <div class="task-row__info">
              <span class="task-row__name">{{ t(filteredRunningTask.taskName) }}</span>
              <button
                v-if="editingNextRunTask !== filteredRunningTask.taskName"
                type="button"
                class="task-row__time tabular-nums"
                :title="t('Edit Next Run')"
                @click="startEditNextRun(filteredRunningTask)"
              >
                <CalendarClock :size="12" :stroke-width="1.8" />
                <span>{{ filteredRunningTask.nextRun }}</span>
              </button>
            </div>
            <div class="task-row__actions">
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Quick Run')"
                :aria-label="t('Quick Run')"
                :disabled="!canQuickSchedule(filteredRunningTask.taskName)"
                @click="handleQuickSchedule(filteredRunningTask.taskName, true)"
              >
                <Zap :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Quick Wait')"
                :aria-label="t('Quick Wait')"
                :disabled="!canQuickSchedule(filteredRunningTask.taskName)"
                @click="handleQuickSchedule(filteredRunningTask.taskName, false)"
              >
                <Clock :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Task Setting')"
                :aria-label="t('Task Setting')"
                @click="goTaskSetting(filteredRunningTask.taskName)"
              >
                <SlidersHorizontal :size="14" :stroke-width="1.8" />
              </UiButton>
            </div>
            <div
              v-if="editingNextRunTask === filteredRunningTask.taskName"
              class="task-row__edit"
            >
              <DateTimeInput
                :model-value="editingNextRunValue"
                :aria-label="t('Edit Next Run')"
                @change="(val: string) => { editingNextRunValue = val; }"
              />
              <UiButton
                variant="primary"
                size="icon"
                :title="t('Save')"
                @click="saveEditNextRun(filteredRunningTask.taskName)"
              >
                <Check :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton variant="secondary" size="icon" @click="cancelEditNextRun">
                <X :size="14" :stroke-width="1.8" />
              </UiButton>
            </div>
          </div>
        </div>
        <p v-else class="queue-empty">{{ t("No tasks") }}</p>
      </div>

      <!-- Pending -->
      <div class="queue-section">
        <div class="queue-heading-row">
          <h3 class="queue-heading">{{ t("Pendings") }}</h3>
          <span class="queue-count tabular-nums">{{ filteredPendingTasks.length }}</span>
        </div>
        <div v-if="filteredPendingTasks.length > 0" class="queue-list queue-list--scroll">
          <div
            v-for="(task, idx) in filteredPendingTasks"
            :key="`pending-${task.taskName}-${idx}`"
            class="task-row task-row--pending"
          >
            <div class="task-row__info">
              <span class="task-row__name">{{ t(task.taskName) }}</span>
              <button
                v-if="editingNextRunTask !== task.taskName"
                type="button"
                class="task-row__time tabular-nums"
                :title="t('Edit Next Run')"
                @click="startEditNextRun(task)"
              >
                <CalendarClock :size="12" :stroke-width="1.8" />
                <span>{{ task.nextRun }}</span>
              </button>
            </div>
            <div class="task-row__actions">
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Quick Run')"
                :aria-label="t('Quick Run')"
                :disabled="!canQuickSchedule(task.taskName)"
                @click="handleQuickSchedule(task.taskName, true)"
              >
                <Zap :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Quick Wait')"
                :aria-label="t('Quick Wait')"
                :disabled="!canQuickSchedule(task.taskName)"
                @click="handleQuickSchedule(task.taskName, false)"
              >
                <Clock :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Disable Task')"
                :aria-label="t('Disable Task')"
                :disabled="!canQuickSchedule(task.taskName)"
                @click="handleDisableTask(task.taskName)"
              >
                <PowerOff :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Task Setting')"
                :aria-label="t('Task Setting')"
                @click="goTaskSetting(task.taskName)"
              >
                <SlidersHorizontal :size="14" :stroke-width="1.8" />
              </UiButton>
            </div>
            <div
              v-if="editingNextRunTask === task.taskName"
              class="task-row__edit"
            >
              <DateTimeInput
                :model-value="editingNextRunValue"
                :aria-label="t('Edit Next Run')"
                @change="(val: string) => { editingNextRunValue = val; }"
              />
              <UiButton
                variant="primary"
                size="icon"
                :title="t('Save')"
                @click="saveEditNextRun(task.taskName)"
              >
                <Check :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton variant="secondary" size="icon" @click="cancelEditNextRun">
                <X :size="14" :stroke-width="1.8" />
              </UiButton>
            </div>
          </div>
        </div>
        <p v-else class="queue-empty">{{ t("No tasks") }}</p>
      </div>

      <!-- Waiting -->
      <div class="queue-section">
        <div class="queue-heading-row">
          <h3 class="queue-heading">{{ t("Waitings") }}</h3>
          <span class="queue-count tabular-nums">{{ filteredWaitingTasks.length }}</span>
        </div>
        <div v-if="filteredWaitingTasks.length > 0" class="queue-list queue-list--scroll-lg">
          <div
            v-for="(task, idx) in filteredWaitingTasks"
            :key="`waiting-${task.taskName}-${idx}`"
            class="task-row"
          >
            <div class="task-row__info">
              <span class="task-row__name">{{ t(task.taskName) }}</span>
              <button
                v-if="editingNextRunTask !== task.taskName"
                type="button"
                class="task-row__time tabular-nums"
                :title="t('Edit Next Run')"
                @click="startEditNextRun(task)"
              >
                <CalendarClock :size="12" :stroke-width="1.8" />
                <span>{{ task.nextRun }}</span>
              </button>
            </div>
            <div class="task-row__actions">
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Quick Run')"
                :aria-label="t('Quick Run')"
                :disabled="!canQuickSchedule(task.taskName)"
                @click="handleQuickSchedule(task.taskName, true)"
              >
                <Zap :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Quick Wait')"
                :aria-label="t('Quick Wait')"
                :disabled="!canQuickSchedule(task.taskName)"
                @click="handleQuickSchedule(task.taskName, false)"
              >
                <Clock :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Disable Task')"
                :aria-label="t('Disable Task')"
                :disabled="!canQuickSchedule(task.taskName)"
                @click="handleDisableTask(task.taskName)"
              >
                <PowerOff :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton
                variant="secondary"
                size="icon"
                :title="t('Task Setting')"
                :aria-label="t('Task Setting')"
                @click="goTaskSetting(task.taskName)"
              >
                <SlidersHorizontal :size="14" :stroke-width="1.8" />
              </UiButton>
            </div>
            <div
              v-if="editingNextRunTask === task.taskName"
              class="task-row__edit"
            >
              <DateTimeInput
                :model-value="editingNextRunValue"
                :aria-label="t('Edit Next Run')"
                @change="(val: string) => { editingNextRunValue = val; }"
              />
              <UiButton
                variant="primary"
                size="icon"
                :title="t('Save')"
                @click="saveEditNextRun(task.taskName)"
              >
                <Check :size="14" :stroke-width="1.8" />
              </UiButton>
              <UiButton variant="secondary" size="icon" @click="cancelEditNextRun">
                <X :size="14" :stroke-width="1.8" />
              </UiButton>
            </div>
          </div>
        </div>
        <p v-else class="queue-empty">{{ t("No tasks") }}</p>
      </div>
    </UiCard>

    <!-- Right Column: Multi-Tab Workbench (Logs / Income / Stats / Screen / Scrolls) -->
    <UiCard :step="activeRightTabMeta.step" :title="t(activeRightTabMeta.labelKey)">
      <template #head-extra>
        <div class="wb-tabs" role="tablist">
          <button
            v-for="tab in rightTabs"
            :key="tab.key"
            type="button"
            role="tab"
            class="wb-tab"
            :class="{ 'wb-tab--active': activeTab === tab.key }"
            :aria-selected="activeTab === tab.key"
            :data-testid="`wb-tab-${tab.key}`"
            @click="activeTab = tab.key"
          >
            {{ t(tab.labelKey) }}
          </button>
        </div>
      </template>

      <!-- Tab 1: Logs (Live + Error Logs) -->
      <div v-if="activeTab === 'log'" class="wb-log-wrap">
        <div class="wb-subtabs">
          <button
            type="button"
            class="wb-subtab"
            :class="{ 'wb-subtab--active': logSubTab === 'info' }"
            @click="logSubTab = 'info'"
          >
            {{ t("Info Logs") }}
          </button>
          <button
            type="button"
            class="wb-subtab"
            :class="{ 'wb-subtab--active': logSubTab === 'errors' }"
            @click="logSubTab = 'errors'"
          >
            {{ t("Error Logs") }}
          </button>
        </div>

        <LogPanel
          v-if="logSubTab === 'info'"
          :title="t('Log')"
          :buffer="logBuffer"
          :embedded="true"
          min-height="500px"
          @copied="handleCopied"
        />
        <ErrorLogPanel v-else :script-name="scriptName" />
      </div>

      <!-- Tab 2: Daily Income & Trend -->
      <IncomePanel v-else-if="activeTab === 'income'" :script-name="scriptName" />

      <!-- Tab 3: Script Statistics -->
      <StatisticsPanel v-else-if="activeTab === 'stats'" :script-name="scriptName" />

      <!-- Tab 4: Emulator Screen Capture -->
      <ScreenPanel v-else-if="activeTab === 'screen'" :script-name="scriptName" />

      <!-- Tab 5: Scrolls Query -->
      <ScrollsPanel v-else-if="activeTab === 'scrolls'" :script-name="scriptName" />
    </UiCard>
  </div>
</template>

<style scoped>
.overview-grid {
  display: grid;
  grid-template-columns: minmax(360px, 0.92fr) minmax(0, 1.38fr);
  gap: var(--space-7);
  align-items: start;
}

.overview-head-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.overview-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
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

.task-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 150px;
  max-width: 240px;
}

.task-search__icon {
  position: absolute;
  left: 9px;
  color: var(--text-tertiary);
  pointer-events: none;
}

.task-search__input {
  width: 100%;
  height: 32px;
  padding: 0 26px 0 28px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text);
  font-size: 12.5px;
}

.task-search__input::placeholder {
  color: var(--text-tertiary);
}

.task-search__clear {
  position: absolute;
  right: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}

.queue-section {
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.queue-section + .queue-section {
  margin-top: 14px;
}

.queue-heading-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.queue-heading {
  margin: 0 0 8px;
  color: var(--text-secondary);
  font-size: 12.5px;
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
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.queue-list--scroll {
  max-height: 220px;
  overflow-y: auto;
  padding-right: 4px;
}

.queue-list--scroll-lg {
  max-height: 300px;
  overflow-y: auto;
  padding-right: 4px;
}

.task-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-soft);
}

.task-row--running {
  border-color: rgb(62 126 106 / 35%);
  background: var(--accent-soft);
}

.task-row--pending {
  border-color: rgb(154 103 0 / 28%);
  background: var(--warning-soft);
}

.task-row__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 140px;
}

.task-row__name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-row__time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  width: fit-content;
}

.task-row__time:hover {
  color: var(--info);
}

.task-row__actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
}

.task-row__edit {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--border);
}

.queue-empty {
  margin: 8px 0 4px;
  color: var(--text-tertiary);
  font-size: 13.5px;
}

/* Right Workbench Tabs */
.wb-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.wb-tab {
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}

.wb-tab:hover {
  background: var(--surface-soft);
  color: var(--text);
}

.wb-tab--active {
  border-color: var(--info);
  background: var(--info);
  color: var(--text-inverse);
  font-weight: 600;
}

.wb-log-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wb-subtabs {
  display: flex;
  gap: 6px;
}

.wb-subtab {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.wb-subtab--active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}

@media (max-width: 1180px) {
  .overview-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
