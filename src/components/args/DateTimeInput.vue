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
const datePart = ref("");
const timePart = ref("");

function syncParts(full: string): void {
  const [d, tStr] = full.split(" ");
  datePart.value = d || "2026-01-01";
  timePart.value = tStr || "00:00:00";
}

watch(normalized, syncParts, { immediate: true });

function commit(): void {
  const d = datePart.value || "2026-01-01";
  const parts = (timePart.value || "00:00:00").split(":");
  const hh = pad2(Number(parts[0] ?? 0));
  const mm = pad2(Number(parts[1] ?? 0));
  const ss = pad2(Number(parts[2] ?? 0));
  emit("change", `${d} ${hh}:${mm}:${ss}`);
}
</script>

<template>
  <div class="temporal-group" :aria-label="ariaLabel">
    <input
      v-model="datePart"
      class="temporal-input tabular-nums"
      type="date"
      :aria-label="`${ariaLabel || 'DateTime'} date`"
      @change="commit"
    />
    <input
      v-model="timePart"
      class="temporal-input tabular-nums"
      type="time"
      step="1"
      :aria-label="`${ariaLabel || 'DateTime'} time`"
      @change="commit"
    />
  </div>
</template>

<style scoped>
.temporal-group {
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  gap: 8px;
}

.temporal-input {
  width: 100%;
  min-width: 0;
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

.temporal-input:hover {
  border-color: var(--border-hover);
}

.temporal-input:focus {
  outline: none;
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}
</style>
