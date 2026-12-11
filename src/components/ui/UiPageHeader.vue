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
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  align-items: start;
  gap: 32px;
}

.ui-page-head__main {
  min-width: 0;
}

.ui-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
}

.ui-title {
  margin: 0;
  color: var(--text);
  font-size: var(--text-title);
  font-weight: 750;
  line-height: 1.18;
  overflow-wrap: anywhere;
}

.ui-tag {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  padding: 5px 13px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-btn);
  color: var(--text-secondary);
  background: transparent;
  font-size: 14px;
  font-weight: 500;
}

.ui-lede {
  max-width: 64ch;
  margin: 14px 0 0;
  color: var(--text-secondary);
  font-size: 15.5px;
  line-height: 1.72;
}

.ui-context {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

@media (max-width: 1180px) {
  .ui-page-head {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .ui-context {
    width: min(100%, 560px);
  }
}

@media (max-width: 680px) {
  .ui-title {
    font-size: 34px;
  }

  .ui-lede {
    margin-top: 10px;
    font-size: 14.5px;
  }

  .ui-context {
    width: 100%;
  }
}
</style>
