<script setup lang="ts">
import { AlertCircle, Inbox, Loader2 } from "lucide-vue-next";

withDefaults(
  defineProps<{
    mode?: "empty" | "error" | "loading";
    title: string;
    description?: string;
  }>(),
  {
    mode: "empty",
  }
);
</script>

<template>
  <div
    class="ui-state"
    :class="`ui-state--${mode}`"
    :role="mode === 'error' ? 'alert' : 'status'"
  >
    <div class="ui-state__icon" aria-hidden="true">
      <Loader2
        v-if="mode === 'loading'"
        class="ui-state__spin"
        :size="22"
        :stroke-width="1.8"
      />
      <AlertCircle v-else-if="mode === 'error'" :size="22" :stroke-width="1.8" />
      <Inbox v-else :size="22" :stroke-width="1.8" />
    </div>
    <p class="ui-state__title">{{ title }}</p>
    <p v-if="description" class="ui-state__desc">{{ description }}</p>
    <div v-if="$slots.actions" class="ui-state__actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.ui-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-height: 160px;
  padding: 28px 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.ui-state--error {
  border-color: rgb(196 91 85 / 38%);
  background: var(--danger-soft);
}

.ui-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-control);
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--info);
  margin-bottom: 12px;
}

.ui-state--error .ui-state__icon {
  color: var(--danger);
  border-color: rgb(196 91 85 / 30%);
}

.ui-state__spin {
  animation: ui-state-spin 900ms linear infinite;
}

@keyframes ui-state-spin {
  to {
    transform: rotate(360deg);
  }
}

.ui-state__title {
  margin: 0;
  color: var(--text);
  font-size: 16px;
  font-weight: 600;
}

.ui-state__desc {
  margin: 6px 0 0;
  max-width: 48ch;
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.6;
}

.ui-state__actions {
  margin-top: 16px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: center;
}
</style>
