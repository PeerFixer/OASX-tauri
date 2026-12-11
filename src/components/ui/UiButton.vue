<script setup lang="ts">
import { Loader2 } from "lucide-vue-next";

withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "quiet" | "danger" | "danger-solid";
    size?: "md" | "sm" | "icon";
    type?: "button" | "submit" | "reset";
    disabled?: boolean;
    loading?: boolean;
    title?: string;
    ariaLabel?: string;
  }>(),
  {
    variant: "secondary",
    size: "md",
    type: "button",
    disabled: false,
    loading: false,
  }
);
</script>

<template>
  <button
    class="ui-button"
    :class="[
      `ui-button--${variant}`,
      `ui-button--${size}`,
      { 'ui-button--loading': loading },
    ]"
    :type="type"
    :disabled="disabled || loading"
    :title="title"
    :aria-label="ariaLabel"
    :aria-busy="loading || undefined"
  >
    <Loader2
      v-if="loading"
      class="ui-button__spinner"
      :size="16"
      :stroke-width="1.8"
      aria-hidden="true"
    />
    <slot />
  </button>
</template>

<style scoped>
.ui-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 8px 16px;
  border: 1px solid transparent;
  border-radius: var(--radius-btn);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast),
    opacity var(--transition-fast);
}

.ui-button--sm {
  min-height: 36px;
  padding: 6px 12px;
  font-size: 13px;
}

.ui-button--icon {
  width: 42px;
  min-width: 42px;
  height: 42px;
  min-height: 42px;
  padding: 0;
}

.ui-button--primary {
  color: var(--text-inverse);
  background: var(--accent);
}

.ui-button--primary:hover:not(:disabled) {
  background: var(--accent-hover);
}

.ui-button--secondary {
  border-color: var(--border-strong);
  color: var(--text);
  background: var(--surface);
}

.ui-button--secondary:hover:not(:disabled) {
  background: var(--surface-soft);
  border-color: var(--border-hover);
}

.ui-button--quiet {
  border-color: var(--border);
  color: var(--text-secondary);
  background: transparent;
}

.ui-button--quiet:hover:not(:disabled) {
  background: var(--surface-soft);
  color: var(--text);
  border-color: var(--border-strong);
}

.ui-button--danger {
  border-color: rgb(196 91 85 / 38%);
  color: var(--danger);
  background: var(--surface);
}

.ui-button--danger:hover:not(:disabled) {
  background: var(--danger-soft);
  border-color: var(--danger);
}

.ui-button--danger-solid {
  color: var(--text-inverse);
  background: var(--danger);
}

.ui-button--danger-solid:hover:not(:disabled) {
  background: var(--danger-hover);
}

.ui-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ui-button__spinner {
  animation: ui-spin 900ms linear infinite;
}

@keyframes ui-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
