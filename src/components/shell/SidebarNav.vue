<script setup lang="ts">
import { ref, watch } from "vue";
import {
  ChevronDown,
  Home,
  RefreshCw,
  Wrench,
  Activity,
  FolderCog,
  SlidersHorizontal,
  Server,
  Settings,
} from "lucide-vue-next";

export interface NavGroupItem {
  key: string;
  label: string;
  children: Array<{ key: string; label: string }>;
}

const props = defineProps<{
  brandTitle?: string;
  brandCaption?: string;
  groups: NavGroupItem[];
  activeKey: string;
  serverLabel: string;
  settingsLabel: string;
  activeFooter?: "server" | "settings" | null;
}>();

const emit = defineEmits<{
  select: [key: string];
  openServer: [];
  openSettings: [];
}>();

const collapsed = ref<Record<string, boolean>>({});

watch(
  () => props.activeKey,
  (key) => {
    for (const group of props.groups) {
      if (group.children.some((c) => c.key === key)) {
        collapsed.value[group.key] = false;
      }
    }
  },
  { immediate: true }
);

function toggleGroup(group: NavGroupItem): void {
  if (group.children.length === 0) {
    emit("select", group.key);
    return;
  }
  collapsed.value[group.key] = !collapsed.value[group.key];
}

function resolveGroupIcon(key: string) {
  switch (key) {
    case "Home":
      return Home;
    case "Updater":
      return RefreshCw;
    case "Tool":
      return Wrench;
    case "Overview":
      return Activity;
    default:
      return FolderCog;
  }
}
</script>

<template>
  <div class="sidebar-inner">
    <div class="ui-brand">
      <div class="ui-brand__mark" aria-hidden="true">O</div>
      <div class="ui-brand__copy">
        <p class="ui-brand__name">{{ brandTitle || "OASX" }}</p>
        <p class="ui-brand__caption">{{ brandCaption || "OAS Desktop Workbench" }}</p>
      </div>
    </div>

    <nav class="ui-nav" aria-label="Workspace navigation">
      <div v-for="group in groups" :key="group.key" class="ui-nav__group">
        <button
          class="ui-nav__item"
          :class="{
            'ui-nav__item--active':
              group.children.length === 0 && activeKey === group.key,
          }"
          type="button"
          :title="group.label"
          :aria-expanded="
            group.children.length > 0 ? !collapsed[group.key] : undefined
          "
          @click="toggleGroup(group)"
        >
          <component
            :is="resolveGroupIcon(group.key)"
            class="ui-nav__icon"
            :size="20"
            :stroke-width="1.8"
            aria-hidden="true"
          />
          <span class="ui-nav__text">{{ group.label }}</span>
          <ChevronDown
            v-if="group.children.length > 0"
            class="ui-nav__chevron"
            :class="{ 'ui-nav__chevron--collapsed': collapsed[group.key] }"
            :size="16"
            :stroke-width="1.8"
            aria-hidden="true"
          />
        </button>

        <div
          v-if="group.children.length > 0 && !collapsed[group.key]"
          class="ui-nav__sub"
        >
          <button
            v-for="child in group.children"
            :key="child.key"
            class="ui-nav__item ui-nav__item--sub"
            :class="{ 'ui-nav__item--active': activeKey === child.key }"
            type="button"
            :title="child.label"
            @click="emit('select', child.key)"
          >
            <SlidersHorizontal
              class="ui-nav__icon"
              :size="17"
              :stroke-width="1.8"
              aria-hidden="true"
            />
            <span class="ui-nav__text">{{ child.label }}</span>
          </button>
        </div>
      </div>
    </nav>

    <div class="ui-rail__footer">
      <button
        class="ui-rail__action"
        :class="{ 'ui-rail__action--active': activeFooter === 'server' }"
        type="button"
        :title="serverLabel"
        :aria-label="serverLabel"
        @click="emit('openServer')"
      >
        <Server :size="17" :stroke-width="1.8" aria-hidden="true" />
        <span class="ui-rail__action-text">{{ serverLabel }}</span>
      </button>
      <button
        class="ui-rail__action"
        :class="{ 'ui-rail__action--active': activeFooter === 'settings' }"
        type="button"
        :title="settingsLabel"
        :aria-label="settingsLabel"
        @click="emit('openSettings')"
      >
        <Settings :size="17" :stroke-width="1.8" aria-hidden="true" />
        <span class="ui-rail__action-text">{{ settingsLabel }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.sidebar-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.ui-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 8px 20px;
}

.ui-brand__mark {
  display: none;
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: var(--radius-control);
  background: var(--info-soft);
  color: var(--info);
  font-size: 19px;
  font-weight: 750;
}

.ui-brand__copy {
  min-width: 0;
}

.ui-brand__name,
.ui-brand__caption {
  margin: 0;
}

.ui-brand__name {
  font-size: 24px;
  font-weight: 750;
  line-height: 1.2;
  color: var(--text);
}

.ui-brand__caption {
  margin-top: 3px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.35;
}

.ui-nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 2px;
}

.ui-nav__group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ui-nav__group + .ui-nav__group {
  margin-top: 4px;
}

.ui-nav__item {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  gap: 11px;
  padding: 8px 11px;
  border: 0;
  border-radius: var(--radius-btn);
  color: var(--text);
  background: transparent;
  font-size: 15px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast);
}

.ui-nav__item:hover {
  background: var(--rail-hover);
}

.ui-nav__item--active {
  background: var(--surface-active);
  font-weight: 600;
}

.ui-nav__icon {
  flex: 0 0 auto;
  color: var(--text-secondary);
}

.ui-nav__item--active .ui-nav__icon {
  color: var(--info);
}

.ui-nav__text {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ui-nav__chevron {
  margin-left: auto;
  flex: 0 0 auto;
  color: var(--text-secondary);
  transition: transform var(--transition-fast);
}

.ui-nav__chevron--collapsed {
  transform: rotate(-90deg);
}

.ui-nav__sub {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-left: 19px;
  padding-left: 11px;
  border-left: 1px solid var(--rail-sub-line);
}

.ui-nav__item--sub {
  min-height: 40px;
  padding-block: 6px;
  color: var(--text-secondary);
  font-size: 14px;
}

.ui-nav__item--sub.ui-nav__item--active {
  color: var(--text);
}

.ui-rail__footer {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--rail-divider);
}

.ui-rail__action {
  display: inline-flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  color: var(--text);
  background: var(--surface);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}

.ui-rail__action:hover {
  background: var(--surface-soft);
  border-color: var(--border-hover);
}

.ui-rail__action--active {
  border-color: var(--info);
  background: var(--info-soft);
  color: var(--info);
}

@media (max-width: 920px) and (min-width: 681px) {
  .ui-brand {
    justify-content: center;
    padding: 4px 0 18px;
  }

  .ui-brand__mark {
    display: grid;
  }

  .ui-brand__copy,
  .ui-nav__text,
  .ui-nav__chevron,
  .ui-rail__action-text {
    display: none;
  }

  .ui-nav__item {
    justify-content: center;
    padding-inline: 8px;
  }

  .ui-nav__sub {
    margin-left: 0;
    padding-left: 0;
    border-left: 0;
  }

  .ui-rail__footer {
    grid-template-columns: 1fr;
  }
}
</style>
