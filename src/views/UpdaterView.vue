<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RefreshCw, CloudDownload } from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiBadge from "@/components/ui/UiBadge.vue";
import UiEmptyState from "@/components/ui/UiEmptyState.vue";
import UiModal from "@/components/ui/UiModal.vue";
import { APP_VERSION } from "@/constants/endpoints";
import { oasApi } from "@/services/oas-api";
import { useAppStore } from "@/stores/app";
import type { UpdateInfoModel } from "@/types/api";
import { t } from "@/i18n";

const appStore = useAppStore();

const loading = ref(true);
const updating = ref(false);
const errorMsg = ref<string | null>(null);
const info = ref<UpdateInfoModel | null>(null);
const updateResultModalOpen = ref(false);
const updateResultText = ref("");

function shortSha(raw?: string): string {
  return (raw ?? "").slice(0, 7) || "—";
}

async function fetchUpdateInfo(): Promise<void> {
  loading.value = true;
  errorMsg.value = null;
  try {
    const res = await oasApi.getUpdateInfo();
    if (!res.ok) {
      errorMsg.value = res.error ?? t("Network Error");
      info.value = null;
    } else if (!res.data) {
      errorMsg.value = t("No Data");
      info.value = null;
    } else {
      info.value = res.data;
    }
  } finally {
    loading.value = false;
  }
}

async function handleExecuteUpdate(): Promise<void> {
  if (updating.value) return;
  updating.value = true;
  try {
    const res = await oasApi.executeUpdate();
    if (res.ok) {
      updateResultText.value = String(res.data ?? "");
      updateResultModalOpen.value = true;
    } else {
      appStore.pushToast(t("Network Error"), res.error ?? undefined, "error");
    }
  } finally {
    updating.value = false;
  }
}

onMounted(() => {
  void fetchUpdateInfo();
});
</script>

<template>
  <div class="ui-stack">
    <UiCard step="01 · STATUS" :title="t('Updater')">
      <template #head-extra>
        <div class="updater-actions">
          <UiButton
            variant="secondary"
            size="sm"
            :loading="loading"
            @click="fetchUpdateInfo"
          >
            <RefreshCw :size="15" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("Refresh") }}</span>
          </UiButton>
          <UiButton
            variant="primary"
            size="sm"
            :loading="updating"
            :disabled="!info"
            @click="handleExecuteUpdate"
          >
            <CloudDownload :size="15" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("execute_update") }}</span>
          </UiButton>
        </div>
      </template>

      <UiEmptyState
        v-if="loading"
        mode="loading"
        :title="t('Checking update...')"
      />

      <UiEmptyState
        v-else-if="errorMsg || !info"
        mode="error"
        :title="errorMsg || t('No Data')"
        :description="t('Please check your network connection.')"
      >
        <template #actions>
          <UiButton variant="secondary" size="sm" @click="fetchUpdateInfo">
            {{ t("Retry") }}
          </UiButton>
        </template>
      </UiEmptyState>

      <div v-else class="updater-summary">
        <div class="updater-summary__item">
          <span class="updater-summary__label">{{ t("Current Version") }}</span>
          <strong class="updater-summary__value tabular-nums">{{ APP_VERSION }}</strong>
        </div>
        <div class="updater-summary__item">
          <span class="updater-summary__label">{{ t("Current branch") }}</span>
          <strong class="updater-summary__value">{{ info.branch || "—" }}</strong>
        </div>
        <div class="updater-summary__item">
          <span class="updater-summary__label">{{ t("OAS Status") }}</span>
          <UiBadge :tone="info.is_update ? 'warning' : 'accent'">
            {{
              info.is_update
                ? t("Find OAS new version")
                : t("OAS latest version")
            }}
          </UiBadge>
        </div>
      </div>
    </UiCard>

    <UiCard
      v-if="info"
      step="02 · COMPARISON"
      :title="`${t('Local repo')} / ${t('Remote repo')}`"
    >
      <div class="table-scroll">
        <table class="commit-table">
          <thead>
            <tr>
              <th>SHA1</th>
              <th>{{ t("Author") }}</th>
              <th>{{ t("Submit time") }}</th>
              <th>{{ t("Submit info") }}</th>
              <th>Repo</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="commit-sha tabular-nums">{{ shortSha(info.current_commit?.[0]) }}</td>
              <td>{{ info.current_commit?.[1] || "—" }}</td>
              <td class="tabular-nums">{{ info.current_commit?.[2] || "—" }}</td>
              <td class="commit-msg">{{ info.current_commit?.[3] || "—" }}</td>
              <td><UiBadge tone="info" :dot="false">{{ t("Local repo") }}</UiBadge></td>
            </tr>
            <tr>
              <td class="commit-sha tabular-nums">{{ shortSha(info.latest_commit?.[0]) }}</td>
              <td>{{ info.latest_commit?.[1] || "—" }}</td>
              <td class="tabular-nums">{{ info.latest_commit?.[2] || "—" }}</td>
              <td class="commit-msg">{{ info.latest_commit?.[3] || "—" }}</td>
              <td><UiBadge tone="accent" :dot="false">{{ t("Remote repo") }}</UiBadge></td>
            </tr>
          </tbody>
        </table>
      </div>
    </UiCard>

    <UiCard
      v-if="info"
      step="03 · HISTORY"
      :title="t('Detailed submission history')"
    >
      <div v-if="info.commit && info.commit.length > 0" class="table-scroll">
        <table class="commit-table">
          <thead>
            <tr>
              <th>SHA1</th>
              <th>{{ t("Author") }}</th>
              <th>{{ t("Submit time") }}</th>
              <th>{{ t("Submit info") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in info.commit" :key="`${row[0]}-${idx}`">
              <td class="commit-sha tabular-nums">{{ shortSha(row[0]) }}</td>
              <td>{{ row[1] || "—" }}</td>
              <td class="tabular-nums">{{ row[2] || "—" }}</td>
              <td class="commit-msg">{{ row[3] || "—" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <UiEmptyState v-else mode="empty" :title="t('No Data')" />
    </UiCard>

    <UiModal
      :open="updateResultModalOpen"
      :title="t('execute_update')"
      @close="updateResultModalOpen = false"
    >
      <p class="update-result-copy">{{ updateResultText }}</p>
      <template #footer>
        <UiButton variant="primary" @click="updateResultModalOpen = false">
          {{ t("Confirm") }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<style scoped>
.updater-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.updater-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.updater-summary__item {
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.updater-summary__label {
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 500;
}

.updater-summary__value {
  font-size: 18px;
  font-weight: 700;
  color: var(--text);
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
}

.commit-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 14px;
}

.commit-table th {
  height: 44px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.commit-table td {
  min-height: 48px;
  padding: 12px;
  border-bottom: 1px solid var(--border-subtle);
  color: var(--text);
  vertical-align: middle;
}

.commit-table tr:last-child td {
  border-bottom: 0;
}

.commit-sha {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 600;
  color: var(--info);
  white-space: nowrap;
}

.commit-msg {
  min-width: 240px;
  overflow-wrap: anywhere;
}

.update-result-copy {
  margin: 0;
  color: var(--text);
  line-height: 1.7;
}

@media (max-width: 760px) {
  .updater-summary {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
