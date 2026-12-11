<script setup lang="ts">
import { ref } from "vue";
import { Menu, X } from "lucide-vue-next";
import WindowTitlebar from "./WindowTitlebar.vue";

defineProps<{
  brandTitle?: string;
  breadcrumb?: string;
}>();

const mobileDrawerOpen = ref(false);

function closeDrawer(): void {
  mobileDrawerOpen.value = false;
}
</script>

<template>
  <div class="workbench-root">
    <WindowTitlebar :with-rail="true" :breadcrumb="breadcrumb" />
    <div class="ui-shell">
      <aside class="ui-rail" aria-label="Primary navigation">
        <slot name="rail" :close-drawer="closeDrawer" />
      </aside>

      <div class="ui-mobile-bar">
        <span class="ui-mobile-bar__brand">{{ brandTitle || "OASX" }}</span>
        <button
          class="ui-mobile-bar__toggle"
          type="button"
          :aria-expanded="mobileDrawerOpen"
          aria-label="Toggle navigation menu"
          @click="mobileDrawerOpen = !mobileDrawerOpen"
        >
          <X v-if="mobileDrawerOpen" :size="20" :stroke-width="1.8" />
          <Menu v-else :size="20" :stroke-width="1.8" />
        </button>
      </div>

      <div
        v-if="mobileDrawerOpen"
        class="ui-drawer-backdrop"
        @mousedown.self="closeDrawer"
      >
        <aside class="ui-drawer" aria-label="Navigation drawer">
          <slot name="rail" :close-drawer="closeDrawer" />
        </aside>
      </div>

      <main class="ui-workspace">
        <div class="ui-content">
          <div v-if="$slots.notice" class="ui-workspace__notice">
            <slot name="notice" />
          </div>
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.ui-shell {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: var(--rail-width) minmax(0, 1fr);
}

.ui-rail {
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 10px 14px 16px;
  border-right: 1px solid var(--rail-border);
  background: var(--rail);
  overflow: hidden;
}

.ui-mobile-bar {
  display: none;
}

.ui-drawer-backdrop {
  display: none;
}

.ui-workspace {
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px 34px 40px;
  background: var(--canvas);
}

.ui-content {
  width: min(100%, var(--content-max));
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ui-workspace__notice {
  margin-bottom: -4px;
}

@media (max-width: 1040px) {
  .ui-workspace {
    padding-inline: 22px;
  }
}

/* Keep full titled sidebar down to 760px; below 760px switch to full-text slide-out drawer */
@media (max-width: 759px) {
  .ui-shell {
    display: flex;
    flex-direction: column;
  }

  .ui-rail {
    display: none;
  }

  .ui-mobile-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px;
    border-bottom: 1px solid var(--rail-border);
    background: var(--rail);
  }

  .ui-mobile-bar__brand {
    font-size: 20px;
    font-weight: 750;
    color: var(--text);
  }

  .ui-mobile-bar__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border: 1px solid var(--border);
    border-radius: var(--radius-btn);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
  }

  .ui-drawer-backdrop {
    position: fixed;
    inset: 0;
    z-index: 80;
    display: flex;
    background: rgb(23 26 39 / 36%);
  }

  .ui-drawer {
    width: min(280px, 84vw);
    height: 100%;
    padding: 16px 14px;
    background: var(--rail);
    border-right: 1px solid var(--rail-border);
    box-shadow: var(--shadow-popover);
  }

  .ui-workspace {
    flex: 1;
    padding: 16px 16px 32px;
  }
}
</style>
