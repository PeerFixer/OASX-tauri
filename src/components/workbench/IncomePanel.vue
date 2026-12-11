<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CalendarDays,
  Trash2,
  AlertCircle,
} from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import UiModal from "@/components/ui/UiModal.vue";
import { oasApi } from "@/services/oas-api";
import { useAppStore } from "@/stores/app";
import { t } from "@/i18n";
import {
  INCOME_HISTORY_RANGES,
  INCOME_RESOURCE_NAMES,
  buildIncomeChartPoints,
  computeIncomeRangeStats,
  formatIncomeAxisValue,
  formatIncomeDayLabel,
  formatIncomeSignedValue,
  formatIncomeTimeLabel,
  formatIncomeValue,
  incomeResourceIconUrl,
  incomeResourceLabelKey,
  niceIncomeAxis,
  type IncomeDay,
  type IncomeHistory,
} from "@/types/income";

const props = defineProps<{
  scriptName: string;
}>();

const appStore = useAppStore();

const availableDates = ref<string[]>([]);
const selectedDate = ref("");
const incomeDay = ref<IncomeDay | null>(null);
const loading = ref(false);
const errorMessage = ref("");

const historyDays = ref<number>(30);
const selectedResource = ref<string>("gold");
const history = ref<IncomeHistory | null>(null);
const loadingHistory = ref(false);
const hoveredIdx = ref<number | null>(null);

// Calendar record management modal
const manageOpen = ref(false);
const calendarYear = ref(new Date().getFullYear());
const calendarMonth = ref(new Date().getMonth()); // 0-indexed
const selectedForDelete = ref<Set<string>>(new Set());
const deleting = ref(false);
const confirmMode = ref<"none" | "selected" | "all">("none");

let requestSeq = 0;

const dateSet = computed(() => new Set(availableDates.value));

const selectedDateIndex = computed(() =>
  availableDates.value.indexOf(selectedDate.value)
);

// availableDates is newest first: prev day = index + 1, next day = index - 1
const canGoPrevDay = computed(
  () =>
    selectedDateIndex.value !== -1 &&
    selectedDateIndex.value < availableDates.value.length - 1
);
const canGoNextDay = computed(() => selectedDateIndex.value > 0);

const collectedTimeText = computed(() =>
  incomeDay.value ? formatIncomeTimeLabel(incomeDay.value.collectedAt) : ""
);

const chartPoints = computed(() =>
  buildIncomeChartPoints(history.value, selectedResource.value)
);

const rangeStats = computed(() => computeIncomeRangeStats(chartPoints.value));

// SVG geometry
const SVG_W = 640;
const SVG_H = 220;
const PAD_L = 56;
const PAD_R = 20;
const PAD_T = 16;
const PAD_B = 30;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const chartModel = computed(() => {
  const pts = chartPoints.value;
  if (pts.length === 0) return null;

  const minVal = Math.min(...pts.map((p) => p.value));
  const maxVal = Math.max(...pts.map((p) => p.value));
  const { axisMin, axisMax, step } = niceIncomeAxis(minVal, maxVal);
  const ySpan = axisMax - axisMin || 1;

  const minX = pts[0]!.dayOffset;
  const maxX = pts[pts.length - 1]!.dayOffset;
  const xSpan = maxX - minX;

  const coords = pts.map((p, idx) => {
    const x =
      xSpan === 0
        ? PAD_L + PLOT_W / 2
        : PAD_L + ((p.dayOffset - minX) / xSpan) * PLOT_W;
    const y = PAD_T + PLOT_H - ((p.value - axisMin) / ySpan) * PLOT_H;
    return { x, y, point: p, idx };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath =
    coords.length >= 2
      ? `M ${coords[0]!.x.toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} ` +
        coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ") +
        ` L ${coords[coords.length - 1]!.x.toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} Z`
      : "";

  const yTicks: Array<{ y: number; label: string }> = [];
  for (let v = axisMin; v <= axisMax + step * 0.001; v += step) {
    const y = PAD_T + PLOT_H - ((v - axisMin) / ySpan) * PLOT_H;
    yTicks.push({
      y,
      label: formatIncomeAxisValue(v, ySpan, selectedResource.value),
    });
  }

  // Adaptive X labels (up to 6 evenly spaced)
  const maxLabels = 6;
  const xTicks: Array<{ x: number; label: string }> = [];
  if (coords.length <= maxLabels) {
    for (const c of coords) {
      xTicks.push({ x: c.x, label: formatIncomeDayLabel(c.point.dateKey) });
    }
  } else {
    for (let i = 0; i < maxLabels; i++) {
      const targetIdx = Math.round((i * (coords.length - 1)) / (maxLabels - 1));
      const c = coords[targetIdx]!;
      xTicks.push({ x: c.x, label: formatIncomeDayLabel(c.point.dateKey) });
    }
  }

  // Decimate visible dots if too many points
  const dotStride = Math.max(1, Math.ceil(coords.length / 28));

  return { coords, polyline, areaPath, yTicks, xTicks, dotStride };
});

const hoveredCoord = computed(() => {
  if (hoveredIdx.value === null || !chartModel.value) return null;
  return chartModel.value.coords[hoveredIdx.value] ?? null;
});

function syncCalendarToLatest(): void {
  if (availableDates.value.length === 0) return;
  const currentPrefix = `${String(calendarYear.value).padStart(4, "0")}-${String(calendarMonth.value + 1).padStart(2, "0")}`;
  if (availableDates.value.some((d) => d.startsWith(currentPrefix))) return;
  const newest = availableDates.value[0]!;
  const parts = newest.split("-");
  if (parts.length >= 2) {
    calendarYear.value = Number.parseInt(parts[0]!, 10);
    calendarMonth.value = Number.parseInt(parts[1]!, 10) - 1;
  }
}

const calendarLabel = computed(
  () =>
    `${String(calendarYear.value).padStart(4, "0")}-${String(calendarMonth.value + 1).padStart(2, "0")}`
);

const calendarCells = computed(() => {
  const year = calendarYear.value;
  const month = calendarMonth.value;
  const firstDow = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ day: number | null; dateKey: string; hasRecord: boolean }> = [];
  for (let i = 0; i < firstDow; i++) {
    cells.push({ day: null, dateKey: "", hasRecord: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ day: d, dateKey: key, hasRecord: dateSet.value.has(key) });
  }
  return cells;
});

async function bootstrap(): Promise<void> {
  const targetScript = props.scriptName.trim();
  if (!targetScript) return;
  const seq = ++requestSeq;
  loading.value = true;
  errorMessage.value = "";
  try {
    const datesRes = await oasApi.getIncomeDates(targetScript);
    if (seq !== requestSeq) return;
    if (!datesRes.ok || !datesRes.data) {
      errorMessage.value = datesRes.error ?? t("Network Error");
      availableDates.value = [];
      selectedDate.value = "";
      incomeDay.value = null;
      history.value = null;
      return;
    }
    availableDates.value = datesRes.data.dates;
    syncCalendarToLatest();
    if (availableDates.value.length === 0) {
      selectedDate.value = "";
      incomeDay.value = null;
      history.value = null;
      return;
    }
    const nextDate = availableDates.value.includes(selectedDate.value)
      ? selectedDate.value
      : availableDates.value[0]!;
    selectedDate.value = nextDate;
    await Promise.all([loadDay(nextDate, seq), loadHistory(seq)]);
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

async function loadDay(dateKey: string, seq = requestSeq): Promise<void> {
  const targetScript = props.scriptName.trim();
  if (!targetScript || !dateKey) return;
  loading.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.getIncomeDay(targetScript, dateKey);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = res.error ?? t("Network Error");
      incomeDay.value = null;
      return;
    }
    incomeDay.value = res.data;
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

async function loadHistory(seq = requestSeq): Promise<void> {
  const targetScript = props.scriptName.trim();
  if (!targetScript) return;
  loadingHistory.value = true;
  try {
    const res = await oasApi.getIncomeHistory(targetScript, historyDays.value);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      history.value = null;
      return;
    }
    history.value = res.data;
    hoveredIdx.value = null;
  } finally {
    if (seq === requestSeq) {
      loadingHistory.value = false;
    }
  }
}

function selectDate(dateKey: string): void {
  if (!dateKey || dateKey === selectedDate.value) return;
  selectedDate.value = dateKey;
  void loadDay(dateKey);
}

function stepDay(delta: number): void {
  const nextIdx = selectedDateIndex.value - delta;
  if (nextIdx >= 0 && nextIdx < availableDates.value.length) {
    selectDate(availableDates.value[nextIdx]!);
  }
}

function selectRange(days: number): void {
  if (historyDays.value === days) return;
  historyDays.value = days;
  void loadHistory();
}

function stepMonth(delta: number): void {
  const next = new Date(calendarYear.value, calendarMonth.value + delta, 1);
  calendarYear.value = next.getFullYear();
  calendarMonth.value = next.getMonth();
}

function toggleDeleteDate(dateKey: string): void {
  if (!dateSet.value.has(dateKey)) return;
  const next = new Set(selectedForDelete.value);
  if (next.has(dateKey)) {
    next.delete(dateKey);
  } else {
    next.add(dateKey);
  }
  selectedForDelete.value = next;
}

function selectAllInMonth(): void {
  const prefix = calendarLabel.value;
  const next = new Set(selectedForDelete.value);
  for (const d of availableDates.value) {
    if (d.startsWith(prefix)) next.add(d);
  }
  selectedForDelete.value = next;
}

function clearSelection(): void {
  selectedForDelete.value = new Set();
}

function openManageModal(): void {
  syncCalendarToLatest();
  selectedForDelete.value = new Set();
  confirmMode.value = "none";
  manageOpen.value = true;
}

async function executeDelete(mode: "selected" | "all"): Promise<void> {
  if (deleting.value) return;
  const targetScript = props.scriptName.trim();
  if (!targetScript) return;
  const dates = Array.from(selectedForDelete.value);
  if (mode === "selected" && dates.length === 0) return;

  deleting.value = true;
  try {
    const res =
      mode === "all"
        ? await oasApi.deleteAllIncomeDates(targetScript)
        : await oasApi.deleteIncomeDates(targetScript, dates);
    if (!res.ok || !res.data) {
      appStore.pushToast(t("Network Error"), res.error ?? "", "error");
      return;
    }
    appStore.pushToast(
      t("Income Deleted"),
      `${res.data.deleted.length}`,
      "success"
    );
    selectedForDelete.value = new Set();
    confirmMode.value = "none";
    await bootstrap();
  } finally {
    deleting.value = false;
  }
}

function rangeLabel(days: number): string {
  return days >= 365 ? t("Income Range Year") : `${days}${t("Income Range Day")}`;
}

watch(
  () => props.scriptName,
  () => {
    selectedDate.value = "";
    incomeDay.value = null;
    history.value = null;
    availableDates.value = [];
    void bootstrap();
  },
  { immediate: true }
);
</script>

<template>
  <div class="income-panel">
    <!-- Toolbar -->
    <div class="income-toolbar">
      <div class="income-date-nav">
        <UiButton
          variant="secondary"
          size="icon"
          :disabled="!canGoPrevDay || loading"
          :title="t('Income Prev Month')"
          @click="stepDay(-1)"
        >
          <ChevronLeft :size="15" :stroke-width="1.8" />
        </UiButton>
        <select
          v-if="availableDates.length > 0"
          class="income-date-select tabular-nums"
          :value="selectedDate"
          :disabled="loading"
          @change="selectDate(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="d in availableDates" :key="d" :value="d">
            {{ d }}
          </option>
        </select>
        <span v-else class="income-date-placeholder">{{ t("Income Pick Date") }}</span>
        <UiButton
          variant="secondary"
          size="icon"
          :disabled="!canGoNextDay || loading"
          :title="t('Income Next Month')"
          @click="stepDay(1)"
        >
          <ChevronRight :size="15" :stroke-width="1.8" />
        </UiButton>
      </div>

      <div class="income-toolbar-actions">
        <UiButton
          variant="secondary"
          size="sm"
          :disabled="availableDates.length === 0"
          @click="openManageModal"
        >
          <CalendarDays :size="14" :stroke-width="1.8" />
          <span>{{ t("Income Manage") }}</span>
        </UiButton>
        <UiButton
          variant="secondary"
          size="sm"
          :loading="loading"
          @click="bootstrap"
        >
          <RefreshCw :size="14" :stroke-width="1.8" />
          <span>{{ t("Income Refresh") }}</span>
        </UiButton>
      </div>
    </div>

    <!-- Error banner -->
    <div v-if="errorMessage" class="income-banner income-banner--error">
      <AlertCircle :size="16" :stroke-width="1.8" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Empty state -->
    <div v-else-if="!loading && availableDates.length === 0" class="income-empty">
      {{ t("Income Empty") }}
    </div>

    <template v-else>
      <!-- Meta strip -->
      <div v-if="incomeDay" class="income-meta tabular-nums">
        <span v-if="collectedTimeText">
          {{ t("Income Collected At") }} {{ collectedTimeText }}
        </span>
        <span v-if="incomeDay.baselineDate">
          · {{ t("Income Compare With") }} {{ formatIncomeDayLabel(incomeDay.baselineDate) }}
        </span>
      </div>

      <!-- 8 Resource Tiles -->
      <div v-if="incomeDay && incomeDay.items.length > 0" class="income-tiles">
        <button
          v-for="item in incomeDay.items"
          :key="item.name"
          type="button"
          class="income-tile"
          :class="{ 'income-tile--active': selectedResource === item.name }"
          @click="selectedResource = item.name"
        >
          <div class="income-tile__head">
            <img
              class="income-tile__icon"
              :src="incomeResourceIconUrl(item.name)"
              :alt="t(incomeResourceLabelKey(item.name))"
            />
            <span class="income-tile__name">{{ t(incomeResourceLabelKey(item.name)) }}</span>
          </div>
          <div class="income-tile__val tabular-nums">
            {{ formatIncomeValue(item.value, item.name) }}
          </div>
          <div
            class="income-tile__delta tabular-nums"
            :class="{
              'income-delta--up': item.delta !== null && item.delta > 0,
              'income-delta--down': item.delta !== null && item.delta < 0,
            }"
          >
            {{ item.delta === null ? "--" : formatIncomeSignedValue(item.delta, item.name) }}
          </div>
        </button>
      </div>

      <!-- Trend Section -->
      <div class="income-trend-card">
        <div class="income-trend-head">
          <h4 class="income-trend-title">{{ t("Income Trend Title") }}</h4>
          <div class="income-range-pills">
            <button
              v-for="days in INCOME_HISTORY_RANGES"
              :key="days"
              type="button"
              class="income-pill"
              :class="{ 'income-pill--active': historyDays === days }"
              @click="selectRange(days)"
            >
              {{ rangeLabel(days) }}
            </button>
          </div>
        </div>

        <div class="income-resource-chips">
          <button
            v-for="resName in INCOME_RESOURCE_NAMES"
            :key="resName"
            type="button"
            class="income-res-chip"
            :class="{ 'income-res-chip--active': selectedResource === resName }"
            @click="selectedResource = resName"
          >
            <img
              class="income-res-chip__icon"
              :src="incomeResourceIconUrl(resName)"
              :alt="t(incomeResourceLabelKey(resName))"
            />
            <span>{{ t(incomeResourceLabelKey(resName)) }}</span>
          </button>
        </div>

        <!-- Range Summary Stats -->
        <div v-if="rangeStats" class="income-stats-strip tabular-nums">
          <div class="income-stat">
            <span class="income-stat__label">{{ t("Income Stat First") }}</span>
            <span class="income-stat__val">{{ formatIncomeValue(rangeStats.first, selectedResource) }}</span>
          </div>
          <div class="income-stat">
            <span class="income-stat__label">{{ t("Income Stat Last") }}</span>
            <span class="income-stat__val">{{ formatIncomeValue(rangeStats.last, selectedResource) }}</span>
          </div>
          <div class="income-stat">
            <span class="income-stat__label">{{ t("Income Stat Change") }}</span>
            <span
              class="income-stat__val"
              :class="{
                'income-delta--up': rangeStats.change !== null && rangeStats.change > 0,
                'income-delta--down': rangeStats.change !== null && rangeStats.change < 0,
              }"
            >
              {{ formatIncomeSignedValue(rangeStats.change, selectedResource) }}
            </span>
          </div>
          <div class="income-stat">
            <span class="income-stat__label">{{ t("Income Stat Days") }}</span>
            <span class="income-stat__val">{{ rangeStats.count }}</span>
          </div>
        </div>

        <!-- Trend Chart -->
        <div v-if="loadingHistory" class="income-trend-empty">
          {{ t("Income Trend Loading") }}...
        </div>
        <div v-else-if="!chartModel" class="income-trend-empty">
          {{ t("Income Trend Empty") }}
        </div>
        <div v-else class="income-chart-wrap">
          <svg
            class="income-chart-svg"
            :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
            preserveAspectRatio="xMidYMid meet"
            @mouseleave="hoveredIdx = null"
          >
            <!-- Horizontal grid & Y labels -->
            <g v-for="(tick, idx) in chartModel.yTicks" :key="`y-${idx}`">
              <line
                :x1="PAD_L"
                :x2="SVG_W - PAD_R"
                :y1="tick.y"
                :y2="tick.y"
                class="chart-grid-line"
              />
              <text
                :x="PAD_L - 8"
                :y="tick.y + 4"
                text-anchor="end"
                class="chart-axis-text"
              >
                {{ tick.label }}
              </text>
            </g>

            <!-- X axis labels -->
            <text
              v-for="(tick, idx) in chartModel.xTicks"
              :key="`x-${idx}`"
              :x="tick.x"
              :y="SVG_H - 8"
              text-anchor="middle"
              class="chart-axis-text"
            >
              {{ tick.label }}
            </text>

            <!-- Area fill -->
            <path v-if="chartModel.areaPath" :d="chartModel.areaPath" class="chart-area" />

            <!-- Trend polyline -->
            <polyline
              v-if="chartModel.coords.length >= 2"
              :points="chartModel.polyline"
              class="chart-line"
              fill="none"
            />

            <!-- Hover vertical guide -->
            <line
              v-if="hoveredCoord"
              :x1="hoveredCoord.x"
              :x2="hoveredCoord.x"
              :y1="PAD_T"
              :y2="PAD_T + PLOT_H"
              class="chart-hover-line"
            />

            <!-- Data points & hover hit targets -->
            <g v-for="c in chartModel.coords" :key="c.point.dateKey">
              <circle
                v-if="c.idx % chartModel.dotStride === 0 || c.idx === chartModel.coords.length - 1 || hoveredIdx === c.idx"
                :cx="c.x"
                :cy="c.y"
                :r="hoveredIdx === c.idx ? 5 : 3"
                class="chart-dot"
              />
              <circle
                :cx="c.x"
                :cy="c.y"
                r="14"
                fill="transparent"
                class="chart-hit"
                @mouseenter="hoveredIdx = c.idx"
              />
            </g>
          </svg>

          <div v-if="hoveredCoord" class="income-chart-tooltip tabular-nums">
            <span class="income-chart-tooltip__date">{{ hoveredCoord.point.dateKey }}</span>
            <span class="income-chart-tooltip__val">
              {{ hoveredCoord.point.value.toLocaleString() }}
            </span>
          </div>
        </div>
      </div>
    </template>

    <!-- Calendar Record Management Modal -->
    <UiModal
      :open="manageOpen"
      :title="t('Income Manage')"
      :subtitle="t('Income Manage Hint')"
      width="460px"
      @close="manageOpen = false"
    >
      <div class="cal-box">
        <div class="cal-head">
          <UiButton variant="secondary" size="icon" @click="stepMonth(-1)">
            <ChevronLeft :size="15" :stroke-width="1.8" />
          </UiButton>
          <span class="cal-month tabular-nums">{{ calendarLabel }}</span>
          <UiButton variant="secondary" size="icon" @click="stepMonth(1)">
            <ChevronRight :size="15" :stroke-width="1.8" />
          </UiButton>
        </div>

        <div class="cal-weekdays">
          <span v-for="w in ['日', '一', '二', '三', '四', '五', '六']" :key="w">{{ w }}</span>
        </div>

        <div class="cal-grid">
          <template v-for="(cell, idx) in calendarCells" :key="idx">
            <span v-if="cell.day === null" class="cal-cell cal-cell--empty" />
            <button
              v-else
              type="button"
              class="cal-cell tabular-nums"
              :class="{
                'cal-cell--has': cell.hasRecord,
                'cal-cell--selected': selectedForDelete.has(cell.dateKey),
              }"
              :disabled="!cell.hasRecord"
              @click="toggleDeleteDate(cell.dateKey)"
            >
              {{ cell.day }}
            </button>
          </template>
        </div>

        <div class="cal-actions">
          <UiButton variant="secondary" size="sm" @click="selectAllInMonth">
            {{ t("Income Select All Month") }}
          </UiButton>
          <UiButton
            variant="secondary"
            size="sm"
            :disabled="selectedForDelete.size === 0"
            @click="clearSelection"
          >
            {{ t("Income Clear Selection") }}
          </UiButton>
        </div>

        <div v-if="confirmMode !== 'none'" class="cal-confirm">
          <p class="cal-confirm__text">
            {{ t("Income Delete Confirm") }}
            ({{ confirmMode === "all" ? availableDates.length : selectedForDelete.size }})
          </p>
          <div class="cal-confirm__btns">
            <UiButton variant="secondary" size="sm" @click="confirmMode = 'none'">
              {{ t("Cancel") }}
            </UiButton>
            <UiButton
              variant="danger-solid"
              size="sm"
              :loading="deleting"
              @click="executeDelete(confirmMode)"
            >
              {{ t("Confirm") }}
            </UiButton>
          </div>
        </div>
      </div>

      <template #footer>
        <UiButton
          variant="danger"
          size="sm"
          :disabled="availableDates.length === 0 || deleting"
          @click="confirmMode = 'all'"
        >
          {{ t("Income Delete All") }}
        </UiButton>
        <UiButton
          variant="danger-solid"
          size="sm"
          :disabled="selectedForDelete.size === 0 || deleting"
          @click="confirmMode = 'selected'"
        >
          <Trash2 :size="14" :stroke-width="1.8" />
          <span>{{ t("Income Delete Selected") }} ({{ selectedForDelete.size }})</span>
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<style scoped>
.income-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.income-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.income-date-nav,
.income-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.income-date-select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.income-date-placeholder {
  color: var(--text-tertiary);
  font-size: 13px;
  padding: 0 8px;
}

.income-meta {
  color: var(--text-secondary);
  font-size: 12.5px;
}

.income-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  font-size: 13px;
}

.income-banner--error {
  border: 1px solid rgb(196 91 85 / 30%);
  background: var(--danger-soft);
  color: var(--danger);
}

.income-empty {
  padding: 36px 16px;
  text-align: center;
  color: var(--text-secondary);
  font-size: 13.5px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.income-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
  gap: 10px;
}

.income-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--transition-fast),
    background var(--transition-fast),
    box-shadow var(--transition-fast);
}

.income-tile:hover {
  border-color: var(--border-hover);
  background: var(--surface);
}

.income-tile--active {
  border-color: var(--info);
  background: var(--info-soft);
}

.income-tile__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.income-tile__icon {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.income-tile__name {
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
}

.income-tile__val {
  color: var(--text);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.25;
}

.income-tile__delta {
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 600;
}

.income-delta--up {
  color: #e0533d;
}

.income-delta--down {
  color: #2e9e5b;
}

.income-trend-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.income-trend-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.income-trend-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
  color: var(--text);
}

.income-range-pills,
.income-resource-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.income-pill {
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.income-pill--active {
  border-color: var(--info);
  background: var(--info);
  color: var(--text-inverse);
}

.income-res-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.income-res-chip--active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}

.income-res-chip__icon {
  width: 15px;
  height: 15px;
  object-fit: contain;
}

.income-stats-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.income-stat {
  display: flex;
  flex-direction: column;
  padding: 8px 10px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  background: var(--surface);
}

.income-stat__label {
  color: var(--text-tertiary);
  font-size: 11.5px;
}

.income-stat__val {
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
}

.income-trend-empty {
  padding: 28px 12px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: 13px;
}

.income-chart-wrap {
  position: relative;
}

.income-chart-svg {
  width: 100%;
  height: auto;
  display: block;
}

.chart-grid-line {
  stroke: var(--border-subtle);
  stroke-width: 1;
}

.chart-axis-text {
  fill: var(--text-tertiary);
  font-size: 11px;
  font-family: var(--font-mono);
}

.chart-area {
  fill: rgb(65 100 147 / 12%);
}

.chart-line {
  stroke: var(--info);
  stroke-width: 2.2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.chart-dot {
  fill: var(--surface);
  stroke: var(--info);
  stroke-width: 2;
}

.chart-hover-line {
  stroke: var(--border-strong);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.chart-hit {
  cursor: pointer;
}

.income-chart-tooltip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
  font-size: 12.5px;
}

.income-chart-tooltip__date {
  color: var(--text-secondary);
}

.income-chart-tooltip__val {
  color: var(--text);
  font-weight: 700;
}

/* Calendar Modal */
.cal-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cal-month {
  font-size: 15px;
  font-weight: 700;
}

.cal-weekdays,
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
  text-align: center;
}

.cal-weekdays {
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 600;
}

.cal-cell {
  height: 36px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-tertiary);
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.cal-cell--has {
  border-color: var(--border);
  background: var(--surface-soft);
  color: var(--text);
  font-weight: 600;
  cursor: pointer;
}

.cal-cell--has:hover {
  border-color: var(--info);
}

.cal-cell--selected {
  border-color: var(--danger);
  background: var(--danger-soft);
  color: var(--danger);
}

.cal-actions {
  display: flex;
  gap: 8px;
}

.cal-confirm {
  padding: 10px 12px;
  border: 1px solid rgb(196 91 85 / 35%);
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cal-confirm__text {
  margin: 0;
  color: var(--danger);
  font-size: 13px;
  font-weight: 600;
}

.cal-confirm__btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
