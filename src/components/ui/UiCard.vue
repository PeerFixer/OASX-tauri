<script setup lang="ts">
defineProps<{
  step?: string;
  title?: string;
  hint?: string;
  compact?: boolean;
}>();
</script>

<template>
  <section class="ui-card" :class="{ 'ui-card--compact': compact }">
    <header
      v-if="step || title || hint || $slots['head-extra']"
      class="ui-card__head"
    >
      <div class="ui-card__titles">
        <p v-if="step" class="ui-step">{{ step }}</p>
        <h2 v-if="title" class="ui-card__title">{{ title }}</h2>
      </div>
      <div v-if="hint || $slots['head-extra']" class="ui-card__head-right">
        <slot name="head-extra">
          <p v-if="hint" class="ui-card__hint">{{ hint }}</p>
        </slot>
      </div>
    </header>
    <div class="ui-card__body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.ui-card {
  min-width: 0;
  padding: 24px 28px 26px;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  background: var(--surface);
  box-shadow: var(--shadow-card);
}

.ui-card--compact {
  padding: 20px 22px 22px;
}

.ui-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px 20px;
  margin-bottom: 20px;
}

.ui-card__titles {
  flex: 1 1 180px;
  min-width: 0;
}

.ui-step {
  margin: 0 0 4px;
  color: var(--info);
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
}

.ui-card__title {
  margin: 0;
  color: var(--text);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.ui-card__head-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ui-card__hint {
  max-width: 240px;
  margin: 0;
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.55;
  text-align: right;
}

.ui-card__body {
  min-width: 0;
}

@media (max-width: 680px) {
  .ui-card {
    padding: 20px 18px 22px;
  }

  .ui-card__head {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .ui-card__title {
    font-size: 21px;
  }

  .ui-card__hint {
    max-width: none;
    text-align: left;
  }
}
</style>
