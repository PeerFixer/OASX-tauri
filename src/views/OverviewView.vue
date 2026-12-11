<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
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
  ChevronDown,
  Timer,
} from "lucide-vue-next";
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

type WorkbenchTab = "log" | "errors" | "income" | "stats" | "screen" | "scrolls";
type QueueGroupKey = "running" | "pending" | "waiting";

const appStore = useAppStore();
const navStore = useNavStore();
const scriptStore = useScriptStore();

const activeTab = ref<WorkbenchTab>("log");
const taskSearch = ref("");
const busyTaskKey = ref<string | null>(null);
const editingNextRunTask = ref<string | null>(null);
const editingNextRunValue = ref("");
const collapsedGroups = ref<Record<QueueGroupKey, boolean>>({
  running: false,
  pending: false,
  waiting: false,
});

const scriptName = computed(() => navStore.selectedScript);
const instance = computed(() => scriptStore.ensureInstance(scriptName.value));
const wsStatus = computed(() => scriptStore.wsStatusMap[scriptName.value] ?? "closed");
const logBuffer = computed(() => scriptStore.getLogBuffer(scriptName.value));

const bulkMode = computed(() => scriptStore.getBulkScheduleMode(scriptName.value));
const isBulkIdle = computed(() => bulkMode.value === "none");
const hasBulkRunTasks = computed(
  () => scriptStore.quickSchedulableTaskNames(scriptName.value, true).length > 0
);
const hasBulkWaitTasks = computed(
  () => scriptStore.quickSchedulableTaskNames(scriptName.value, false).length > 0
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

// Live HH:MM:SS running timer
const nowTick = ref(Date.now());
let timerHandle: ReturnType<typeof setInterval> | null = null;

watch(
  isRunning,
  (running) => {
    if (running && !instance.value.startedAt) {
      instance.value.startedAt = Date.now();
    } else if (!running) {
      instance.value.startedAt = null;
    }
    nowTick.value = Date.now();
  },
  { immediate: true }
);

const runningDurationText = computed(() => {
  if (!isRunning.value || !instance.value.startedAt) {
    return "00:00:00";
  }
  const totalSec = Math.max(0, Math.floor((nowTick.value - instance.value.startedAt) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
});

// Resizable split pane between Task Queue (left) and Workbench (right)
const SPLIT_STORAGE_KEY = "oasx.overview.queueWidth";
const DEFAULT_QUEUE_WIDTH = 340;
const MIN_QUEUE_WIDTH = 240;

const gridRef = ref<HTMLElement | null>(null);
const queueWidth = ref<number>(loadSavedQueueWidth());
const isDraggingSplit = ref(false);

function loadSavedQueueWidth(): number {
  try {
    const raw = window.localStorage?.getItem(SPLIT_STORAGE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    if (Number.isFinite(parsed) && parsed >= MIN_QUEUE_WIDTH && parsed <= 720) {
      return parsed;
    }
  } catch {
    // ignore storage errors in tests / restricted webviews
  }
  return DEFAULT_QUEUE_WIDTH;
}

function saveQueueWidth(width: number): void {
  try {
    window.localStorage?.setItem(SPLIT_STORAGE_KEY, String(Math.round(width)));
  } catch {
    // ignore storage errors
  }
}

function startSplitDrag(event: MouseEvent): void {
  if (event.button !== 0) return;
  event.preventDefault();
  isDraggingSplit.value = true;
  document.body.style.cursor = "col-resize";
  document.body.style.userSelect = "none";

  const onMove = (ev: MouseEvent) => {
    const container = gridRef.value;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const maxW = Math.max(MIN_QUEUE_WIDTH + 60, Math.floor(rect.width * 0.6));
    const next = Math.min(maxW, Math.max(MIN_QUEUE_WIDTH, ev.clientX - rect.left));
    queueWidth.value = Math.round(next);
  };

  const onUp = () => {
    isDraggingSplit.value = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    saveQueueWidth(queueWidth.value);
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
  };

  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
}

function resetSplitWidth(): void {
  queueWidth.value = DEFAULT_QUEUE_WIDTH;
  saveQueueWidth(DEFAULT_QUEUE_WIDTH);
}

onMounted(() => {
  timerHandle = setInterval(() => {
    if (isRunning.value) {
      nowTick.value = Date.now();
    }
  }, 1000);
});

onUnmounted(() => {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
});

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

const workbenchTabs: Array<{ key: WorkbenchTab; labelKey: string }> = [
  { key: "log", labelKey: "Log" },
  { key: "errors", labelKey: "Error Logs" },
  { key: "income", labelKey: "Income" },
  { key: "stats", labelKey: "Statistics" },
  { key: "screen", labelKey: "Screen" },
  { key: "scrolls", labelKey: "Scrolls" },
];

function toggleGroup(key: QueueGroupKey): void {
  collapsedGroups.value = {
    ...collapsedGroups.value,
    [key]: !collapsedGroups.value[key],
  };
}

function canQuickSchedule(taskName: string, runNow = true): boolean {
  return (
    isBulkIdle.value &&
    busyTaskKey.value === null &&
    scriptStore.canQuickScheduleTask(scriptName.value, taskName, runNow)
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
  if (!canQuickSchedule(taskName, runNow)) return;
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
  if (!canQuickSchedule(taskName, false)) return;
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
  <div class="ov-layout">
    <!-- Compact Status Strip -->
    <section class="ov-card ov-status">
      <div class="ov-status__item">
        <span class="ov-status__k">{{ t("scheduler") }}</span>
        <span class="ov-status__v">
          <UiBadge :tone="stateMeta.tone">{{ stateMeta.label }}</UiBadge>
        </span>
      </div>

      <div class="ov-status__item">
        <span class="ov-status__k">WebSocket</span>
        <span
          class="ov-status__v ov-status__ws"
          :class="{ 'ov-status__ws--ok': wsStatus === 'connected' }"
        >
          <Wifi v-if="wsStatus === 'connected'" :size="14" :stroke-width="1.8" />
          <WifiOff v-else :size="14" :stroke-width="1.8" />
          <span>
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

      <div class="ov-status__item ov-status__item--grow">
        <span class="ov-status__k">{{ t("Running") }}</span>
        <span class="ov-status__v">
          {{ instance.runningTask ? t(instance.runningTask.taskName) : "—" }}
        </span>
      </div>

      <div class="ov-status__item ov-status__item--hide-sm">
        <span class="ov-status__k">{{ t("Running Time") }}</span>
        <span
          class="ov-status__v ov-status__timer tabular-nums"
          :class="{ 'ov-status__timer--active': isRunning }"
          data-testid="running-timer"
        >
          <Timer :size="14" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ runningDurationText }}</span>
        </span>
      </div>

      <div class="ov-status__actions">
        <UiButton
          variant="secondary"
          size="icon"
          :title="t('Quick Run All')"
          :aria-label="t('Quick Run All')"
          :loading="bulkMode === 'runNow'"
          :disabled="!isBulkIdle || !hasBulkRunTasks"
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
          :disabled="!isBulkIdle || !hasBulkWaitTasks"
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
    </section>

    <!-- Main 2-Column Resizable Split: Task Queue + Unified Tabbed Workbench -->
    <div
      ref="gridRef"
      class="overview-grid"
      :class="{ 'overview-grid--dragging': isDraggingSplit }"
      :style="{ '--queue-width': `${queueWidth}px` }"
    >
      <!-- Left Column: Task Queue -->
      <section class="ov-card queue-card">
        <div class="queue-card__head">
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

        <div class="queue-scroll">
          <!-- Running Group -->
          <button
            type="button"
            class="queue-group-h"
            :class="{ 'queue-group-h--collapsed': collapsedGroups.running }"
            @click="toggleGroup('running')"
          >
            <ChevronDown class="queue-group-h__chev" :size="14" :stroke-width="2" />
            <span>{{ t("Running") }}</span>
            <span class="queue-count tabular-nums">{{ filteredRunningTask ? 1 : 0 }}</span>
          </button>
          <template v-if="!collapsedGroups.running">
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
                    :disabled="!canQuickSchedule(filteredRunningTask.taskName, true)"
                    @click="handleQuickSchedule(filteredRunningTask.taskName, true)"
                  >
                    <Zap :size="14" :stroke-width="1.8" />
                  </UiButton>
                  <UiButton
                    variant="secondary"
                    size="icon"
                    :title="t('Quick Wait')"
                    :aria-label="t('Quick Wait')"
                    :disabled="!canQuickSchedule(filteredRunningTask.taskName, false)"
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
                    compact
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
          </template>

          <!-- Pending Group -->
          <button
            type="button"
            class="queue-group-h"
            :class="{ 'queue-group-h--collapsed': collapsedGroups.pending }"
            @click="toggleGroup('pending')"
          >
            <ChevronDown class="queue-group-h__chev" :size="14" :stroke-width="2" />
            <span>{{ t("Pendings") }}</span>
            <span class="queue-count tabular-nums">{{ filteredPendingTasks.length }}</span>
          </button>
          <template v-if="!collapsedGroups.pending">
            <div v-if="filteredPendingTasks.length > 0" class="queue-list">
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
                    compact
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
          </template>

          <!-- Waiting Group -->
          <button
            type="button"
            class="queue-group-h"
            :class="{ 'queue-group-h--collapsed': collapsedGroups.waiting }"
            @click="toggleGroup('waiting')"
          >
            <ChevronDown class="queue-group-h__chev" :size="14" :stroke-width="2" />
            <span>{{ t("Waitings") }}</span>
            <span class="queue-count tabular-nums">{{ filteredWaitingTasks.length }}</span>
          </button>
          <template v-if="!collapsedGroups.waiting">
            <div v-if="filteredWaitingTasks.length > 0" class="queue-list">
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
                    compact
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
          </template>
        </div>
      </section>

      <!-- Draggable Horizontal Splitter -->
      <div
        class="ov-splitter"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panels"
        data-testid="overview-splitter"
        @mousedown="startSplitDrag"
        @dblclick="resetSplitWidth"
      >
        <span class="ov-splitter__bar" aria-hidden="true" />
      </div>

      <!-- Right Column: Single-Layer Underline Tabbed Workbench -->
      <section class="ov-card wb-card">
        <div class="wb-tabs" role="tablist">
          <button
            v-for="tab in workbenchTabs"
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

        <div class="wb-body">
          <LogPanel
            v-if="activeTab === 'log'"
            :title="t('Log')"
            :buffer="logBuffer"
            :embedded="true"
            min-height="500px"
            @copied="handleCopied"
          />
          <ErrorLogPanel v-else-if="activeTab === 'errors'" :script-name="scriptName" />
          <IncomePanel v-else-if="activeTab === 'income'" :script-name="scriptName" />
          <StatisticsPanel v-else-if="activeTab === 'stats'" :script-name="scriptName" />
          <ScreenPanel v-else-if="activeTab === 'screen'" :script-name="scriptName" />
          <ScrollsPanel v-else-if="activeTab === 'scrolls'" :script-name="scriptName" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ov-layout {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ov-card {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  background: var(--surface);
  box-shadow: var(--shadow-card);
}

/* Top Status Strip */
.ov-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  row-gap: 10px;
  padding: 10px 16px;
}

.ov-status__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 16px;
  border-left: 1px solid var(--border-subtle);
  min-width: 0;
}

.ov-status__item:first-child {
  padding-left: 0;
  border-left: 0;
}

.ov-status__item--grow {
  flex: 0 1 auto;
  max-width: 260px;
}

.ov-status__k {
  color: var(--text-tertiary);
  font-size: 11.5px;
  line-height: 1.3;
}

.ov-status__v {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ov-status__sub {
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 500;
}

.ov-status__ws {
  color: var(--text-secondary);
}

.ov-status__ws--ok {
  color: var(--accent);
}

.ov-status__timer {
  color: var(--text-secondary);
}

.ov-status__timer--active {
  color: var(--accent);
}

.ov-status__actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

/* Main 2-column resizable split */
.overview-grid {
  display: grid;
  grid-template-columns: var(--queue-width, 340px) 12px minmax(0, 1fr);
  gap: 0;
  align-items: stretch;
}

.ov-splitter {
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
  user-select: none;
  touch-action: none;
}

.ov-splitter__bar {
  width: 4px;
  height: 44px;
  border-radius: var(--radius-pill);
  background: var(--border);
  transition: background var(--transition-fast), height var(--transition-fast);
}

.ov-splitter:hover .ov-splitter__bar,
.overview-grid--dragging .ov-splitter__bar {
  height: 72px;
  background: var(--accent);
}

/* Left Column: Task Queue */
.queue-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  max-height: calc(100vh - 220px);
  min-height: 540px;
}

.queue-card__head {
  padding: 12px 12px 10px;
  border-bottom: 1px solid var(--border-subtle);
  flex: 0 0 auto;
}

.task-search {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.task-search__icon {
  position: absolute;
  left: 10px;
  color: var(--text-tertiary);
  pointer-events: none;
}

.task-search__input {
  width: 100%;
  height: 34px;
  padding: 0 28px 0 30px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface-soft);
  color: var(--text);
  font-size: 13px;
}

.task-search__input::placeholder {
  color: var(--text-tertiary);
}

.task-search__clear {
  position: absolute;
  right: 6px;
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

.queue-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 10px 12px;
}

.queue-group-h {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 10px 4px 6px;
  border: 0;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.queue-group-h__chev {
  color: var(--text-tertiary);
  transition: transform var(--transition-fast);
}

.queue-group-h--collapsed .queue-group-h__chev {
  transform: rotate(-90deg);
}

.queue-count {
  margin-left: auto;
  padding: 1px 8px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.task-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  background: var(--surface-soft);
  transition: border-color var(--transition-fast), background var(--transition-fast);
}

.task-row:hover {
  border-color: var(--border);
  background: var(--surface);
}

.task-row--running {
  border-color: rgb(62 126 106 / 30%);
  background: var(--accent-soft);
}

.task-row--pending {
  border-color: rgb(154 103 0 / 24%);
  background: var(--warning-soft);
}

.task-row__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 120px;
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
  padding: 1px 4px;
  margin-left: -4px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  width: fit-content;
}

.task-row__time:hover {
  background: var(--info-soft);
  color: var(--info);
}

.task-row__actions {
  display: flex;
  align-items: center;
  gap: 4px;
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
  margin: 4px 6px 8px;
  color: var(--text-tertiary);
  font-size: 12.5px;
}

/* Right Column: Single-Layer Underline Tabbed Workbench */
.wb-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.wb-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 14px 0;
  border-bottom: 1px solid var(--border-subtle);
  overflow-x: auto;
  flex: 0 0 auto;
  scrollbar-width: none;
}

.wb-tabs::-webkit-scrollbar {
  display: none;
}

.wb-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px 11px;
  border: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}

.wb-tab:hover {
  color: var(--text);
}

.wb-tab--active {
  color: var(--text);
  font-weight: 600;
  border-bottom-color: var(--accent);
}

.wb-body {
  flex: 1;
  min-height: 0;
  padding: 14px 16px 16px;
  overflow: auto;
}

@media (max-width: 1080px) {
  .overview-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }

  .ov-splitter {
    display: none;
  }

  .queue-card {
    max-height: 460px;
    min-height: 280px;
  }
}

@media (max-width: 760px) {
  .ov-status__item--hide-sm {
    display: none;
  }
}
</style>
