<script setup lang="ts">
defineProps<{
  title: string;
  tag?: string;
  description?: string;
}>();
</script>

<template>
  <header class="ui-page-head">
    <div class="ui-page-head__main">
      <div class="ui-title-row">
        <h1 class="ui-title">{{ title }}</h1>
        <span v-if="tag" class="ui-tag">{{ tag }}</span>
      </div>
      <p v-if="description" class="ui-lede">{{ description }}</p>
    </div>

    <div v-if="$slots.context" class="ui-context">
      <slot name="context" />
    </div>
  </header>
</template>

<style scoped>
.ui-page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 24px;
}

.ui-page-head__main {
  min-width: 0;
  flex: 1 1 260px;
}

.ui-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.ui-title {
  margin: 0;
  color: var(--text);
  font-size: clamp(24px, 2.2vw, 30px);
  font-weight: 750;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.ui-tag {
  display: inline-flex;
  min-height: 26px;
  align-items: center;
  padding: 2px 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-btn);
  color: var(--text-secondary);
  background: var(--surface);
  font-size: 12.5px;
  font-weight: 500;
}

.ui-lede {
  max-width: 64ch;
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 13.5px;
  line-height: 1.5;
}

.ui-context {
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 0 0 auto;
}

@media (max-width: 960px) {
  .ui-page-head {
    align-items: flex-start;
  }

  .ui-context {
    width: 100%;
  }
}
</style>
