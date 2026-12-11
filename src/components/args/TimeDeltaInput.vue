<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ensureTimeDeltaString, pad2 } from "@/types/args";
import { t } from "@/i18n";

const props = defineProps<{
  modelValue: unknown;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  change: [value: string];
}>();

const normalized = computed(() => ensureTimeDeltaString(props.modelValue));
const days = ref(0);
const hours = ref(0);
const minutes = ref(0);
const seconds = ref(0);

watch(
  normalized,
  (val) => {
    const parts = val.split(/\D+/).map((n) => Number.parseInt(n, 10) || 0);
    days.value = Math.min(6, Math.max(0, parts[0] ?? 0));
    hours.value = Math.min(23, Math.max(0, parts[1] ?? 0));
    minutes.value = Math.min(59, Math.max(0, parts[2] ?? 0));
    seconds.value = Math.min(59, Math.max(0, parts[3] ?? 0));
  },
  { immediate: true }
);

function clampAndEmit(): void {
  const d = Math.min(6, Math.max(0, Math.trunc(days.value || 0)));
  const h = Math.min(23, Math.max(0, Math.trunc(hours.value || 0)));
  const m = Math.min(59, Math.max(0, Math.trunc(minutes.value || 0)));
  const s = Math.min(59, Math.max(0, Math.trunc(seconds.value || 0)));
  days.value = d;
  hours.value = h;
  minutes.value = m;
  seconds.value = s;
  emit("change", `${pad2(d)} ${pad2(h)}:${pad2(m)}:${pad2(s)}`);
}
</script>

<template>
  <div class="delta-grid" :aria-label="ariaLabel">
    <label class="delta-cell">
      <input
        v-model.number="days"
        class="delta-input tabular-nums"
        type="number"
        min="0"
        max="6"
        @change="clampAndEmit"
      />
      <span class="delta-unit">{{ t("Days") }}</span>
    </label>
    <label class="delta-cell">
      <input
        v-model.number="hours"
        class="delta-input tabular-nums"
        type="number"
        min="0"
        max="23"
        @change="clampAndEmit"
      />
      <span class="delta-unit">{{ t("Hours") }}</span>
    </label>
    <label class="delta-cell">
      <input
        v-model.number="minutes"
        class="delta-input tabular-nums"
        type="number"
        min="0"
        max="59"
        @change="clampAndEmit"
      />
      <span class="delta-unit">{{ t("Minutes") }}</span>
    </label>
    <label class="delta-cell">
      <input
        v-model.number="seconds"
        class="delta-input tabular-nums"
        type="number"
        min="0"
        max="59"
        @change="clampAndEmit"
      />
      <span class="delta-unit">{{ t("Seconds") }}</span>
    </label>
  </div>
</template>

<style scoped>
.delta-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.delta-cell {
  display: flex;
  align-items: center;
  min-height: 46px;
  padding: 4px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.delta-cell:focus-within {
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}

.delta-input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 14.5px;
  text-align: center;
}

.delta-input:focus-visible {
  box-shadow: none;
}

.delta-unit {
  flex: 0 0 auto;
  color: var(--text-secondary);
  font-size: 12px;
}
</style>
