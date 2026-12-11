<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Camera, RefreshCw, AlertCircle, Maximize2, Download } from "lucide-vue-next";
import UiButton from "@/components/ui/UiButton.vue";
import UiModal from "@/components/ui/UiModal.vue";
import { oasApi } from "@/services/oas-api";
import { t } from "@/i18n";
import type { ScreenInfo } from "@/types/workbench";

const props = defineProps<{
  scriptName: string;
}>();

const info = ref<ScreenInfo | null>(null);
const loading = ref(false);
const capturing = ref(false);
const errorMessage = ref("");
const imageVersion = ref(1);
const zoomOpen = ref(false);

let requestSeq = 0;

const imageUrl = computed(() =>
  info.value?.hasImage
    ? oasApi.buildScreenImageUrl(props.scriptName, imageVersion.value)
    : ""
);

function mapScreenError(raw: string | null): string {
  const msg = (raw ?? "").trim();
  if (!msg) return t("Screen Error Server");
  const lower = msg.toLowerCase();
  if (lower.includes("timeout")) return t("Screen Error Timeout");
  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return t("Screen Error Server");
  }
  return msg;
}

async function refresh(): Promise<void> {
  const scriptName = props.scriptName.trim();
  if (!scriptName) return;
  const seq = ++requestSeq;
  loading.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.getScreenInfo(scriptName);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = mapScreenError(res.error);
      info.value = null;
      return;
    }
    info.value = res.data;
    if (res.data.hasImage) {
      imageVersion.value += 1;
    }
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

async function capture(): Promise<void> {
  const scriptName = props.scriptName.trim();
  if (!scriptName || capturing.value) return;
  const seq = ++requestSeq;
  capturing.value = true;
  errorMessage.value = "";
  try {
    const res = await oasApi.captureScreen(scriptName);
    if (seq !== requestSeq) return;
    if (!res.ok || !res.data) {
      errorMessage.value = mapScreenError(res.error);
      return;
    }
    info.value = res.data;
    imageVersion.value += 1;
  } finally {
    if (seq === requestSeq) {
      capturing.value = false;
    }
  }
}

function downloadImage(): void {
  if (!imageUrl.value) return;
  const link = document.createElement("a");
  link.href = imageUrl.value;
  link.download = `${props.scriptName}-screen.png`;
  link.target = "_blank";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

watch(
  () => props.scriptName,
  () => {
    info.value = null;
    errorMessage.value = "";
    void refresh();
  },
  { immediate: true }
);
</script>

<template>
  <div class="screen-panel">
    <div class="screen-toolbar">
      <div class="screen-toolbar__left">
        <UiButton
          variant="primary"
          size="sm"
          :loading="capturing"
          :disabled="loading"
          @click="capture"
        >
          <Camera :size="15" :stroke-width="1.8" />
          <span>{{ capturing ? t("Screen Capturing") : t("Screen Capture") }}</span>
        </UiButton>
        <UiButton
          variant="secondary"
          size="icon"
          :disabled="loading || capturing"
          :title="t('Income Refresh')"
          @click="refresh"
        >
          <RefreshCw :size="15" :stroke-width="1.8" />
        </UiButton>
      </div>
      <span class="screen-hint">{{ t("Screen Overwrite Hint") }}</span>
    </div>

    <div v-if="errorMessage" class="screen-error">
      <AlertCircle :size="16" :stroke-width="1.8" />
      <span>{{ errorMessage }}</span>
    </div>

    <div v-if="info?.capturedAt" class="screen-meta tabular-nums">
      <span>{{ t("Screen Captured At") }}: {{ info.capturedAt }}</span>
      <div v-if="imageUrl" class="screen-meta__actions">
        <UiButton variant="secondary" size="sm" @click="zoomOpen = true">
          <Maximize2 :size="13" :stroke-width="1.8" />
        </UiButton>
        <UiButton variant="secondary" size="sm" @click="downloadImage">
          <Download :size="13" :stroke-width="1.8" />
          <span>{{ t("Download Image") }}</span>
        </UiButton>
      </div>
    </div>

    <div v-if="loading && !info" class="screen-empty">
      {{ t("Screen Loading") }}...
    </div>

    <div v-else-if="!info || !info.hasImage" class="screen-empty">
      {{ t("Screen Empty") }}
    </div>

    <div v-else class="screen-preview" @click="zoomOpen = true">
      <img
        class="screen-preview__img"
        :src="imageUrl"
        :alt="`${scriptName} screen`"
      />
    </div>

    <UiModal
      :open="zoomOpen"
      :title="`${scriptName} · ${t('Screen')}`"
      :subtitle="info?.capturedAt"
      width="920px"
      @close="zoomOpen = false"
    >
      <img
        v-if="imageUrl"
        class="screen-zoom-img"
        :src="imageUrl"
        :alt="`${scriptName} screen`"
      />
    </UiModal>
  </div>
</template>

<style scoped>
.screen-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.screen-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.screen-toolbar__left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.screen-hint {
  color: var(--text-tertiary);
  font-size: 12.5px;
}

.screen-error {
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

.screen-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  color: var(--text-secondary);
  font-size: 12.5px;
}

.screen-meta__actions {
  display: flex;
  gap: 6px;
}

.screen-empty {
  padding: 48px 16px;
  text-align: center;
  color: var(--text-secondary);
  font-size: 13.5px;
  border: 1px dashed var(--border);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
}

.screen-preview {
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: #10131a;
  overflow: hidden;
  cursor: zoom-in;
}

.screen-preview__img {
  display: block;
  width: 100%;
  max-height: 520px;
  object-fit: contain;
}

.screen-zoom-img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--radius-sm);
}
</style>
