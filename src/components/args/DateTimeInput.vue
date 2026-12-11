<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ensureDateTimeString, pad2 } from "@/types/args";

const props = defineProps<{
  modelValue: unknown;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  change: [value: string];
}>();

const normalized = computed(() => ensureDateTimeString(props.modelValue));
const datePart = ref("2026-01-01");
const hours = ref(0);
const minutes = ref(0);
const seconds = ref(0);

watch(
  normalized,
  (full) => {
    const [d, tStr] = full.split(" ");
    datePart.value = d || "2026-01-01";
    const parts = (tStr || "00:00:00").split(":").map((n) => Number.parseInt(n, 10) || 0);
    hours.value = Math.min(23, Math.max(0, parts[0] ?? 0));
    minutes.value = Math.min(59, Math.max(0, parts[1] ?? 0));
    seconds.value = Math.min(59, Math.max(0, parts[2] ?? 0));
  },
  { immediate: true }
);

function commit(): void {
  const d = datePart.value || "2026-01-01";
  const h = Math.min(23, Math.max(0, Math.trunc(hours.value || 0)));
  const m = Math.min(59, Math.max(0, Math.trunc(minutes.value || 0)));
  const s = Math.min(59, Math.max(0, Math.trunc(seconds.value || 0)));
  hours.value = h;
  minutes.value = m;
  seconds.value = s;
  emit("change", `${d} ${pad2(h)}:${pad2(m)}:${pad2(s)}`);
}
</script>

<template>
  <div class="dt-group" :aria-label="ariaLabel">
    <input
      v-model="datePart"
      class="dt-date tabular-nums"
      type="date"
      :aria-label="`${ariaLabel || 'DateTime'} date`"
      @change="commit"
    />
    <div class="dt-time-box">
      <input
        v-model.number="hours"
        class="dt-num tabular-nums"
        type="number"
        min="0"
        max="23"
        aria-label="Hours"
        @change="commit"
      />
      <span class="dt-sep">:</span>
      <input
        v-model.number="minutes"
        class="dt-num tabular-nums"
        type="number"
        min="0"
        max="59"
        aria-label="Minutes"
        @change="commit"
      />
      <span class="dt-sep">:</span>
      <input
        v-model.number="seconds"
        class="dt-num tabular-nums"
        type="number"
        min="0"
        max="59"
        aria-label="Seconds"
        @change="commit"
      />
    </div>
  </div>
</template>

<style scoped>
.dt-group {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 8px;
}

.dt-date,
.dt-time-box {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  padding: 6px 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.dt-time-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
}

.dt-date:hover,
.dt-time-box:hover {
  border-color: var(--border-hover);
}

.dt-date:focus,
.dt-time-box:focus-within {
  outline: none;
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}

.dt-num {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  text-align: center;
  font-size: 14px;
}

.dt-num:focus-visible {
  box-shadow: none;
}

.dt-sep {
  color: var(--text-tertiary);
  font-weight: 600;
}
</style>
