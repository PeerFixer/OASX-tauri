<script setup lang="ts">
import { ref } from "vue";
import { Send, FileArchive, FolderOpen } from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiControl from "@/components/ui/UiControl.vue";
import UiButton from "@/components/ui/UiButton.vue";
import { oasApi } from "@/services/oas-api";
import { revealPathDir } from "@/services/tauri-bridge";
import { useAppStore } from "@/stores/app";
import { t } from "@/i18n";

const appStore = useAppStore();

const notifyConfig = ref("provider:");
const notifyTitle = ref("Title");
const notifyContent = ref("Content");
const sendingNotify = ref(false);

const exporting = ref(false);
const exportedPath = ref("");
const exportError = ref("");

async function handleSendNotify(): Promise<void> {
  if (sendingNotify.value) return;
  sendingNotify.value = true;
  try {
    const res = await oasApi.notifyTest(
      notifyConfig.value,
      notifyTitle.value,
      notifyContent.value
    );
    if (res.success) {
      appStore.pushToast(t("Notify Success"), undefined, "success");
    } else {
      appStore.pushToast(t("Notify Failed"), res.detail, "error");
    }
  } finally {
    sendingNotify.value = false;
  }
}

async function handleExportDiagnostic(): Promise<void> {
  if (exporting.value) return;
  exporting.value = true;
  exportedPath.value = "";
  exportError.value = "";
  try {
    const res = await oasApi.exportDiagnostic();
    if (res && res.success && res.path) {
      exportedPath.value = res.path;
      appStore.pushToast(
        t("Export Diagnostic"),
        `${t("Export Diagnostic Done")}${res.path}`,
        "success"
      );
      try {
        await revealPathDir(res.path);
      } catch {
        // Opening system file manager is best-effort
      }
    } else {
      exportError.value = res?.error || t("Export Diagnostic Failed");
      appStore.pushToast(t("Export Diagnostic Failed"), exportError.value, "error");
    }
  } finally {
    exporting.value = false;
  }
}

async function openExportDir(): Promise<void> {
  if (!exportedPath.value) return;
  await revealPathDir(exportedPath.value);
}
</script>

<template>
  <div class="ui-card-grid">
    <UiCard step="01 · NOTIFY" :title="t('Notify Test')">
      <form class="tool-form" @submit.prevent="handleSendNotify">
        <UiControl
          v-model="notifyConfig"
          :label="t('Notify Config')"
          :hint="t('Notify Help')"
          type="textarea"
          :rows="4"
        />
        <UiControl v-model="notifyTitle" :label="t('Notify Title')" />
        <UiControl
          v-model="notifyContent"
          :label="t('Notify Content')"
          type="textarea"
          :rows="3"
        />
        <div class="tool-actions">
          <UiButton variant="primary" type="submit" :loading="sendingNotify">
            <Send :size="16" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("Notify Send") }}</span>
          </UiButton>
        </div>
      </form>
    </UiCard>

    <UiCard step="02 · DIAGNOSTICS" :title="t('Export Diagnostic')">
      <div class="tool-form">
        <div class="ui-inline-panel">
          <p class="ui-note">{{ t("Export Diagnostic Help") }}</p>
        </div>

        <div class="tool-actions">
          <UiButton
            variant="secondary"
            :loading="exporting"
            @click="handleExportDiagnostic"
          >
            <FileArchive :size="17" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("Export Diagnostic Button") }}</span>
          </UiButton>
        </div>

        <div v-if="exportedPath" class="export-result export-result--ok">
          <p class="export-result__label">{{ t("Export Diagnostic Done") }}</p>
          <p class="export-result__path">{{ exportedPath }}</p>
          <UiButton variant="quiet" size="sm" @click="openExportDir">
            <FolderOpen :size="15" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("Open Folder") }}</span>
          </UiButton>
        </div>

        <div v-if="exportError" class="export-result export-result--err" role="alert">
          {{ exportError }}
        </div>
      </div>
    </UiCard>
  </div>
</template>

<style scoped>
.tool-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.tool-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.export-result {
  padding: 14px 16px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.export-result--ok {
  border-color: rgb(62 126 106 / 32%);
  background: var(--accent-soft);
}

.export-result--err {
  border-color: rgb(196 91 85 / 35%);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13.5px;
}

.export-result__label {
  margin: 0;
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
}

.export-result__path {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 12.5px;
  color: var(--text);
  overflow-wrap: anywhere;
}
</style>
