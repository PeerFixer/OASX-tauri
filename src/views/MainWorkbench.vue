<script setup lang="ts">
import { computed, ref } from "vue";
import MarkdownIt from "markdown-it";
import DOMPurify from "dompurify";
import { ExternalLink, Upload } from "lucide-vue-next";
import AppShell from "@/components/shell/AppShell.vue";
import SidebarNav, {
  type NavGroupItem,
  type SidebarInstanceItem,
} from "@/components/shell/SidebarNav.vue";
import InstanceSwitcher, {
  type InstanceItem,
} from "@/components/shell/InstanceSwitcher.vue";
import UiNoticeBar from "@/components/ui/UiNoticeBar.vue";
import UiPageHeader from "@/components/ui/UiPageHeader.vue";
import UiModal from "@/components/ui/UiModal.vue";
import UiControl from "@/components/ui/UiControl.vue";
import UiSelect, { type UiSelectOption } from "@/components/ui/UiSelect.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiSegmentedControl from "@/components/ui/UiSegmentedControl.vue";
import HomeView from "@/views/HomeView.vue";
import UpdaterView from "@/views/UpdaterView.vue";
import ToolView from "@/views/ToolView.vue";
import SettingsView from "@/views/SettingsView.vue";
import OverviewView from "@/views/OverviewView.vue";
import ArgsView from "@/views/ArgsView.vue";
import { APP_VERSION, OASX_RELEASE_PAGE_URL } from "@/constants/endpoints";
import { downloadTextFile } from "@/services/download";
import { oasApi } from "@/services/oas-api";
import { openExternalUrl } from "@/services/tauri-bridge";
import { useAppStore } from "@/stores/app";
import { useNavStore } from "@/stores/nav";
import { useScriptStore } from "@/stores/script";
import { t } from "@/i18n";

const appStore = useAppStore();
const navStore = useNavStore();
const scriptStore = useScriptStore();

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

// Navigation groups for SidebarNav
const navGroups = computed<NavGroupItem[]>(() =>
  Object.entries(navStore.activeMenuTree).map(([groupKey, children]) => ({
    key: groupKey,
    label: t(groupKey),
    children: children.map((childKey) => ({
      key: childKey,
      label: t(childKey),
    })),
  }))
);

// Instance items for SidebarNav quick list + right-click menu
const sidebarInstances = computed<SidebarInstanceItem[]>(() =>
  navStore.navNameList.map((name) => ({
    name,
    label: name === "Home" ? t("Home") : name,
    isHome: name === "Home",
    state: name === "Home" ? undefined : scriptStore.instances[name]?.state ?? "inactive",
  }))
);

const windowBreadcrumb = computed(() => {
  if (navStore.settingsActive) {
    return `OASX / ${t("Setting")}`;
  }
  const scriptLabel =
    navStore.selectedScript === "Home"
      ? t("Home")
      : navStore.selectedScript.toUpperCase();
  return `OASX / ${scriptLabel} / ${t(navStore.selectedMenu)}`;
});

// Instance items for right-side InstanceSwitcher
const instanceItems = computed<InstanceItem[]>(() =>
  navStore.navNameList.map((name) => {
    if (name === "Home") {
      return {
        name,
        label: t("Home"),
        subtitle: appStore.address,
        isHome: true,
      };
    }
    const inst = scriptStore.instances[name];
    const badge =
      inst?.state === "running"
        ? t("Running")
        : inst?.state === "warning"
          ? t("Warning")
          : t("Idle");
    return {
      name,
      label: name,
      subtitle: inst?.runningTask ? t(inst.runningTask.taskName) : t("Overview"),
      badge,
      isHome: false,
    };
  })
);

const pageTitle = computed(() => {
  if (navStore.settingsActive) return t("Setting");
  return t(navStore.selectedMenu);
});

const pageTag = computed(() => {
  if (navStore.settingsActive) return APP_VERSION;
  return navStore.selectedScript === "Home" ? t("Home") : navStore.selectedScript;
});

const pageDescription = computed(() => {
  switch (navStore.activePanel) {
    case "Home":
      return `${t("Project Statement")} · ${appStore.address}`;
    case "Updater":
      return t("Detailed submission history");
    case "Tool":
      return `${t("Notify Test")} / ${t("Export Diagnostic")}`;
    case "Settings":
      return `${t("Change Language")} / ${t("Danger Zone")}`;
    case "Overview":
      return `${t("scheduler")} · ${t("Log")}`;
    case "Args":
      return `${navStore.selectedScript} / ${t(navStore.selectedMenu)}`;
    default:
      return "";
  }
});

// Add / Import Config modal
const addModalOpen = ref(false);
const addMode = ref<"template" | "import">("template");
const addName = ref("");
const addTemplate = ref("template");
const importFile = ref<File | null>(null);
const importError = ref("");
const templateOptions = ref<UiSelectOption[]>([
  { value: "template", label: "template" },
]);
const addLoading = ref(false);

const addModeOptions = computed(() => [
  { value: "template", label: t("Create From Template") },
  { value: "import", label: t("Import Config JSON") },
]);

const sidebarFilterLabels = computed(() => ({
  all: t("Filter All"),
  running: t("Filter Running"),
  stopped: t("Filter Stopped"),
  abnormal: t("Filter Abnormal"),
}));

async function openAddModal(): Promise<void> {
  const [suggested, allTemplates] = await Promise.all([
    oasApi.getNewConfigName(),
    oasApi.getConfigAll(),
  ]);
  addMode.value = "template";
  addName.value = suggested || "oas";
  importFile.value = null;
  importError.value = "";
  templateOptions.value = allTemplates.map((name) => ({
    value: name,
    label: name,
  }));
  addTemplate.value = allTemplates.includes("template")
    ? "template"
    : allTemplates[0] ?? "template";
  addModalOpen.value = true;
}

function handleImportFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  importFile.value = input.files?.[0] ?? null;
  importError.value = "";
}

async function confirmAddConfig(): Promise<void> {
  if (!addName.value.trim()) {
    appStore.pushToast(t("Tip"), t("Name cannot be empty"), "error");
    return;
  }
  addLoading.value = true;
  importError.value = "";
  try {
    if (addMode.value === "import") {
      if (!importFile.value) {
        importError.value = t("Select JSON File");
        return;
      }
      const res = await navStore.importConfig(addName.value, importFile.value);
      if (res.ok) {
        addModalOpen.value = false;
        appStore.pushToast(
          t("Config Import Success"),
          res.name ?? addName.value.trim(),
          "success"
        );
      } else {
        importError.value = res.error ?? t("Config Import Failed");
      }
      return;
    }

    const ok = await navStore.addConfig(addName.value, addTemplate.value);
    if (ok) {
      addModalOpen.value = false;
      appStore.pushToast(t("Add Config"), addName.value.trim(), "success");
    }
  } finally {
    addLoading.value = false;
  }
}

async function handleExportConfig(name: string): Promise<void> {
  const res = await oasApi.exportConfig(name);
  if (!res.ok || !res.data) {
    appStore.pushToast(
      t("Config Export Failed"),
      res.error ?? "",
      "error"
    );
    return;
  }
  downloadTextFile(res.data.fileName, res.data.content);
  appStore.pushToast(t("Config Export Success"), res.data.fileName, "success");
}

// Rename Config modal
const renameModalOpen = ref(false);
const renameTarget = ref("");
const renameDraft = ref("");
const renameError = ref("");
const renameLoading = ref(false);

function openRenameModal(name: string): void {
  if (!scriptStore.canMutateConfig(name)) {
    appStore.pushToast(t("Tip"), t("Config update tip"), "error");
    return;
  }
  renameTarget.value = name;
  renameDraft.value = name;
  renameError.value = "";
  renameModalOpen.value = true;
}

async function confirmRename(): Promise<void> {
  const err = navStore.validateRename(renameTarget.value, renameDraft.value);
  if (err) {
    renameError.value = err;
    return;
  }
  renameLoading.value = true;
  try {
    const ok = await navStore.renameConfig(renameTarget.value, renameDraft.value);
    if (ok) {
      renameModalOpen.value = false;
      appStore.pushToast(t("Rename"), renameDraft.value.trim(), "success");
    } else {
      renameError.value = t("Rename Failed");
      appStore.pushToast(t("Rename"), t("Rename Failed"), "error");
    }
  } finally {
    renameLoading.value = false;
  }
}

// Delete Config modal
const deleteModalOpen = ref(false);
const deleteTarget = ref("");
const deleteLoading = ref(false);

function openDeleteModal(name: string): void {
  if (!scriptStore.canMutateConfig(name)) {
    appStore.pushToast(t("Tip"), t("Config update tip"), "error");
    return;
  }
  deleteTarget.value = name;
  deleteModalOpen.value = true;
}

async function confirmDelete(): Promise<void> {
  deleteLoading.value = true;
  try {
    const ok = await navStore.deleteConfig(deleteTarget.value);
    if (ok) {
      deleteModalOpen.value = false;
      appStore.pushToast(t("Delete"), deleteTarget.value, "success");
    }
  } finally {
    deleteLoading.value = false;
  }
}

// Release Details Modal
const releaseModalOpen = ref(false);
const releaseHtml = computed(() =>
  appStore.releaseNotice?.body
    ? DOMPurify.sanitize(md.render(appStore.releaseNotice.body))
    : ""
);

function openReleaseDownload(): void {
  void openExternalUrl(OASX_RELEASE_PAGE_URL);
}
</script>

<template>
  <AppShell brand-title="OASX" :breadcrumb="windowBreadcrumb">
    <template #rail="{ closeDrawer }">
      <SidebarNav
        brand-title="OASX"
        :brand-caption="appStore.address"
        :instances="sidebarInstances"
        :active-instance="navStore.selectedScript"
        :instances-heading="t('Instances')"
        :menu-heading="`${t('Function Menu')} · ${navStore.selectedScript === 'Home' ? t('Home') : navStore.selectedScript}`"
        :add-instance-label="t('Add Config')"
        :rename-label="t('Rename')"
        :export-label="t('Export Config')"
        :delete-label="t('Delete')"
        :search-instances-placeholder="t('Search instances')"
        :filter-labels="sidebarFilterLabels"
        :groups="navGroups"
        :active-key="navStore.settingsActive ? '' : navStore.selectedMenu"
        :server-label="t('Local Deploy')"
        :settings-label="t('Setting')"
        :active-footer="navStore.settingsActive ? 'settings' : null"
        @select-instance="
          (name) => {
            navStore.switchScript(name);
            closeDrawer();
          }
        "
        @add-instance="openAddModal"
        @rename-instance="openRenameModal"
        @export-instance="handleExportConfig"
        @delete-instance="openDeleteModal"
        @select="
          (key) => {
            void navStore.switchContent(key);
            closeDrawer();
          }
        "
        @open-server="
          () => {
            appStore.openServerView();
            closeDrawer();
          }
        "
        @open-settings="
          () => {
            navStore.openSettings();
            closeDrawer();
          }
        "
      />
    </template>

    <template
      v-if="appStore.releaseNotice && !appStore.releaseNoticeDismissed"
      #notice
    >
      <UiNoticeBar
        tone="info"
        :message="`${t('Find New Version')}: ${appStore.releaseNotice.version} (${t('Current Version')}: ${APP_VERSION})`"
        :action-label="t('View Details')"
        @action="releaseModalOpen = true"
        @dismiss="appStore.dismissReleaseNotice()"
      />
    </template>

    <UiPageHeader
      :title="pageTitle"
      :tag="pageTag"
      :description="pageDescription"
    >
      <template #context>
        <InstanceSwitcher
          :label="t('Current Instance')"
          :instances="instanceItems"
          :current="navStore.selectedScript"
          :add-label="t('Add Config')"
          :rename-label="t('Rename')"
          :export-label="t('Export Config')"
          :delete-label="t('Delete')"
          @select="navStore.switchScript($event)"
          @add="openAddModal"
          @rename="openRenameModal"
          @export="handleExportConfig"
          @delete="openDeleteModal"
        />
      </template>
    </UiPageHeader>

    <HomeView v-if="navStore.activePanel === 'Home'" />
    <UpdaterView v-else-if="navStore.activePanel === 'Updater'" />
    <ToolView v-else-if="navStore.activePanel === 'Tool'" />
    <SettingsView v-else-if="navStore.activePanel === 'Settings'" />
    <OverviewView v-else-if="navStore.activePanel === 'Overview'" />
    <ArgsView v-else />

    <!-- Add / Import Config Modal -->
    <UiModal
      :open="addModalOpen"
      :title="t('Add new config')"
      @close="addModalOpen = false"
    >
      <div class="ui-stack">
        <UiSegmentedControl
          :model-value="addMode"
          :options="addModeOptions"
          :ariaLabel="t('Add new config')"
          @update:model-value="addMode = $event as 'template' | 'import'"
        />
        <UiControl
          v-model="addName"
          :label="t('New name')"
          @enter="confirmAddConfig"
        />
        <UiSelect
          v-if="addMode === 'template'"
          v-model="addTemplate"
          :label="t('Copy from existing config')"
          :options="templateOptions"
        />
        <div v-else class="config-file-picker">
          <label class="config-file-picker__drop">
            <Upload :size="18" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ importFile ? importFile.name : t("Select JSON File") }}</span>
            <input
              type="file"
              accept=".json,application/json"
              class="sr-only"
              @change="handleImportFileChange"
            />
          </label>
          <p v-if="importError" class="config-file-picker__error">
            {{ importError }}
          </p>
        </div>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="addModalOpen = false">
          {{ t("Cancel") }}
        </UiButton>
        <UiButton
          variant="primary"
          :loading="addLoading"
          @click="confirmAddConfig"
        >
          {{ t("Confirm") }}
        </UiButton>
      </template>
    </UiModal>

    <!-- Rename Config Modal -->
    <UiModal
      :open="renameModalOpen"
      :title="t('Rename')"
      :subtitle="renameTarget"
      @close="renameModalOpen = false"
    >
      <UiControl
        v-model="renameDraft"
        :label="t('New name')"
        :error="renameError"
        @update:model-value="renameError = ''"
        @enter="confirmRename"
      />
      <template #footer>
        <UiButton variant="secondary" @click="renameModalOpen = false">
          {{ t("Cancel") }}
        </UiButton>
        <UiButton
          variant="primary"
          :loading="renameLoading"
          @click="confirmRename"
        >
          {{ t("Confirm") }}
        </UiButton>
      </template>
    </UiModal>

    <!-- Delete Config Modal -->
    <UiModal
      :open="deleteModalOpen"
      :title="t('Delete')"
      @close="deleteModalOpen = false"
    >
      <p class="ui-note">
        {{ t("Are you sure to delete") }} "{{ deleteTarget }}"?
      </p>
      <template #footer>
        <UiButton variant="secondary" @click="deleteModalOpen = false">
          {{ t("Cancel") }}
        </UiButton>
        <UiButton
          variant="danger-solid"
          :loading="deleteLoading"
          @click="confirmDelete"
        >
          {{ t("Confirm") }}
        </UiButton>
      </template>
    </UiModal>

    <!-- Release Details Modal -->
    <UiModal
      :open="releaseModalOpen"
      :title="t('Find New Version')"
      :subtitle="`${t('Latest Version')}: ${appStore.releaseNotice?.version ?? ''} · ${t('Current Version')}: ${APP_VERSION}`"
      width="560px"
      @close="releaseModalOpen = false"
    >
      <div class="oas-markdown" v-html="releaseHtml" />
      <template #footer>
        <UiButton variant="secondary" @click="releaseModalOpen = false">
          {{ t("Cancel") }}
        </UiButton>
        <UiButton variant="primary" @click="openReleaseDownload">
          <ExternalLink :size="15" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ t("Go to Download") }}</span>
        </UiButton>
      </template>
    </UiModal>
  </AppShell>
</template>

<style scoped>
.config-file-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.config-file-picker__drop {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 18px 14px;
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}

.config-file-picker__drop:hover {
  border-color: var(--info);
  background: var(--info-soft);
  color: var(--info);
}

.config-file-picker__error {
  margin: 0;
  color: var(--danger);
  font-size: 12.5px;
}
</style>
