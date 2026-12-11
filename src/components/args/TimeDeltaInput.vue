<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Timer } from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import { ensureTimeDeltaString, pad2 } from "@/types/args";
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

const normalized = computed(() => ensureTimeDeltaString(props.modelValue));
const draftDays = ref(0);
const draftHours = ref(0);
const draftMinutes = ref(0);

const DAY_OPTIONS: WheelOption[] = Array.from({ length: 7 }, (_, i) => ({
  value: i,
  label: String(i),
}));
const HOUR_OPTIONS: WheelOption[] = Array.from({ length: 24 }, (_, i) => ({
  value: i,
  label: pad2(i),
}));
const MINUTE_OPTIONS: WheelOption[] = Array.from({ length: 60 }, (_, i) => ({
  value: i,
  label: pad2(i),
}));

const PRESETS: Array<{ label: string; d: number; h: number; m: number }> = [
  { label: "10m", d: 0, h: 0, m: 10 },
  { label: "30m", d: 0, h: 0, m: 30 },
  { label: "1h", d: 0, h: 1, m: 0 },
  { label: "2h", d: 0, h: 2, m: 0 },
  { label: "6h", d: 0, h: 6, m: 0 },
  { label: "12h", d: 0, h: 12, m: 0 },
  { label: "1d", d: 1, h: 0, m: 0 },
];

function syncFromModel(val: string): void {
  const parts = val.split(/\D+/).map((n) => Number.parseInt(n, 10) || 0);
  draftDays.value = Math.min(6, Math.max(0, parts[0] ?? 0));
  draftHours.value = Math.min(23, Math.max(0, parts[1] ?? 0));
  draftMinutes.value = Math.min(59, Math.max(0, parts[2] ?? 0));
}

watch(normalized, (val) => syncFromModel(val), { immediate: true });

const previewReadable = computed(() => {
  const parts: string[] = [];
  if (draftDays.value > 0) parts.push(`${draftDays.value}${t("Days")}`);
  parts.push(`${pad2(draftHours.value)}:${pad2(draftMinutes.value)}`);
  return parts.join(" ");
});

const rawEmitValue = computed(
  () => `${pad2(draftDays.value)} ${pad2(draftHours.value)}:${pad2(draftMinutes.value)}:00`
);

function commitValue(): void {
  emit("change", rawEmitValue.value);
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
    { key: "d", min: 0, max: 6, len: 1, get: () => draftDays.value, set: (v) => { draftDays.value = v; } },
    { key: "h", min: 0, max: 23, len: 2, get: () => draftHours.value, set: (v) => { draftHours.value = v; } },
    { key: "m", min: 0, max: 59, len: 2, get: () => draftMinutes.value, set: (v) => { draftMinutes.value = v; } },
  ],
  onCommit: commitValue,
  onOpenPopover: () => { void open(); },
  onPasteText: (text) => {
    const parts = text.split(/\D+/).filter(Boolean).map(Number);
    if (parts.length >= 3) {
      draftDays.value = Math.min(6, Math.max(0, parts[0] || 0));
      draftHours.value = Math.min(23, Math.max(0, parts[1] || 0));
      draftMinutes.value = Math.min(59, Math.max(0, parts[2] || 0));
      return true;
    }
    if (parts.length === 2) {
      draftDays.value = 0;
      draftHours.value = Math.min(23, Math.max(0, parts[0] || 0));
      draftMinutes.value = Math.min(59, Math.max(0, parts[1] || 0));
      return true;
    }
    return false;
  },
});

function applyPreset(p: { d: number; h: number; m: number }): void {
  draftDays.value = p.d;
  draftHours.value = p.h;
  draftMinutes.value = p.m;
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
    :aria-label="ariaLabel || 'Duration'"
    @focusout="handleContainerFocusOut($event, rootRef)"
    @paste="handlePaste"
  >
    <div class="tp-segments">
      <span
        :ref="(el) => setSegRef(0, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Days')"
        :aria-valuenow="draftDays"
        aria-valuemin="0"
        aria-valuemax="6"
        @focus="handleSegFocus(0)"
        @keydown="handleSegKeydown(0, $event)"
      >{{ draftDays }}</span>
      <span class="tp-unit">{{ t("Days") }}</span>
      <span
        :ref="(el) => setSegRef(1, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Hours')"
        :aria-valuenow="draftHours"
        aria-valuemin="0"
        aria-valuemax="23"
        @focus="handleSegFocus(1)"
        @keydown="handleSegKeydown(1, $event)"
      >{{ pad2(draftHours) }}</span>
      <span class="tp-sep">:</span>
      <span
        :ref="(el) => setSegRef(2, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Minutes')"
        :aria-valuenow="draftMinutes"
        aria-valuemin="0"
        aria-valuemax="59"
        @focus="handleSegFocus(2)"
        @keydown="handleSegKeydown(2, $event)"
      >{{ pad2(draftMinutes) }}</span>
    </div>

    <button
      type="button"
      class="tp-icon-btn"
      :aria-label="ariaLabel || 'Open duration picker'"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <Timer :size="15" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </div>

  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="popoverRef"
      class="tp-popover"
      role="dialog"
      :aria-label="ariaLabel || 'Duration Picker'"
      :style="{ top: pos.top, left: pos.left }"
    >
      <div class="tp-presets" style="max-width: 240px">
        <button
          v-for="p in PRESETS"
          :key="p.label"
          type="button"
          class="tp-chip tabular-nums"
          @click="applyPreset(p)"
        >
          {{ p.label }}
        </button>
      </div>

      <div class="tp-wheel-wrap">
        <div class="tp-wheel-headers">
          <span class="tp-wheel-header">{{ t("Days") }}</span>
          <span class="tp-wheel-header">{{ t("Hours") }}</span>
          <span class="tp-wheel-header">{{ t("Minutes") }}</span>
        </div>
        <div class="tp-wheel-stage">
          <div class="tp-wheel-band" aria-hidden="true" />
          <WheelColumn v-model="draftDays" :options="DAY_OPTIONS" data-col="days" />
          <WheelColumn v-model="draftHours" :options="HOUR_OPTIONS" data-col="hours" />
          <WheelColumn v-model="draftMinutes" :options="MINUTE_OPTIONS" data-col="minutes" />
        </div>
      </div>

      <div class="tp-foot">
        <div class="tp-preview">
          <span class="tp-preview__main">{{ previewReadable }}</span>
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
