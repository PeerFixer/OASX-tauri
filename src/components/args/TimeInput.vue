<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ensureTimeString, pad2 } from "@/types/args";

const props = defineProps<{
  modelValue: unknown;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  change: [value: string];
}>();

const normalized = computed(() => ensureTimeString(props.modelValue));
const hours = ref(0);
const minutes = ref(0);
const seconds = ref(0);

watch(
  normalized,
  (val) => {
    const parts = val.split(":").map((n) => Number.parseInt(n, 10) || 0);
    hours.value = Math.min(23, Math.max(0, parts[0] ?? 0));
    minutes.value = Math.min(59, Math.max(0, parts[1] ?? 0));
    seconds.value = Math.min(59, Math.max(0, parts[2] ?? 0));
  },
  { immediate: true }
);

function commit(): void {
  const h = Math.min(23, Math.max(0, Math.trunc(hours.value || 0)));
  const m = Math.min(59, Math.max(0, Math.trunc(minutes.value || 0)));
  const s = Math.min(59, Math.max(0, Math.trunc(seconds.value || 0)));
  hours.value = h;
  minutes.value = m;
  seconds.value = s;
  emit("change", `${pad2(h)}:${pad2(m)}:${pad2(s)}`);
}
</script>

<template>
  <div class="time-box" :aria-label="ariaLabel">
    <input
      v-model.number="hours"
      class="time-num tabular-nums"
      type="number"
      min="0"
      max="23"
      aria-label="Hours"
      @change="commit"
    />
    <span class="time-sep">:</span>
    <input
      v-model.number="minutes"
      class="time-num tabular-nums"
      type="number"
      min="0"
      max="59"
      aria-label="Minutes"
      @change="commit"
    />
    <span class="time-sep">:</span>
    <input
      v-model.number="seconds"
      class="time-num tabular-nums"
      type="number"
      min="0"
      max="59"
      aria-label="Seconds"
      @change="commit"
    />
  </div>
</template>

<style scoped>
.time-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  width: 100%;
  min-height: 46px;
  padding: 6px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--text);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.time-box:hover {
  border-color: var(--border-hover);
}

.time-box:focus-within {
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}

.time-num {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  text-align: center;
  font-size: 14.5px;
}

.time-num:focus-visible {
  box-shadow: none;
}

.time-sep {
  color: var(--text-tertiary);
  font-weight: 600;
}
</style>
