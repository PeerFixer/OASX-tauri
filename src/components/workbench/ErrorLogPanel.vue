<script setup lang="ts">
import { ref, watch } from "vue";
import {
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  Image as ImageIcon,
  FileText,
  Copy,
  Download,
} from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import UiModal from "@/components/ui/UiModal.vue";
import { oasApi } from "@/services/oas-api";
import { useAppStore } from "@/stores/app";
import { t } from "@/i18n";
import type { ErrorLogDetail, ErrorLogItem } from "@/types/workbench";

const props = defineProps<{
  scriptName: string;
}>();

const appStore = useAppStore();

const items = ref<ErrorLogItem[]>([]);
const nextCursor = ref<string | null>(null);
const hasMore = ref(false);
const loading = ref(false);
const errorMessage = ref("");

const activeDetail = ref<ErrorLogDetail | null>(null);
const loadingDetail = ref(false);
const zoomImageUrl = ref<string | null>(null);

let requestSeq = 0;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function loadList(append = false): Promise<void> {
  const scriptName = props.scriptName.trim();
  if (!scriptName) return;
  const seq = ++requestSeq;
  loading.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.getErrorLogs({
      scriptName,
      limit: 30,
      cursor: append ? nextCursor.value ?? undefined : undefined,
    });
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = res.error ?? t("Network Error");
      if (!append) items.value = [];
      return;
    }
    items.value = append ? [...items.value, ...res.data.items] : res.data.items;
    nextCursor.value = res.data.nextCursor;
    hasMore.value = res.data.hasMore;
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

async function openDetail(item: ErrorLogItem): Promise<void> {
  loadingDetail.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.getErrorLogDetail(item.id);
    if (!res.ok || !res.data) {
      errorMessage.value = res.error ?? t("Network Error");
      return;
    }
    activeDetail.value = res.data;
  } finally {
    loadingDetail.value = false;
  }
}

async function copyErrorLog(): Promise<void> {
  const content = activeDetail.value?.log?.content ?? "";
  if (!content) return;
  try {
    await navigator.clipboard.writeText(content);
    appStore.pushToast(t("Tip"), t("Copy success"), "success");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = content;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    appStore.pushToast(t("Tip"), t("Copy success"), "success");
  }
}

function downloadErrorImage(errorId: string, imageName: string): void {
  const url = oasApi.buildErrorImageUrl(errorId, imageName);
  const link = document.createElement("a");
  link.href = url;
  link.download = imageName;
  link.target = "_blank";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

watch(
  () => props.scriptName,
  () => {
    activeDetail.value = null;
    items.value = [];
    nextCursor.value = null;
    hasMore.value = false;
    void loadList(false);
  },
  { immediate: true }
);
</script>

<template>
  <div class="errlog-panel">
    <div v-if="errorMessage" class="errlog-error">
      <AlertCircle :size="16" :stroke-width="1.8" />
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Detail View -->
    <template v-if="activeDetail">
      <div class="errlog-toolbar">
        <UiButton variant="secondary" size="sm" @click="activeDetail = null">
          <ArrowLeft :size="14" :stroke-width="1.8" />
          <span>{{ t("Back to List") }}</span>
        </UiButton>
        <span class="errlog-detail-id tabular-nums">{{ activeDetail.time || activeDetail.id }}</span>
        <UiButton
          v-if="activeDetail.log?.content"
          variant="secondary"
          size="sm"
          @click="copyErrorLog"
        >
          <Copy :size="14" :stroke-width="1.8" />
          <span>{{ t("Copy") }}</span>
        </UiButton>
      </div>

      <div v-if="activeDetail.images.length > 0" class="errlog-images">
        <div
          v-for="img in activeDetail.images"
          :key="img.name"
          class="errlog-image-card"
        >
          <img
            class="errlog-image-card__thumb"
            :src="oasApi.buildErrorImageUrl(activeDetail.id, img.name)"
            :alt="img.name"
            @click="zoomImageUrl = oasApi.buildErrorImageUrl(activeDetail.id, img.name)"
          />
          <div class="errlog-image-card__foot">
            <span class="errlog-image-card__name" :title="img.name">{{ img.name }}</span>
            <UiButton
              variant="secondary"
              size="icon"
              :title="t('Download Image')"
              @click="downloadErrorImage(activeDetail.id, img.name)"
            >
              <Download :size="13" :stroke-width="1.8" />
            </UiButton>
          </div>
        </div>
      </div>

      <pre v-if="activeDetail.log" class="errlog-code">{{ activeDetail.log.content }}</pre>
    </template>

    <!-- List View -->
    <template v-else>
      <div class="errlog-toolbar">
        <span class="errlog-count tabular-nums">{{ items.length }}</span>
        <UiButton variant="secondary" size="sm" :loading="loading" @click="loadList(false)">
          <RefreshCw :size="14" :stroke-width="1.8" />
          <span>{{ t("Income Refresh") }}</span>
        </UiButton>
      </div>

      <div v-if="!loading && items.length === 0" class="errlog-empty">
        {{ t("No error logs") }}
      </div>

      <div v-else class="errlog-list">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="errlog-row"
          :disabled="loadingDetail"
          @click="openDetail(item)"
        >
          <div class="errlog-row__main">
            <span class="errlog-row__time tabular-nums">{{ item.time || item.directory }}</span>
            <span class="errlog-row__dir">{{ item.directory }}</span>
          </div>
          <div class="errlog-row__meta tabular-nums">
            <span class="errlog-chip">
              <ImageIcon :size="13" :stroke-width="1.8" />
              {{ item.imageCount }}
            </span>
            <span class="errlog-chip">
              <FileText :size="13" :stroke-width="1.8" />
              {{ formatBytes(item.logSize) }}
            </span>
          </div>
        </button>

        <div v-if="hasMore" class="errlog-more">
          <UiButton variant="secondary" size="sm" :loading="loading" @click="loadList(true)">
            {{ t("Load More") }}
          </UiButton>
        </div>
      </div>
    </template>

    <UiModal
      :open="Boolean(zoomImageUrl)"
      :title="t('Error Screenshots')"
      width="920px"
      @close="zoomImageUrl = null"
    >
      <img v-if="zoomImageUrl" :src="zoomImageUrl" class="errlog-zoom" alt="Error screenshot" />
    </UiModal>
  </div>
</template>

<style scoped>
.errlog-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.errlog-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.errlog-count {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
}

.errlog-detail-id {
  color: var(--text-secondary);
  font-size: 12.5px;
  margin-right: auto;
}

.errlog-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-control);
  border: 1px solid rgb(196 91 85 / 30%);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.errlog-empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: 13.5px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.errlog-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 540px;
  overflow-y: auto;
  padding-right: 4px;
}

.errlog-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-soft);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}

.errlog-row:hover {
  border-color: var(--info);
  background: var(--surface);
}

.errlog-row__main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.errlog-row__time {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
}

.errlog-row__dir {
  font-size: 12px;
  color: var(--text-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.errlog-row__meta {
  display: flex;
  gap: 8px;
  flex: 0 0 auto;
}

.errlog-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  color: var(--text-secondary);
  font-size: 12px;
}

.errlog-more {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

.errlog-images {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 10px;
}

.errlog-image-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface-soft);
}

.errlog-image-card__thumb {
  display: block;
  width: 100%;
  height: 110px;
  object-fit: cover;
  cursor: zoom-in;
  background: #10131a;
}

.errlog-image-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
}

.errlog-image-card__name {
  font-size: 12px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.errlog-code {
  margin: 0;
  max-height: 360px;
  overflow: auto;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.errlog-zoom {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--radius-sm);
}
</style>
