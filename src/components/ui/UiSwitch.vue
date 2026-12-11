<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: boolean;
    disabled?: boolean;
    onLabel?: string;
    offLabel?: string;
    ariaLabel?: string;
  }>(),
  {
    disabled: false,
    onLabel: "ON",
    offLabel: "OFF",
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();
</script>

<template>
  <button
    class="ui-switch-btn"
    :class="{ 'ui-switch-btn--on': modelValue }"
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="ariaLabel"
    :disabled="disabled"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="ui-switch-track" aria-hidden="true">
      <span class="ui-switch-thumb" />
    </span>
    <span class="ui-switch-state">{{ modelValue ? onLabel : offLabel }}</span>
  </button>
</template>

<style scoped>
.ui-switch-btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 6px 12px 6px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-btn);
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    border-color var(--transition-fast),
    background var(--transition-fast),
    color var(--transition-fast);
}

.ui-switch-btn:hover:not(:disabled) {
  border-color: var(--border-hover);
}

.ui-switch-btn--on {
  border-color: rgb(62 126 106 / 40%);
  background: var(--accent-soft);
  color: var(--accent);
}

.ui-switch-track {
  position: relative;
  display: inline-block;
  width: 38px;
  height: 22px;
  border-radius: var(--radius-pill);
  background: var(--border-strong);
  transition: background var(--transition-fast);
}

.ui-switch-btn--on .ui-switch-track {
  background: var(--accent);
}

.ui-switch-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--surface);
  box-shadow: 0 1px 2px rgb(16 24 40 / 18%);
  transition: transform var(--transition-fast);
}

.ui-switch-btn--on .ui-switch-thumb {
  transform: translateX(16px);
}

.ui-switch-state {
  font-size: 13px;
  font-weight: 600;
  min-width: 28px;
  text-align: left;
}

.ui-switch-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
