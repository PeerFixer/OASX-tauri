<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import { ensureDateTimeString, pad2 } from "@/types/args";
import { t } from "@/i18n";
import { usePickerPopover } from "./usePickerPopover";
import { useTimeSegments } from "./useTimeSegments";
import WheelColumn, { type WheelOption } from "./WheelColumn.vue";
import "./picker.css";

const props = withDefaults(
  defineProps<{
    modelValue: unknown;
    ariaLabel?: string;
    compact?: boolean;
  }>(),
  {
    compact: false,
  }
);

const emit = defineEmits<{
  change: [value: string];
}>();

const rootRef = ref<HTMLElement | null>(null);
const popoverRef = ref<HTMLElement | null>(null);
const { isOpen, pos, open, close, toggle } = usePickerPopover(
  rootRef,
  popoverRef
);

const normalized = computed(() => ensureDateTimeString(props.modelValue));
const draftYear = ref(2026);
const draftMonth = ref(1);
const draftDay = ref(1);
const draftHours = ref(0);
const draftMinutes = ref(0);

const viewYear = ref(2026);
const viewMonth = ref(0);

const HOUR_OPTIONS: WheelOption[] = Array.from({ length: 24 }, (_, i) => ({
  value: i,
  label: pad2(i),
}));
const MINUTE_OPTIONS: WheelOption[] = Array.from({ length: 60 }, (_, i) => ({
  value: i,
  label: pad2(i),
}));
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

function clampDay(): void {
  const maxD = daysInMonth(draftYear.value, draftMonth.value);
  if (draftDay.value > maxD) draftDay.value = maxD;
  if (draftDay.value < 1) draftDay.value = 1;
}

function syncFromModel(full: string): void {
  const [dStr, tStr] = full.split(" ");
  const dParts = (dStr || "2026-01-01").split("-").map((n) => Number.parseInt(n, 10) || 0);
  const tParts = (tStr || "00:00:00").split(":").map((n) => Number.parseInt(n, 10) || 0);
  draftYear.value = Math.min(2099, Math.max(2000, dParts[0] || 2026));
  draftMonth.value = Math.min(12, Math.max(1, dParts[1] || 1));
  draftDay.value = Math.min(31, Math.max(1, dParts[2] || 1));
  clampDay();
  draftHours.value = Math.min(23, Math.max(0, tParts[0] ?? 0));
  draftMinutes.value = Math.min(59, Math.max(0, tParts[1] ?? 0));
  viewYear.value = draftYear.value;
  viewMonth.value = draftMonth.value - 1;
}

watch(normalized, (val) => syncFromModel(val), { immediate: true });

watch(isOpen, (opened) => {
  if (opened) {
    viewYear.value = draftYear.value;
    viewMonth.value = draftMonth.value - 1;
  }
});

const displayText = computed(
  () =>
    `${String(draftYear.value).padStart(4, "0")}-${pad2(draftMonth.value)}-${pad2(draftDay.value)} ${pad2(draftHours.value)}:${pad2(draftMinutes.value)}`
);

function commitValue(): void {
  clampDay();
  emit("change", `${displayText.value}:00`);
}

const {
  setSegRef,
  handleSegFocus,
  handleSegKeydown,
  handleContainerFocusOut,
  handlePaste,
  markClean,
} = useTimeSegments({
  segments: [
    {
      key: "y",
      min: 2000,
      max: 2099,
      len: 4,
      get: () => draftYear.value,
      set: (v) => { draftYear.value = v; clampDay(); },
    },
    {
      key: "mo",
      min: 1,
      max: 12,
      len: 2,
      get: () => draftMonth.value,
      set: (v) => { draftMonth.value = v; clampDay(); },
    },
    {
      key: "d",
      min: 1,
      max: 31,
      len: 2,
      get: () => draftDay.value,
      set: (v) => { draftDay.value = Math.min(daysInMonth(draftYear.value, draftMonth.value), v); },
    },
    {
      key: "h",
      min: 0,
      max: 23,
      len: 2,
      get: () => draftHours.value,
      set: (v) => { draftHours.value = v; },
    },
    {
      key: "m",
      min: 0,
      max: 59,
      len: 2,
      get: () => draftMinutes.value,
      set: (v) => { draftMinutes.value = v; },
    },
  ],
  onCommit: commitValue,
  onOpenPopover: () => { void open(); },
  onPasteText: (text) => {
    const parts = text.split(/\D+/).filter(Boolean).map(Number);
    if (parts.length >= 5) {
      draftYear.value = Math.min(2099, Math.max(2000, parts[0] || 2026));
      draftMonth.value = Math.min(12, Math.max(1, parts[1] || 1));
      draftDay.value = Math.min(31, Math.max(1, parts[2] || 1));
      clampDay();
      draftHours.value = Math.min(23, Math.max(0, parts[3] || 0));
      draftMinutes.value = Math.min(59, Math.max(0, parts[4] || 0));
      return true;
    }
    return false;
  },
});

interface CalCell {
  key: string;
  year: number;
  month: number;
  day: number;
  muted: boolean;
  isToday: boolean;
  isSelected: boolean;
}

const calendarCells = computed<CalCell[]>(() => {
  const y = viewYear.value;
  const m = viewMonth.value;
  const firstOfMonth = new Date(y, m, 1);
  const offset = (firstOfMonth.getDay() + 6) % 7;
  const start = new Date(y, m, 1 - offset);
  const now = new Date();
  const todayY = now.getFullYear();
  const todayM = now.getMonth() + 1;
  const todayD = now.getDate();

  const cells: CalCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const cy = d.getFullYear();
    const cm = d.getMonth() + 1;
    const cd = d.getDate();
    cells.push({
      key: `${cy}-${cm}-${cd}`,
      year: cy,
      month: cm,
      day: cd,
      muted: d.getMonth() !== m,
      isToday: cy === todayY && cm === todayM && cd === todayD,
      isSelected: cy === draftYear.value && cm === draftMonth.value && cd === draftDay.value,
    });
  }
  return cells;
});

function shiftMonth(delta: number): void {
  const next = new Date(viewYear.value, viewMonth.value + delta, 1);
  viewYear.value = next.getFullYear();
  viewMonth.value = next.getMonth();
}

function selectDay(cell: CalCell): void {
  draftYear.value = cell.year;
  draftMonth.value = cell.month;
  draftDay.value = cell.day;
  viewYear.value = cell.year;
  viewMonth.value = cell.month - 1;
}

function applyQuick(kind: "now" | "10m" | "1h" | "tomorrow"): void {
  const d = new Date();
  if (kind === "10m") {
    d.setMinutes(d.getMinutes() + 10);
  } else if (kind === "1h") {
    d.setHours(d.getHours() + 1);
  } else if (kind === "tomorrow") {
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
  }
  draftYear.value = d.getFullYear();
  draftMonth.value = d.getMonth() + 1;
  draftDay.value = d.getDate();
  draftHours.value = d.getHours();
  draftMinutes.value = d.getMinutes();
  viewYear.value = draftYear.value;
  viewMonth.value = draftMonth.value - 1;
}

function handleCancel(): void {
  syncFromModel(normalized.value);
  markClean();
  close(false);
}

function handleConfirm(): void {
  markClean();
  commitValue();
  close(false);
}
</script>

<template>
  <div
    ref="rootRef"
    class="tp-field"
    :class="{
      'tp-field--open': isOpen,
      'tp-field--compact': compact,
    }"
    role="group"
    :aria-label="ariaLabel || 'DateTime'"
    @focusout="handleContainerFocusOut($event, rootRef)"
    @paste="handlePaste"
  >
    <div class="tp-segments">
      <span
        :ref="(el) => setSegRef(0, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        aria-label="Year"
        :aria-valuenow="draftYear"
        aria-valuemin="2000"
        aria-valuemax="2099"
        @focus="handleSegFocus(0)"
        @keydown="handleSegKeydown(0, $event)"
      >{{ String(draftYear).padStart(4, "0") }}</span>
      <span class="tp-sep">-</span>
      <span
        :ref="(el) => setSegRef(1, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        aria-label="Month"
        :aria-valuenow="draftMonth"
        aria-valuemin="1"
        aria-valuemax="12"
        @focus="handleSegFocus(1)"
        @keydown="handleSegKeydown(1, $event)"
      >{{ pad2(draftMonth) }}</span>
      <span class="tp-sep">-</span>
      <span
        :ref="(el) => setSegRef(2, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Days')"
        :aria-valuenow="draftDay"
        aria-valuemin="1"
        aria-valuemax="31"
        @focus="handleSegFocus(2)"
        @keydown="handleSegKeydown(2, $event)"
      >{{ pad2(draftDay) }}</span>
      <span class="tp-sep tp-sep--space" />
      <span
        :ref="(el) => setSegRef(3, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Hours')"
        :aria-valuenow="draftHours"
        aria-valuemin="0"
        aria-valuemax="23"
        @focus="handleSegFocus(3)"
        @keydown="handleSegKeydown(3, $event)"
      >{{ pad2(draftHours) }}</span>
      <span class="tp-sep">:</span>
      <span
        :ref="(el) => setSegRef(4, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Minutes')"
        :aria-valuenow="draftMinutes"
        aria-valuemin="0"
        aria-valuemax="59"
        @focus="handleSegFocus(4)"
        @keydown="handleSegKeydown(4, $event)"
      >{{ pad2(draftMinutes) }}</span>
    </div>

    <button
      type="button"
      class="tp-icon-btn"
      :aria-label="ariaLabel || 'Open datetime picker'"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <CalendarClock :size="15" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </div>

  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="popoverRef"
      class="tp-popover"
      role="dialog"
      :aria-label="ariaLabel || 'DateTime Picker'"
      :style="{ top: pos.top, left: pos.left }"
    >
      <div class="tp-presets">
        <button type="button" class="tp-chip" @click="applyQuick('now')">
          {{ t("Now") === "Now" ? "现在" : t("Now") }}
        </button>
        <button type="button" class="tp-chip" @click="applyQuick('10m')">+10m</button>
        <button type="button" class="tp-chip" @click="applyQuick('1h')">+1h</button>
        <button type="button" class="tp-chip" @click="applyQuick('tomorrow')">
          {{ t("Tomorrow 00:00") === "Tomorrow 00:00" ? "明天 00:00" : t("Tomorrow 00:00") }}
        </button>
      </div>

      <div class="tp-dt-body">
        <div class="tp-cal">
          <div class="tp-cal__head">
            <button
              type="button"
              class="tp-cal__nav"
              aria-label="Previous month"
              @click="shiftMonth(-1)"
            >
              <ChevronLeft :size="15" :stroke-width="1.8" />
            </button>
            <span class="tabular-nums">{{ viewYear }}-{{ pad2(viewMonth + 1) }}</span>
            <button
              type="button"
              class="tp-cal__nav"
              aria-label="Next month"
              @click="shiftMonth(1)"
            >
              <ChevronRight :size="15" :stroke-width="1.8" />
            </button>
          </div>
          <div class="tp-cal__grid">
            <span v-for="w in WEEKDAYS" :key="w" class="tp-cal__weekday">{{ w }}</span>
            <button
              v-for="cell in calendarCells"
              :key="cell.key"
              type="button"
              class="tp-cal__day"
              :class="{
                'tp-cal__day--muted': cell.muted,
                'tp-cal__day--today': cell.isToday,
                'tp-cal__day--selected': cell.isSelected,
              }"
              @click="selectDay(cell)"
            >
              {{ cell.day }}
            </button>
          </div>
        </div>

        <div class="tp-wheel-wrap">
          <div class="tp-wheel-headers">
            <span class="tp-wheel-header">{{ t("Hours") }}</span>
            <span class="tp-wheel-header">{{ t("Minutes") }}</span>
          </div>
          <div class="tp-wheel-stage">
            <div class="tp-wheel-band" aria-hidden="true" />
            <WheelColumn v-model="draftHours" :options="HOUR_OPTIONS" data-col="hours" />
            <WheelColumn v-model="draftMinutes" :options="MINUTE_OPTIONS" data-col="minutes" />
          </div>
        </div>
      </div>

      <div class="tp-foot">
        <div class="tp-preview">
          <span class="tp-preview__main">{{ displayText }}</span>
        </div>
        <div class="tp-foot__actions">
          <UiButton variant="secondary" size="sm" @click="handleCancel">
            {{ t("Cancel") }}
          </UiButton>
          <UiButton variant="primary" size="sm" @click="handleConfirm">
            {{ t("Confirm") }}
          </UiButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
