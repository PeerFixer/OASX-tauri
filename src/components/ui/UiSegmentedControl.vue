<script setup lang="ts">
import { ref } from "vue";

export interface UiSegmentItem {
  value: string;
  label: string;
  disabled?: boolean;
}

const props = defineProps<{
  modelValue: string;
  options: UiSegmentItem[];
  ariaLabel: string;
  fullWidth?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const buttonRefs = ref<HTMLButtonElement[]>([]);

function selectValue(value: string, disabled?: boolean): void {
  if (disabled) return;
  emit("update:modelValue", value);
}

function handleKeydown(event: KeyboardEvent, currentIndex: number): void {
  const len = props.options.length;
  if (len === 0) return;

  let nextIndex = currentIndex;
  if (event.key === "ArrowRight") {
    nextIndex = (currentIndex + 1) % len;
  } else if (event.key === "ArrowLeft") {
    nextIndex = (currentIndex - 1 + len) % len;
  } else if (event.key === "Home") {
    nextIndex = 0;
  } else if (event.key === "End") {
    nextIndex = len - 1;
  } else {
    return;
  }

  event.preventDefault();
  const nextOption = props.options[nextIndex];
  if (nextOption && !nextOption.disabled) {
    emit("update:modelValue", nextOption.value);
    buttonRefs.value[nextIndex]?.focus();
  }
}
</script>

<template>
  <div
    class="ui-segmented"
    :class="{ 'ui-segmented--full': fullWidth }"
    role="tablist"
    :aria-label="ariaLabel"
  >
    <button
      v-for="(item, idx) in options"
      :key="item.value"
      ref="buttonRefs"
      class="ui-segment"
      :class="{ 'ui-segment--active': item.value === modelValue }"
      type="button"
      role="tab"
      :aria-selected="item.value === modelValue"
      :tabindex="item.value === modelValue ? 0 : -1"
      :disabled="item.disabled"
      @click="selectValue(item.value, item.disabled)"
      @keydown="handleKeydown($event, idx)"
    >
      {{ item.label }}
    </button>
  </div>
</template>

<style scoped>
.ui-segmented {
  display: inline-flex;
  max-width: 100%;
  overflow-x: auto;
  gap: 2px;
  padding: 5px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
}

.ui-segmented--full {
  display: flex;
  width: 100%;
}

.ui-segment {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 22px;
  border: 0;
  border-radius: var(--radius-pill);
  color: var(--text);
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast);
}

.ui-segmented--full .ui-segment {
  flex: 1;
}

.ui-segment:hover:not(.ui-segment--active):not(:disabled) {
  background: rgb(232 236 244 / 70%);
}

.ui-segment--active {
  color: var(--text-inverse);
  background: var(--accent);
}

.ui-segment:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
