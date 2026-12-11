<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Clock } from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import { ensureTimeString, pad2 } from "@/types/args";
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

const normalized = computed(() => ensureTimeString(props.modelValue));
const hours = ref(0);
const minutes = ref(0);

const HOUR_OPTIONS: WheelOption[] = Array.from({ length: 24 }, (_, i) => ({
  value: i,
  label: pad2(i),
}));
const MINUTE_OPTIONS: WheelOption[] = Array.from({ length: 60 }, (_, i) => ({
  value: i,
  label: pad2(i),
}));
const PRESETS = ["00:00", "05:00", "08:00", "12:00", "18:00", "23:00"];

function syncFromModel(val: string): void {
  const parts = val.split(":").map((n) => Number.parseInt(n, 10) || 0);
  hours.value = Math.min(23, Math.max(0, parts[0] ?? 0));
  minutes.value = Math.min(59, Math.max(0, parts[1] ?? 0));
}

watch(normalized, (val) => syncFromModel(val), { immediate: true });

const displayHM = computed(() => `${pad2(hours.value)}:${pad2(minutes.value)}`);

function commitValue(): void {
  emit("change", `${pad2(hours.value)}:${pad2(minutes.value)}:00`);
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
    { key: "h", min: 0, max: 23, len: 2, get: () => hours.value, set: (v) => { hours.value = v; } },
    { key: "m", min: 0, max: 59, len: 2, get: () => minutes.value, set: (v) => { minutes.value = v; } },
  ],
  onCommit: commitValue,
  onOpenPopover: () => { void open(); },
  onPasteText: (text) => {
    const digits = text.replace(/\D/g, "");
    const parts = text.split(/\D+/).filter(Boolean);
    if (parts.length >= 2) {
      hours.value = Math.min(23, Math.max(0, Number(parts[0]) || 0));
      minutes.value = Math.min(59, Math.max(0, Number(parts[1]) || 0));
      return true;
    }
    if (digits.length === 4 || digits.length === 6) {
      hours.value = Math.min(23, Math.max(0, Number(digits.slice(0, 2)) || 0));
      minutes.value = Math.min(59, Math.max(0, Number(digits.slice(2, 4)) || 0));
      return true;
    }
    return false;
  },
});

function applyPreset(preset: string): void {
  const [h, m] = preset.split(":").map(Number);
  hours.value = h ?? 0;
  minutes.value = m ?? 0;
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
    :aria-label="ariaLabel || 'Time'"
    @focusout="handleContainerFocusOut($event, rootRef)"
    @paste="handlePaste"
  >
    <div class="tp-segments">
      <span
        :ref="(el) => setSegRef(0, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Hours')"
        :aria-valuenow="hours"
        aria-valuemin="0"
        aria-valuemax="23"
        @focus="handleSegFocus(0)"
        @keydown="handleSegKeydown(0, $event)"
      >{{ pad2(hours) }}</span>
      <span class="tp-sep">:</span>
      <span
        :ref="(el) => setSegRef(1, el)"
        class="tp-seg"
        role="spinbutton"
        tabindex="0"
        :aria-label="t('Minutes')"
        :aria-valuenow="minutes"
        aria-valuemin="0"
        aria-valuemax="59"
        @focus="handleSegFocus(1)"
        @keydown="handleSegKeydown(1, $event)"
      >{{ pad2(minutes) }}</span>
    </div>

    <button
      type="button"
      class="tp-icon-btn"
      :aria-label="ariaLabel || 'Open time picker'"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <Clock :size="15" :stroke-width="1.8" aria-hidden="true" />
    </button>
  </div>

  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="popoverRef"
      class="tp-popover"
      role="dialog"
      :aria-label="ariaLabel || 'Time Picker'"
      :style="{ top: pos.top, left: pos.left }"
    >
      <div class="tp-presets">
        <button
          v-for="preset in PRESETS"
          :key="preset"
          type="button"
          class="tp-chip tabular-nums"
          @click="applyPreset(preset)"
        >
          {{ preset }}
        </button>
      </div>

      <div class="tp-wheel-wrap">
        <div class="tp-wheel-headers">
          <span class="tp-wheel-header">{{ t("Hours") }}</span>
          <span class="tp-wheel-header">{{ t("Minutes") }}</span>
        </div>
        <div class="tp-wheel-stage">
          <div class="tp-wheel-band" aria-hidden="true" />
          <WheelColumn v-model="hours" :options="HOUR_OPTIONS" data-col="hours" />
          <WheelColumn v-model="minutes" :options="MINUTE_OPTIONS" data-col="minutes" />
        </div>
      </div>

      <div class="tp-foot">
        <div class="tp-preview">
          <span class="tp-preview__main">{{ displayHM }}</span>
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
