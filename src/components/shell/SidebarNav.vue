<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  ChevronDown,
  Home,
  RefreshCw,
  Wrench,
  Activity,
  Terminal,
  Flame,
  CalendarCheck,
  Swords,
  Users,
  Trophy,
  Sparkles,
  FolderCog,
  Server,
  Settings,
  Plus,
  Pencil,
  Trash2,
  Download,
  Search,
  X,
} from "lucide-vue-next";

export interface NavGroupItem {
  key: string;
  label: string;
  children: Array<{ key: string; label: string }>;
}

export interface SidebarInstanceItem {
  name: string;
  label: string;
  isHome?: boolean;
  state?: "inactive" | "running" | "warning" | "updating";
}

const props = defineProps<{
  brandTitle?: string;
  brandCaption?: string;
  instances?: SidebarInstanceItem[];
  activeInstance?: string;
  instancesHeading?: string;
  menuHeading?: string;
  addInstanceLabel?: string;
  renameLabel?: string;
  exportLabel?: string;
  deleteLabel?: string;
  searchInstancesPlaceholder?: string;
  filterLabels?: { all: string; running: string; stopped: string; abnormal: string };
  groups: NavGroupItem[];
  activeKey: string;
  serverLabel: string;
  settingsLabel: string;
  activeFooter?: "server" | "settings" | null;
}>();

const emit = defineEmits<{
  select: [key: string];
  selectInstance: [name: string];
  addInstance: [];
  renameInstance: [name: string];
  exportInstance: [name: string];
  deleteInstance: [name: string];
  openServer: [];
  openSettings: [];
}>();

// Instance search & state filter
const instanceQuery = ref("");
const instanceFilter = ref<"all" | "running" | "stopped" | "abnormal">("all");

const scriptInstanceCount = computed(
  () => (props.instances ?? []).filter((i) => !i.isHome).length
);

const filteredInstances = computed(() => {
  const list = props.instances ?? [];
  const q = instanceQuery.value.trim().toLowerCase();
  const filter = instanceFilter.value;
  return list.filter((inst) => {
    if (inst.isHome) return true;
    if (filter === "running" && inst.state !== "running") return false;
    if (filter === "stopped" && inst.state !== "inactive") return false;
    if (filter === "abnormal" && inst.state !== "warning" && inst.state !== "updating") {
      return false;
    }
    if (q && !inst.label.toLowerCase().includes(q) && !inst.name.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
});

// Track explicitly expanded groups so multi-group script menus stay tidy and readable
const expanded = ref<Record<string, boolean>>({});
const contextMenu = ref<{ x: number; y: number; name: string } | null>(null);

watch(
  [() => props.groups, () => props.activeKey],
  ([groups, activeKey]) => {
    const next = { ...expanded.value };
    const hasManyGroups = groups.filter((g) => g.children.length > 0).length > 2;
    for (const group of groups) {
      if (group.children.length === 0) continue;
      const containsActive = group.children.some((c) => c.key === activeKey);
      if (containsActive) {
        next[group.key] = true;
      } else if (!(group.key in next)) {
        // Expand single/small trees by default; keep large 7-group trees collapsed until clicked
        next[group.key] = !hasManyGroups;
      }
    }
    expanded.value = next;
  },
  { immediate: true }
);

function isExpanded(key: string): boolean {
  return Boolean(expanded.value[key]);
}

function toggleGroup(group: NavGroupItem): void {
  if (group.children.length === 0) {
    emit("select", group.key);
    return;
  }
  expanded.value = {
    ...expanded.value,
    [group.key]: !expanded.value[group.key],
  };
}

function openInstanceContextMenu(event: MouseEvent, item: SidebarInstanceItem): void {
  if (item.isHome) return;
  event.preventDefault();
  contextMenu.value = {
    x: Math.min(event.clientX, window.innerWidth - 156),
    y: Math.min(event.clientY, window.innerHeight - 96),
    name: item.name,
  };
}

function closeContextMenu(): void {
  contextMenu.value = null;
}

function handleContextRename(): void {
  if (!contextMenu.value) return;
  const target = contextMenu.value.name;
  closeContextMenu();
  emit("renameInstance", target);
}

function handleContextExport(): void {
  if (!contextMenu.value) return;
  const target = contextMenu.value.name;
  closeContextMenu();
  emit("exportInstance", target);
}

function handleContextDelete(): void {
  if (!contextMenu.value) return;
  const target = contextMenu.value.name;
  closeContextMenu();
  emit("deleteInstance", target);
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
    case "Script":
      return Terminal;
    case "Soul Zones":
      return Flame;
    case "Daily Task":
      return CalendarCheck;
    case "Liver Emperor Exclusive":
      return Swords;
    case "Guild":
      return Users;
    case "Weekly Task":
      return Trophy;
    case "Activity Task":
      return Sparkles;
    default:
      return FolderCog;
  }
}

onMounted(() => {
  window.addEventListener("click", closeContextMenu);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeContextMenu();
  });
});

onUnmounted(() => {
  window.removeEventListener("click", closeContextMenu);
});
</script>

<template>
  <div class="sidebar-inner">
    <div class="ui-brand">
      <div class="ui-brand__copy">
        <p class="ui-brand__name">{{ brandTitle || "OASX" }}</p>
        <p class="ui-brand__caption">{{ brandCaption || "OAS Desktop Workbench" }}</p>
      </div>
    </div>

    <div class="ui-nav-scroll">
      <!-- Section 1: Script Instances (1:1 parity with OASX NavRail + right-click rename/delete) -->
      <section
        v-if="instances && instances.length > 0"
        class="ui-nav-section"
        :aria-label="instancesHeading || 'Instances'"
      >
        <div class="ui-nav-section__head">
          <p class="ui-nav__label">{{ instancesHeading || "脚本实例" }}</p>
          <button
            class="ui-nav-add-btn"
            type="button"
            :title="addInstanceLabel || '新建配置'"
            :aria-label="addInstanceLabel || '新建配置'"
            @click="emit('addInstance')"
          >
            <Plus :size="15" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>

        <div v-if="scriptInstanceCount >= 2" class="ui-instance-filter">
          <div class="ui-instance-search">
            <Search :size="13" :stroke-width="1.8" class="ui-instance-search__icon" aria-hidden="true" />
            <input
              v-model="instanceQuery"
              class="ui-instance-search__input"
              type="text"
              :placeholder="searchInstancesPlaceholder || '搜索实例...'"
            />
            <button
              v-if="instanceQuery"
              type="button"
              class="ui-instance-search__clear"
              aria-label="Clear"
              @click="instanceQuery = ''"
            >
              <X :size="12" :stroke-width="2" />
            </button>
          </div>
          <div class="ui-instance-chips">
            <button
              v-for="f in (['all', 'running', 'stopped', 'abnormal'] as const)"
              :key="f"
              type="button"
              class="ui-instance-chip"
              :class="{ 'ui-instance-chip--active': instanceFilter === f }"
              @click="instanceFilter = f"
            >
              {{ filterLabels?.[f] ?? f }}
            </button>
          </div>
        </div>

        <div class="ui-instance-list">
          <button
            v-for="inst in filteredInstances"
            :key="inst.name"
            class="ui-nav__item ui-nav__item--instance"
            :class="{ 'ui-nav__item--active': activeInstance === inst.name }"
            type="button"
            :title="inst.label"
            @click="emit('selectInstance', inst.name)"
            @contextmenu="openInstanceContextMenu($event, inst)"
          >
            <Home
              v-if="inst.isHome"
              class="ui-nav__icon"
              :size="18"
              :stroke-width="1.8"
              aria-hidden="true"
            />
            <span
              v-else
              class="ui-instance-dot"
              :class="`ui-instance-dot--${inst.state || 'inactive'}`"
              aria-hidden="true"
            />
            <span class="ui-nav__text">{{ inst.label }}</span>
          </button>
        </div>
      </section>

      <!-- Section 2: Current Instance Function Tree Menu -->
      <nav
        class="ui-nav-section ui-nav-section--menu"
        :aria-label="menuHeading || 'Function Menu'"
      >
        <p v-if="menuHeading" class="ui-nav__label">{{ menuHeading }}</p>

        <div v-for="group in groups" :key="group.key" class="ui-nav__group">
          <button
            class="ui-nav__item"
            :class="{
              'ui-nav__item--active':
                group.children.length === 0 && activeKey === group.key,
              'ui-nav__item--group-open':
                group.children.length > 0 && isExpanded(group.key),
            }"
            type="button"
            :title="group.label"
            :aria-expanded="
              group.children.length > 0 ? isExpanded(group.key) : undefined
            "
            @click="toggleGroup(group)"
          >
            <component
              :is="resolveGroupIcon(group.key)"
              class="ui-nav__icon"
              :size="19"
              :stroke-width="1.8"
              aria-hidden="true"
            />
            <span class="ui-nav__text">{{ group.label }}</span>
            <ChevronDown
              v-if="group.children.length > 0"
              class="ui-nav__chevron"
              :class="{ 'ui-nav__chevron--collapsed': !isExpanded(group.key) }"
              :size="16"
              :stroke-width="1.8"
              aria-hidden="true"
            />
          </button>

          <div
            v-if="group.children.length > 0 && isExpanded(group.key)"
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
              <span class="ui-nav__sub-bullet" aria-hidden="true" />
              <span class="ui-nav__text">{{ child.label }}</span>
            </button>
          </div>
        </div>
      </nav>
    </div>

    <div class="ui-rail__footer">
      <button
        class="ui-rail__action"
        :class="{ 'ui-rail__action--active': activeFooter === 'server' }"
        type="button"
        :title="serverLabel"
        :aria-label="serverLabel"
        @click="emit('openServer')"
      >
        <Server :size="16" :stroke-width="1.8" aria-hidden="true" />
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
        <Settings :size="16" :stroke-width="1.8" aria-hidden="true" />
        <span class="ui-rail__action-text">{{ settingsLabel }}</span>
      </button>
    </div>

    <!-- Right-click context menu for script instances -->
    <Teleport to="body">
      <div
        v-if="contextMenu"
        class="ui-context-menu"
        :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
        role="menu"
        @click.stop
      >
        <button
          class="ui-context-menu__item"
          type="button"
          role="menuitem"
          @click="handleContextRename"
        >
          <Pencil :size="14" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ renameLabel || "重命名" }}</span>
        </button>
        <button
          class="ui-context-menu__item"
          type="button"
          role="menuitem"
          @click="handleContextExport"
        >
          <Download :size="14" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ exportLabel || "导出配置" }}</span>
        </button>
        <button
          class="ui-context-menu__item ui-context-menu__item--danger"
          type="button"
          role="menuitem"
          @click="handleContextDelete"
        >
          <Trash2 :size="14" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ deleteLabel || "删除" }}</span>
        </button>
      </div>
    </Teleport>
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
  flex: 0 0 auto;
  padding: 4px 8px 16px;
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
  font-size: 12.5px;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Block scrolling container prevents WKWebView/Safari flex-shrink collapsing items */
.ui-nav-scroll {
  display: block;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 2px;
}

.ui-nav-section {
  display: block;
}

.ui-nav-section--menu {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--rail-divider);
}

.ui-nav-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.ui-nav__label {
  margin: 0 10px 6px;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.4;
}

.ui-nav-section__head .ui-nav__label {
  margin-bottom: 0;
}

.ui-nav-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast);
}

.ui-nav-add-btn:hover {
  background: var(--surface-soft);
  color: var(--info);
  border-color: var(--border-hover);
}

.ui-instance-filter {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 8px;
}

.ui-instance-search {
  position: relative;
  display: flex;
  align-items: center;
}

.ui-instance-search__icon {
  position: absolute;
  left: 9px;
  color: var(--text-tertiary);
  pointer-events: none;
}

.ui-instance-search__input {
  width: 100%;
  height: 30px;
  padding: 0 24px 0 28px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-size: 12.5px;
}

.ui-instance-search__input::placeholder {
  color: var(--text-tertiary);
}

.ui-instance-search__clear {
  position: absolute;
  right: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}

.ui-instance-search__clear:hover {
  color: var(--text);
  background: var(--surface-control);
}

.ui-instance-chips {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.ui-instance-chip {
  padding: 2px 7px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}

.ui-instance-chip:hover {
  background: var(--surface-soft);
}

.ui-instance-chip--active {
  border-color: var(--info);
  background: var(--info-soft);
  color: var(--info);
  font-weight: 600;
}

.ui-instance-list {
  display: block;
}

.ui-nav__group {
  display: block;
  margin-bottom: 3px;
}

.ui-nav__item {
  display: flex;
  flex-shrink: 0;
  width: 100%;
  min-height: 40px;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border: 0;
  border-radius: var(--radius-btn);
  color: var(--text);
  background: transparent;
  font-size: 14.5px;
  font-weight: 500;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast);
}

.ui-nav__item--instance {
  min-height: 36px;
  padding-block: 6px;
  margin-bottom: 2px;
}

.ui-nav__item:hover {
  background: var(--rail-hover);
}

.ui-nav__item--active {
  background: var(--surface-active);
  color: var(--text);
  font-weight: 600;
}

.ui-nav__icon {
  flex: 0 0 auto;
  color: var(--text-secondary);
}

.ui-nav__item--active .ui-nav__icon,
.ui-nav__item--group-open .ui-nav__icon {
  color: var(--info);
}

.ui-nav__text {
  display: block;
  min-width: 0;
  flex: 1 1 auto;
  color: inherit;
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
  display: block;
  margin: 2px 0 6px 18px;
  padding-left: 10px;
  border-left: 1px solid var(--rail-sub-line);
}

.ui-nav__item--sub {
  min-height: 36px;
  padding: 6px 10px;
  margin-bottom: 1px;
  color: var(--text-secondary);
  font-size: 13.5px;
}

.ui-nav__item--sub.ui-nav__item--active {
  color: var(--text);
  background: var(--surface-active);
  font-weight: 600;
}

.ui-nav__sub-bullet {
  width: 5px;
  height: 5px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--border-strong);
}

.ui-nav__item--sub.ui-nav__item--active .ui-nav__sub-bullet {
  background: var(--accent);
}

.ui-instance-dot {
  width: 8px;
  height: 8px;
  margin-inline: 5px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--text-tertiary);
}

.ui-instance-dot--running {
  background: var(--accent);
}

.ui-instance-dot--warning {
  background: var(--warning);
}

.ui-instance-dot--updating {
  background: var(--info);
}

.ui-rail__footer {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--rail-divider);
}

.ui-rail__action {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-btn);
  color: var(--text);
  background: var(--surface);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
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

.ui-context-menu {
  position: fixed;
  z-index: 150;
  min-width: 140px;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface);
  box-shadow: var(--shadow-popover);
}

.ui-context-menu__item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  padding: 6px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
}

.ui-context-menu__item:hover {
  background: var(--rail-hover);
}

.ui-context-menu__item--danger {
  color: var(--danger);
}

.ui-context-menu__item--danger:hover {
  background: var(--danger-soft);
}
</style>
