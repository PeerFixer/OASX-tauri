<script setup lang="ts">
defineProps<{
  label: string;
  value?: string | number;
  subtitle?: string;
  mono?: boolean;
}>();
</script>

<template>
  <div class="ui-data-row">
    <div class="ui-data-row__left">
      <dt class="ui-data-row__label">{{ label }}</dt>
      <p v-if="subtitle" class="ui-data-row__sub tabular-nums">
        {{ subtitle }}
      </p>
    </div>
    <dd class="ui-data-row__right" :class="{ 'ui-data-row__mono': mono }">
      <slot>
        <span class="tabular-nums">{{ value ?? "—" }}</span>
      </slot>
    </dd>
  </div>
</template>

<style scoped>
.ui-data-row {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-block: 8px;
  border-bottom: 1px solid var(--border-subtle);
}

.ui-data-row:last-child {
  border-bottom: 0;
}

.ui-data-row__left {
  min-width: 0;
  flex: 1;
}

.ui-data-row__label {
  margin: 0;
  color: var(--text);
  font-size: 15px;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.ui-data-row__sub {
  margin: 2px 0 0;
  color: var(--text-secondary);
  font-size: var(--text-xs);
}

.ui-data-row__right {
  margin: 0;
  flex: 0 0 auto;
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}

.ui-data-row__mono {
  font-family: var(--font-mono);
  font-size: 13.5px;
}
</style>
