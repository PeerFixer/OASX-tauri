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
const timeValue = ref("00:00:00");

watch(
  normalized,
  (val) => {
    timeValue.value = val;
  },
  { immediate: true }
);

function commit(): void {
  const parts = (timeValue.value || "00:00:00").split(":");
  const hh = pad2(Number(parts[0] ?? 0));
  const mm = pad2(Number(parts[1] ?? 0));
  const ss = pad2(Number(parts[2] ?? 0));
  emit("change", `${hh}:${mm}:${ss}`);
}
</script>

<template>
  <input
    v-model="timeValue"
    class="time-input tabular-nums"
    type="time"
    step="1"
    :aria-label="ariaLabel"
    @change="commit"
  />
</template>

<style scoped>
.time-input {
  width: 100%;
  min-height: 46px;
  padding: 6px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--text);
  font-size: 14.5px;
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.time-input:hover {
  border-color: var(--border-hover);
}

.time-input:focus {
  outline: none;
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}
</style>
