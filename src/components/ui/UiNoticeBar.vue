<script setup lang="ts">
import { Info, AlertTriangle, CheckCircle2, X } from "lucide-vue-next";
import UiButton from "./UiButton.vue";

withDefaults(
  defineProps<{
    message: string;
    tone?: "info" | "warning" | "accent";
    actionLabel?: string;
    dismissible?: boolean;
  }>(),
  {
    tone: "info",
    dismissible: true,
  }
);

const emit = defineEmits<{
  action: [];
  dismiss: [];
}>();
</script>

<template>
  <section
    class="ui-notice"
    :class="`ui-notice--${tone}`"
    role="status"
    aria-live="polite"
  >
    <div class="ui-notice__left">
      <span class="ui-notice__icon" aria-hidden="true">
        <CheckCircle2 v-if="tone === 'accent'" :size="18" :stroke-width="1.8" />
        <AlertTriangle
          v-else-if="tone === 'warning'"
          :size="18"
          :stroke-width="1.8"
        />
        <Info v-else :size="18" :stroke-width="1.8" />
      </span>
      <span class="ui-notice__copy">{{ message }}</span>
    </div>
    <div class="ui-notice__actions">
      <UiButton
        v-if="actionLabel"
        variant="secondary"
        size="sm"
        @click="emit('action')"
      >
        {{ actionLabel }}
      </UiButton>
      <UiButton
        v-if="dismissible"
        variant="secondary"
        size="icon"
        aria-label="Close notice"
        title="Close"
        @click="emit('dismiss')"
      >
        <X :size="16" :stroke-width="1.8" />
      </UiButton>
    </div>
  </section>
</template>

<style scoped>
.ui-notice {
  display: flex;
  min-height: 58px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 12px 10px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius-notice);
  background: var(--surface);
  box-shadow: 0 1px 2px rgb(16 24 40 / 3%);
}

.ui-notice--warning {
  border-color: rgb(154 103 0 / 28%);
}

.ui-notice--accent {
  border-color: rgb(62 126 106 / 28%);
}

.ui-notice__left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.ui-notice__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  border-radius: var(--radius-sm);
  background: var(--info-soft);
  color: var(--info);
}

.ui-notice--warning .ui-notice__icon {
  background: var(--warning-soft);
  color: var(--warning);
}

.ui-notice--accent .ui-notice__icon {
  background: var(--accent-soft);
  color: var(--accent);
}

.ui-notice__copy {
  color: var(--text);
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.ui-notice__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
}

@media (max-width: 680px) {
  .ui-notice {
    flex-wrap: wrap;
    padding: 12px 14px;
  }
}
</style>
