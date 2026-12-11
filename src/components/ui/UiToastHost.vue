<script setup lang="ts">
import { CheckCircle2, AlertCircle, Info, X } from "lucide-vue-next";

export interface ToastItem {
  id: number;
  title: string;
  message?: string;
  tone: "info" | "success" | "error";
}

defineProps<{
  items: ToastItem[];
}>();

const emit = defineEmits<{
  dismiss: [id: number];
}>();
</script>

<template>
  <Teleport to="body">
    <div class="ui-toast-host" aria-live="polite" aria-atomic="false">
      <div
        v-for="item in items"
        :key="item.id"
        class="ui-toast"
        :class="`ui-toast--${item.tone}`"
        role="status"
      >
        <span class="ui-toast__icon" aria-hidden="true">
          <CheckCircle2
            v-if="item.tone === 'success'"
            :size="18"
            :stroke-width="1.8"
          />
          <AlertCircle
            v-else-if="item.tone === 'error'"
            :size="18"
            :stroke-width="1.8"
          />
          <Info v-else :size="18" :stroke-width="1.8" />
        </span>
        <div class="ui-toast__copy">
          <strong class="ui-toast__title">{{ item.title }}</strong>
          <p v-if="item.message" class="ui-toast__message">
            {{ item.message }}
          </p>
        </div>
        <button
          class="ui-toast__close"
          type="button"
          aria-label="Dismiss"
          @click="emit('dismiss', item.id)"
        >
          <X :size="15" :stroke-width="1.8" />
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ui-toast-host {
  position: fixed;
  top: 48px;
  right: 20px;
  z-index: 120;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(360px, calc(100vw - 32px));
  pointer-events: none;
}

.ui-toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-left-width: 3px;
  border-radius: var(--radius-control);
  background: var(--surface);
  box-shadow: var(--shadow-popover);
}

.ui-toast--info {
  border-left-color: var(--info);
}

.ui-toast--success {
  border-left-color: var(--accent);
}

.ui-toast--error {
  border-left-color: var(--danger);
}

.ui-toast__icon {
  margin-top: 2px;
  flex: 0 0 auto;
  color: var(--info);
}

.ui-toast--success .ui-toast__icon {
  color: var(--accent);
}

.ui-toast--error .ui-toast__icon {
  color: var(--danger);
}

.ui-toast__copy {
  min-width: 0;
  flex: 1;
}

.ui-toast__title {
  display: block;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
}

.ui-toast__message {
  margin: 2px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.ui-toast__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  flex: 0 0 auto;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}

.ui-toast__close:hover {
  background: var(--surface-control);
  color: var(--text);
}
</style>
