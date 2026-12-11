<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: "neutral" | "accent" | "info" | "warning" | "danger";
    dot?: boolean;
  }>(),
  {
    tone: "neutral",
    dot: true,
  }
);
</script>

<template>
  <span class="ui-badge" :class="`ui-badge--${tone}`">
    <span v-if="dot" class="ui-badge__dot" aria-hidden="true" />
    <slot />
  </span>
</template>

<style scoped>
.ui-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 28px;
  padding: 3px 11px;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}

.ui-badge__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.ui-badge--neutral {
  background: var(--surface-control);
  color: var(--text-secondary);
}

.ui-badge--accent {
  background: var(--accent-soft);
  color: var(--accent);
}

.ui-badge--info {
  background: var(--info-soft);
  color: var(--info);
}

.ui-badge--warning {
  background: var(--warning-soft);
  color: var(--warning);
}

.ui-badge--danger {
  background: var(--danger-soft);
  color: var(--danger);
}
</style>
