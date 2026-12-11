<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronDown, Upload, Download, Copy } from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiEmptyState from "@/components/ui/UiEmptyState.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiModal from "@/components/ui/UiModal.vue";
import ArgFieldRow from "@/components/args/ArgFieldRow.vue";
import { copyTextToClipboard, downloadTextFile } from "@/services/download";
import { oasApi } from "@/services/oas-api";
import { useAppStore } from "@/stores/app";
import { useArgsStore } from "@/stores/args";
import { useNavStore } from "@/stores/nav";
import type { ArgumentItem } from "@/types/args";
import { t } from "@/i18n";

const appStore = useAppStore();
const argsStore = useArgsStore();
const navStore = useNavStore();

const collapsedGroups = ref<Record<string, boolean>>({});
const singleColumn = computed(() => argsStore.groups.length <= 1);

// Task JSON Transfer
const importModalOpen = ref(false);
const importJsonText = ref("");
const importFile = ref<File | null>(null);
const importError = ref("");
const transferBusy = ref(false);

function stepLabel(idx: number): string {
  const num = idx + 1;
  return num < 10 ? `0${num} · GROUP` : `${num} · GROUP`;
}

function toggleGroup(groupName: string): void {
  collapsedGroups.value = {
    ...collapsedGroups.value,
    [groupName]: !collapsedGroups.value[groupName],
  };
}

async function handleSubmit(
  groupName: string,
  item: ArgumentItem,
  submitType: string,
  value: string | number | boolean
): Promise<void> {
  const ok = await argsStore.updateArgument(groupName, item, submitType, value);
  if (ok) {
    appStore.pushToast(t("Setting saved"), `${t(item.name)}: ${value}`, "success", 1600);
  } else {
    appStore.pushToast(t("Network Error"), `${t(item.name)}`, "error", 2400);
  }
}

function retryLoad(): void {
  if (navStore.selectedScript && navStore.selectedMenu) {
    void argsStore.loadGroups(navStore.selectedScript, navStore.selectedMenu);
  }
}

function openImportModal(): void {
  importJsonText.value = "";
  importFile.value = null;
  importError.value = "";
  importModalOpen.value = true;
}

function handleTaskFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  importFile.value = input.files?.[0] ?? null;
  importError.value = "";
}

async function confirmImportTaskJson(): Promise<void> {
  if (!importJsonText.value.trim() && !importFile.value) {
    importError.value = t("Task JSON Paste Hint");
    return;
  }
  transferBusy.value = true;
  importError.value = "";
  try {
    const res = await oasApi.importTaskJson({
      configName: navStore.selectedScript,
      taskName: navStore.selectedMenu,
      jsonText: importJsonText.value.trim() || undefined,
      file: importFile.value,
    });
    if (!res.ok) {
      importError.value = res.error ?? t("Task Import Failed");
      return;
    }
    importModalOpen.value = false;
    appStore.pushToast(t("Task Import Success"), t(navStore.selectedMenu), "success");
    await argsStore.loadGroups(navStore.selectedScript, navStore.selectedMenu);
  } finally {
    transferBusy.value = false;
  }
}

async function handleExportTaskJson(): Promise<void> {
  if (transferBusy.value) return;
  transferBusy.value = true;
  try {
    const res = await oasApi.exportTaskJson(
      navStore.selectedScript,
      navStore.selectedMenu
    );
    if (!res.ok || !res.data) {
      appStore.pushToast(t("Task Export Failed"), res.error ?? "", "error");
      return;
    }
    downloadTextFile(res.data.fileName, res.data.content);
    appStore.pushToast(t("Task Export Success"), res.data.fileName, "success");
  } finally {
    transferBusy.value = false;
  }
}

async function handleCopyTaskJson(): Promise<void> {
  if (transferBusy.value) return;
  transferBusy.value = true;
  try {
    const res = await oasApi.copyTaskJson(
      navStore.selectedScript,
      navStore.selectedMenu
    );
    if (!res.ok || res.data === null || res.data === undefined) {
      appStore.pushToast(t("Task Copy Failed"), res.error ?? "", "error");
      return;
    }
    const text =
      typeof res.data === "string"
        ? res.data
        : JSON.stringify(res.data, null, 2);
    await copyTextToClipboard(text);
    appStore.pushToast(t("Tip"), t("Task Copy Success"), "success");
  } finally {
    transferBusy.value = false;
  }
}
</script>

<template>
  <UiEmptyState
    v-if="argsStore.loading"
    mode="loading"
    :title="`${t(navStore.selectedMenu)}...`"
  />

  <UiEmptyState
    v-else-if="argsStore.error"
    mode="error"
    :title="t('Network Error')"
    :description="argsStore.error"
  >
    <template #actions>
      <UiButton variant="secondary" size="sm" @click="retryLoad">
        {{ t("Retry") }}
      </UiButton>
    </template>
  </UiEmptyState>

  <UiEmptyState
    v-else-if="argsStore.groups.length === 0"
    mode="empty"
    :title="t('No Data')"
  />

  <div v-else class="args-view">
    <!-- Task JSON Transfer Bar -->
    <div class="args-transfer-bar">
      <UiButton
        variant="secondary"
        size="sm"
        :disabled="transferBusy"
        @click="openImportModal"
      >
        <Upload :size="14" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ t("Task Import JSON") }}</span>
      </UiButton>
      <UiButton
        variant="secondary"
        size="sm"
        :disabled="transferBusy"
        @click="handleExportTaskJson"
      >
        <Download :size="14" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ t("Task Export JSON") }}</span>
      </UiButton>
      <UiButton
        variant="secondary"
        size="sm"
        :disabled="transferBusy"
        @click="handleCopyTaskJson"
      >
        <Copy :size="14" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ t("Task Copy JSON") }}</span>
      </UiButton>
    </div>

    <div
      class="ui-card-grid"
      :class="{ 'ui-card-grid--single': singleColumn }"
    >
      <UiCard
        v-for="(group, idx) in argsStore.groups"
        :key="group.groupName"
        :step="stepLabel(idx)"
        :title="t(group.groupName)"
      >
        <template #head-extra>
          <button
            class="group-toggle-btn"
            type="button"
            :aria-expanded="!collapsedGroups[group.groupName]"
            :aria-label="t(group.groupName)"
            @click="toggleGroup(group.groupName)"
          >
            <ChevronDown
              class="group-toggle-icon"
              :class="{
                'group-toggle-icon--collapsed': collapsedGroups[group.groupName],
              }"
              :size="18"
              :stroke-width="1.8"
              aria-hidden="true"
            />
          </button>
        </template>

        <div
          v-if="!collapsedGroups[group.groupName]"
          class="arg-group-list"
        >
          <ArgFieldRow
            v-for="item in group.members"
            :key="`${group.groupName}:${item.name}`"
            :group-name="group.groupName"
            :item="item"
            :saving="argsStore.savingKey === `${group.groupName}:${item.name}`"
            @submit="
              (submitType, val) => handleSubmit(group.groupName, item, submitType, val)
            "
          />
        </div>
      </UiCard>
    </div>

    <!-- Task JSON Import Modal -->
    <UiModal
      :open="importModalOpen"
      :title="t('Task Import JSON')"
      :subtitle="`${navStore.selectedScript} / ${t(navStore.selectedMenu)}`"
      width="540px"
      @close="importModalOpen = false"
    >
      <div class="ui-stack">
        <p class="ui-note">{{ t("Task JSON Paste Hint") }}</p>
        <label class="task-file-drop">
          <Upload :size="16" :stroke-width="1.8" aria-hidden="true" />
          <span>{{ importFile ? importFile.name : t("Select JSON File") }}</span>
          <input
            type="file"
            accept=".json,application/json"
            class="sr-only"
            @change="handleTaskFileChange"
          />
        </label>
        <textarea
          v-model="importJsonText"
          class="task-json-textarea"
          rows="8"
          placeholder='{"task_key": {...}}'
          @input="importError = ''"
        />
        <p v-if="importError" class="task-json-error">{{ importError }}</p>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="importModalOpen = false">
          {{ t("Cancel") }}
        </UiButton>
        <UiButton
          variant="primary"
          :loading="transferBusy"
          @click="confirmImportTaskJson"
        >
          {{ t("Confirm") }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<style scoped>
.args-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.args-transfer-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.arg-group-list {
  display: flex;
  flex-direction: column;
  container-type: inline-size;
}

.group-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast);
}

.group-toggle-btn:hover {
  background: var(--surface-soft);
  border-color: var(--border-hover);
}

.group-toggle-icon {
  transition: transform var(--transition-fast);
}

.group-toggle-icon--collapsed {
  transform: rotate(-90deg);
}

.task-file-drop {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 14px;
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.task-file-drop:hover {
  border-color: var(--info);
  background: var(--info-soft);
  color: var(--info);
}

.task-json-textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.55;
  resize: vertical;
}

.task-json-error {
  margin: 0;
  color: var(--danger);
  font-size: 12.5px;
}
</style>
