<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { RefreshCw, Radio, AlertCircle } from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import UiBadge from "@/components/ui/UiBadge.vue";
import { oasApi, parseStatsTaskEntry } from "@/services/oas-api";
import { t } from "@/i18n";
import {
  formatClockTimeRange,
  formatStatsDuration,
  getTaskMetricValue,
  todayDateKey,
  type ScriptStatisticsDay,
  type ScriptStatisticsMetric,
  type ScriptStatisticsSortField,
  type ScriptStatisticsStreamState,
  type ScriptTaskStats,
} from "@/types/stats";

const props = defineProps<{
  scriptName: string;
}>();

const availableDates = ref<string[]>([]);
const selectedDate = ref(todayDateKey());
const statsDay = ref<ScriptStatisticsDay | null>(null);
const loading = ref(false);
const errorMessage = ref("");
const streamState = ref<ScriptStatisticsStreamState>("idle");

const metric = ref<ScriptStatisticsMetric>("totalDuration");
const sortField = ref<ScriptStatisticsSortField>("data");
const selectedTaskName = ref("");

let eventSource: EventSource | null = null;
let requestSeq = 0;

const isToday = computed(() => selectedDate.value === todayDateKey());

const dateOptions = computed(() => {
  const today = todayDateKey();
  const list = [...availableDates.value];
  if (!list.includes(today)) {
    list.unshift(today);
  }
  return list;
});

const taskRows = computed<ScriptTaskStats[]>(() => {
  const day = statsDay.value;
  if (!day) return [];
  const entries = Object.values(day.tasks);
  return entries.sort((a, b) => {
    if (sortField.value === "time") {
      const aTime = a.runs[a.runs.length - 1]?.startTime ?? "";
      const bTime = b.runs[b.runs.length - 1]?.startTime ?? "";
      return bTime.localeCompare(aTime);
    }
    return getTaskMetricValue(b, metric.value) - getTaskMetricValue(a, metric.value);
  });
});

const maxMetricValue = computed(() => {
  let max = 0;
  for (const task of taskRows.value) {
    const val = getTaskMetricValue(task, metric.value);
    if (val > max) max = val;
  }
  return max || 1;
});

const selectedTask = computed<ScriptTaskStats | null>(() => {
  if (!statsDay.value) return null;
  if (selectedTaskName.value && statsDay.value.tasks[selectedTaskName.value]) {
    return statsDay.value.tasks[selectedTaskName.value]!;
  }
  return taskRows.value[0] ?? null;
});

const selectedTaskRunsDesc = computed(() => {
  if (!selectedTask.value) return [];
  return [...selectedTask.value.runs].reverse();
});

const metricOptions: Array<{ key: ScriptStatisticsMetric; labelKey: string }> = [
  { key: "totalDuration", labelKey: "Stats Total Duration" },
  { key: "runCount", labelKey: "Stats Run Count" },
  { key: "battleCount", labelKey: "Stats Battle Count" },
  { key: "battleAvgDuration", labelKey: "Stats Battle Avg Duration" },
  { key: "avgRunDuration", labelKey: "Stats Avg Run Duration" },
];

function formatMetricValue(task: ScriptTaskStats): string {
  const val = getTaskMetricValue(task, metric.value);
  if (
    metric.value === "totalDuration" ||
    metric.value === "battleAvgDuration" ||
    metric.value === "avgRunDuration"
  ) {
    return formatStatsDuration(val);
  }
  return String(Math.round(val));
}

function closeStream(): void {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  streamState.value = "idle";
}

function connectTodayStream(scriptName: string, dateKey: string): void {
  closeStream();
  if (typeof EventSource === "undefined" || dateKey !== todayDateKey()) {
    return;
  }
  streamState.value = "connecting";
  const url = oasApi.buildStatsStreamUrl(scriptName, dateKey);
  const es = new EventSource(url);
  eventSource = es;

  es.onopen = () => {
    streamState.value = "connected";
  };

  const applyPayload = (raw: string) => {
    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      if (data.tasks && typeof data.tasks === "object") {
        // Full snapshot event
        const tasks: Record<string, ScriptTaskStats> = {};
        for (const [k, v] of Object.entries(data.tasks as Record<string, unknown>)) {
          if (typeof v === "object" && v !== null) {
            tasks[k] = parseStatsTaskEntry(k, v as Record<string, unknown>);
          }
        }
        statsDay.value = {
          scriptName: String(data.script_name ?? scriptName),
          dateKey,
          totalRuntimeSeconds: Number(data.total_runtime_seconds ?? 0),
          totalTaskRunCount: Number(data.total_task_run_count ?? 0),
          totalBattleCount: Number(data.total_battle_count ?? 0),
          tasks,
        };
      } else if (statsDay.value && ("changed_tasks" in data || "removed_tasks" in data)) {
        // Incremental update event
        const nextTasks = { ...statsDay.value.tasks };
        const changed =
          typeof data.changed_tasks === "object" && data.changed_tasks !== null
            ? (data.changed_tasks as Record<string, unknown>)
            : {};
        for (const [k, v] of Object.entries(changed)) {
          if (typeof v === "object" && v !== null) {
            nextTasks[k] = parseStatsTaskEntry(k, v as Record<string, unknown>);
          }
        }
        if (Array.isArray(data.removed_tasks)) {
          for (const rem of data.removed_tasks) {
            delete nextTasks[String(rem)];
          }
        }
        statsDay.value = {
          ...statsDay.value,
          totalRuntimeSeconds: Number(data.total_runtime_seconds ?? statsDay.value.totalRuntimeSeconds),
          totalTaskRunCount: Number(data.total_task_run_count ?? statsDay.value.totalTaskRunCount),
          totalBattleCount: Number(data.total_battle_count ?? statsDay.value.totalBattleCount),
          tasks: nextTasks,
        };
      }
    } catch {
      // Ignore malformed SSE heartbeats
    }
  };

  es.onmessage = (evt) => applyPayload(evt.data);
  es.addEventListener("snapshot", (evt) => applyPayload((evt as MessageEvent).data));
  es.addEventListener("update", (evt) => applyPayload((evt as MessageEvent).data));

  es.onerror = () => {
    streamState.value = "reconnecting";
  };
}

async function loadAll(): Promise<void> {
  const scriptName = props.scriptName.trim();
  if (!scriptName) return;
  const seq = ++requestSeq;
  loading.value = true;
  errorMessage.value = "";
  closeStream();

  try {
    const datesRes = await oasApi.getStatsDates(scriptName);
    if (seq !== requestSeq) return;
    if (datesRes.ok && datesRes.data) {
      availableDates.value = datesRes.data.dates;
    } else {
      availableDates.value = [];
    }
    const dayRes = await oasApi.getStatsDay(scriptName, selectedDate.value);
    if (seq !== requestSeq) return;
    if (!dayRes.ok || !dayRes.data) {
      errorMessage.value = dayRes.error ?? t("Network Error");
      statsDay.value = null;
      return;
    }
    statsDay.value = dayRes.data;
    if (isToday.value) {
      connectTodayStream(scriptName, selectedDate.value);
    }
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

function handleDateChange(dateKey: string): void {
  selectedDate.value = dateKey;
  selectedTaskName.value = "";
  void loadAll();
}

watch(
  () => props.scriptName,
  () => {
    selectedDate.value = todayDateKey();
    selectedTaskName.value = "";
    statsDay.value = null;
    void loadAll();
  },
  { immediate: true }
);

onUnmounted(() => {
  closeStream();
});
</script>

<template>
  <div class="stats-panel">
    <!-- Toolbar -->
    <div class="stats-toolbar">
      <div class="stats-toolbar__left">
        <select
          class="stats-select tabular-nums"
          :value="selectedDate"
          :disabled="loading"
          @change="handleDateChange(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="d in dateOptions" :key="d" :value="d">
            {{ d === todayDateKey() ? `${d} (${t('Stats Today')})` : d }}
          </option>
        </select>

        <UiBadge
          v-if="isToday"
          :tone="streamState === 'connected' ? 'accent' : streamState === 'reconnecting' ? 'warning' : 'neutral'"
        >
          <Radio :size="12" :stroke-width="2" />
          <span>
            {{
              streamState === "connected"
                ? t("Stats Connected")
                : streamState === "reconnecting"
                  ? t("Stats Reconnecting")
                  : t("Stats Disconnected")
            }}
          </span>
        </UiBadge>
      </div>

      <UiButton variant="secondary" size="sm" :loading="loading" @click="loadAll">
        <RefreshCw :size="14" :stroke-width="1.8" />
        <span>{{ t("Income Refresh") }}</span>
      </UiButton>
    </div>

    <div v-if="errorMessage" class="stats-error">
      <AlertCircle :size="16" :stroke-width="1.8" />
      <span>{{ errorMessage }}</span>
    </div>

    <template v-else-if="statsDay">
      <!-- KPI Summary -->
      <div class="stats-kpi-grid tabular-nums">
        <div class="stats-kpi">
          <span class="stats-kpi__label">{{ t("Stats Runtime") }}</span>
          <span class="stats-kpi__val">{{ formatStatsDuration(statsDay.totalRuntimeSeconds) }}</span>
        </div>
        <div class="stats-kpi">
          <span class="stats-kpi__label">{{ t("Stats Task Count") }}</span>
          <span class="stats-kpi__val">{{ statsDay.totalTaskRunCount }}</span>
        </div>
        <div class="stats-kpi">
          <span class="stats-kpi__label">{{ t("Stats Battle Count") }}</span>
          <span class="stats-kpi__val">{{ statsDay.totalBattleCount }}</span>
        </div>
      </div>

      <!-- Metric & Sort controls -->
      <div class="stats-controls">
        <div class="stats-metric-pills">
          <button
            v-for="m in metricOptions"
            :key="m.key"
            type="button"
            class="stats-pill"
            :class="{ 'stats-pill--active': metric === m.key }"
            @click="metric = m.key"
          >
            {{ t(m.labelKey) }}
          </button>
        </div>
        <div class="stats-sort-pills">
          <button
            type="button"
            class="stats-pill"
            :class="{ 'stats-pill--active': sortField === 'data' }"
            @click="sortField = 'data'"
          >
            {{ t("Stats Sort Data") }}
          </button>
          <button
            type="button"
            class="stats-pill"
            :class="{ 'stats-pill--active': sortField === 'time' }"
            @click="sortField = 'time'"
          >
            {{ t("Stats Sort Time") }}
          </button>
        </div>
      </div>

      <!-- Bar Chart List -->
      <div v-if="taskRows.length === 0" class="stats-empty">
        {{ t("Stats Empty") }}
      </div>
      <div v-else class="stats-bars">
        <button
          v-for="task in taskRows"
          :key="task.taskName"
          type="button"
          class="stats-bar-row"
          :class="{ 'stats-bar-row--active': selectedTask?.taskName === task.taskName }"
          @click="selectedTaskName = task.taskName"
        >
          <div class="stats-bar-row__head">
            <span class="stats-bar-row__name">{{ t(task.taskName) }}</span>
            <span class="stats-bar-row__val tabular-nums">{{ formatMetricValue(task) }}</span>
          </div>
          <div class="stats-bar-track">
            <div
              class="stats-bar-fill"
              :style="{
                width: `${Math.max(2, Math.round((getTaskMetricValue(task, metric) / maxMetricValue) * 100))}%`,
              }"
            />
          </div>
        </button>
      </div>

      <!-- Run Details -->
      <div v-if="selectedTask" class="stats-details">
        <h4 class="stats-details__title">
          {{ t("Stats Run Details") }} · {{ t(selectedTask.taskName) }}
        </h4>
        <div v-if="selectedTaskRunsDesc.length === 0" class="stats-empty">
          {{ t("Stats Empty") }}
        </div>
        <div v-else class="stats-run-list">
          <div
            v-for="(run, idx) in selectedTaskRunsDesc"
            :key="`${run.startTime}-${idx}`"
            class="stats-run-card tabular-nums"
          >
            <span class="stats-run-badge">{{ selectedTaskRunsDesc.length - idx }}</span>
            <div class="stats-run-meta">
              <div class="stats-run-time">
                {{ formatClockTimeRange(run.startTime, run.endTime) }}
              </div>
              <div class="stats-run-sub">
                <template v-if="run.battle && run.battle.count > 0">
                  {{ t("Stats Battle Count") }}: {{ run.battle.count }} ·
                  {{ t("Stats Battle Avg Duration") }}:
                  {{ formatStatsDuration(run.battle.avgDurationSeconds) }}
                </template>
                <template v-else>{{ t("Stats No Battle") }}</template>
              </div>
            </div>
            <span class="stats-run-dur">{{ formatStatsDuration(run.durationSeconds) }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.stats-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.stats-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.stats-toolbar__left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.stats-select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.stats-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  border: 1px solid rgb(196 91 85 / 30%);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.stats-kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.stats-kpi {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.stats-kpi__label {
  color: var(--text-secondary);
  font-size: 12px;
}

.stats-kpi__val {
  color: var(--text);
  font-size: 19px;
  font-weight: 700;
}

.stats-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.stats-metric-pills,
.stats-sort-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.stats-pill {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.stats-pill--active {
  border-color: var(--info);
  background: var(--info);
  color: var(--text-inverse);
  font-weight: 600;
}

.stats-empty {
  padding: 28px 16px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: 13.5px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-control);
}

.stats-bars {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 260px;
  overflow-y: auto;
  padding-right: 4px;
}

.stats-bar-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}

.stats-bar-row:hover {
  border-color: var(--border-hover);
}

.stats-bar-row--active {
  border-color: var(--info);
  background: var(--info-soft);
}

.stats-bar-row__head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.stats-bar-row__name {
  font-weight: 600;
  color: var(--text);
}

.stats-bar-row__val {
  color: var(--text-secondary);
  font-weight: 600;
}

.stats-bar-track {
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  overflow: hidden;
}

.stats-bar-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--info);
  transition: width 180ms ease;
}

.stats-details {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.stats-details__title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
  color: var(--text);
}

.stats-run-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 220px;
  overflow-y: auto;
  padding-right: 4px;
}

.stats-run-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-soft);
}

.stats-run-badge {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--info-soft);
  color: var(--info);
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}

.stats-run-meta {
  flex: 1 1 auto;
  min-width: 0;
}

.stats-run-time {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.stats-run-sub {
  font-size: 12px;
  color: var(--text-secondary);
}

.stats-run-dur {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent);
}
</style>
