<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { EditorState } from "@codemirror/state";
import { EditorView, basicSetup } from "codemirror";
import { yaml } from "@codemirror/lang-yaml";
import {
  ArrowLeft,
  FolderOpen,
  Save,
  Play,
  Square,
  CheckCircle2,
  AlertCircle,
} from "lucide-vue-next";
import WindowTitlebar from "@/components/shell/WindowTitlebar.vue";
import UiPageHeader from "@/components/ui/UiPageHeader.vue";
import UiCard from "@/components/ui/UiCard.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiBadge from "@/components/ui/UiBadge.vue";
import UiDataRow from "@/components/ui/UiDataRow.vue";
import LogPanel from "@/components/log/LogPanel.vue";
import { useAppStore } from "@/stores/app";
import { useServerStore } from "@/stores/server";
import { pickDirectory } from "@/services/tauri-bridge";
import { t } from "@/i18n";

const appStore = useAppStore();
const serverStore = useServerStore();

const editorHostRef = ref<HTMLElement | null>(null);
let editorView: EditorView | null = null;
const editorDraft = ref("");
const dirty = ref(false);
const pathDraft = ref("");

watch(
  () => serverStore.rootPath,
  (val) => {
    pathDraft.value = val;
  },
  { immediate: true }
);

async function applyManualPath(): Promise<void> {
  if (pathDraft.value.trim() !== serverStore.rootPath) {
    await serverStore.setRootPath(pathDraft.value.trim());
  } else {
    await serverStore.refreshValidationAndYaml();
  }
}

function mountEditor(initialDoc: string): void {
  if (!editorHostRef.value) return;
  if (editorView) {
    editorView.destroy();
    editorView = null;
  }

  const state = EditorState.create({
    doc: initialDoc,
    extensions: [
      basicSetup,
      yaml(),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          editorDraft.value = update.state.doc.toString();
          dirty.value = editorDraft.value !== serverStore.deployYaml;
        }
      }),
    ],
  });

  editorView = new EditorView({
    state,
    parent: editorHostRef.value,
  });
  editorDraft.value = initialDoc;
  dirty.value = false;
}

watch(
  () => serverStore.deployYaml,
  (nextDoc) => {
    if (!editorView) {
      mountEditor(nextDoc);
      return;
    }
    const current = editorView.state.doc.toString();
    if (current !== nextDoc) {
      editorView.dispatch({
        changes: { from: 0, to: current.length, insert: nextDoc },
      });
      editorDraft.value = nextDoc;
      dirty.value = false;
    }
  }
);

async function handlePickFolder(): Promise<void> {
  const picked = await pickDirectory(t("Select root path server"));
  if (picked) {
    await serverStore.setRootPath(picked);
  }
}

async function handleSaveDeploy(): Promise<void> {
  const ok = await serverStore.saveDeploy(editorDraft.value);
  if (ok) {
    dirty.value = false;
    appStore.pushToast(t("Saved"), "config/deploy.yaml", "success");
  } else {
    appStore.pushToast(
      t("Network Error"),
      serverStore.deployError ?? "Failed to save deploy.yaml",
      "error"
    );
  }
}

async function handleStart(): Promise<void> {
  if (dirty.value) {
    await handleSaveDeploy();
  }
  const ok = await serverStore.startServer();
  if (!ok) {
    appStore.pushToast(
      t("Tip"),
      serverStore.validation.error ?? t("Root path incorrect"),
      "error"
    );
  }
}

async function handleStop(): Promise<void> {
  await serverStore.stopServer();
  appStore.pushToast(t("Tip"), t("Stop OAS"), "info");
}

function handleCopied(): void {
  appStore.pushToast(t("Tip"), t("Copy success"), "success");
}

onMounted(async () => {
  await serverStore.init();
  mountEditor(serverStore.deployYaml);
});

onUnmounted(() => {
  editorView?.destroy();
  editorView = null;
});
</script>

<template>
  <div class="workbench-root">
    <WindowTitlebar :with-rail="false" breadcrumb="OASX / Server" />
    <main class="server-workspace">
      <div class="server-content">
        <div class="server-topbar">
          <UiButton variant="secondary" size="sm" @click="appStore.exitServerView()">
            <ArrowLeft :size="16" :stroke-width="1.8" aria-hidden="true" />
            <span>
              {{
                appStore.previousViewBeforeServer === "main"
                  ? t("Back to Workbench")
                  : t("Back to Login")
              }}
            </span>
          </UiButton>
        </div>

        <UiPageHeader
          :title="t('Local Server Deploy')"
          :tag="serverStore.running ? serverStore.phase.toUpperCase() : 'LOCAL'"
          :description="t('Service root path help')"
        />

        <div class="ui-card-grid server-grid">
          <div class="ui-stack">
            <UiCard step="01 · OAS PATH" :title="t('Service root path')">
              <template #head-extra>
                <UiBadge :tone="serverStore.validation.valid ? 'accent' : 'danger'">
                  {{
                    serverStore.validation.valid
                      ? t("Root path incorrect help")
                      : t("Root path incorrect")
                  }}
                </UiBadge>
              </template>

              <div class="server-path-row">
                <div class="server-path-display">
                  <CheckCircle2
                    v-if="serverStore.validation.valid"
                    class="server-path-icon server-path-icon--ok"
                    :size="18"
                    :stroke-width="1.8"
                  />
                  <AlertCircle
                    v-else
                    class="server-path-icon server-path-icon--err"
                    :size="18"
                    :stroke-width="1.8"
                  />
                  <input
                    v-model="pathDraft"
                    class="server-path-input"
                    type="text"
                    :placeholder="t('Select root path server')"
                    :aria-label="t('Service root path')"
                    @keydown.enter="applyManualPath"
                    @blur="applyManualPath"
                  />
                </div>
                <UiButton variant="secondary" @click="handlePickFolder">
                  <FolderOpen :size="17" :stroke-width="1.8" aria-hidden="true" />
                  <span>{{ t("Select root path server") }}</span>
                </UiButton>
              </div>

              <div
                v-if="serverStore.validation.error"
                class="server-error-box"
                role="alert"
              >
                {{ serverStore.validation.error }}
              </div>

              <dl
                v-if="serverStore.validation.valid"
                class="server-meta-list"
              >
                <UiDataRow
                  label="Python"
                  :value="serverStore.validation.python || '—'"
                  mono
                />
                <UiDataRow
                  label="Git"
                  :value="serverStore.validation.git || '—'"
                  mono
                />
                <UiDataRow
                  v-if="serverStore.validation.adb"
                  label="ADB"
                  :value="serverStore.validation.adb"
                  mono
                />
              </dl>
            </UiCard>

            <UiCard step="02 · CONFIG" :title="t('Setup deploy')">
              <template #head-extra>
                <UiButton
                  variant="secondary"
                  size="sm"
                  :disabled="!serverStore.rootPath || Boolean(serverStore.deployError)"
                  :loading="serverStore.savingDeploy"
                  @click="handleSaveDeploy"
                >
                  <Save :size="15" :stroke-width="1.8" aria-hidden="true" />
                  <span>{{ t("Save Deploy Config") }}</span>
                </UiButton>
              </template>

              <p v-if="serverStore.deployError" class="ui-note">
                {{ serverStore.deployError }}
              </p>
              <div ref="editorHostRef" class="oas-cm-host server-cm-box" />
            </UiCard>
          </div>

          <LogPanel
            step="03 · RUNTIME"
            :title="t('Setup log')"
            :buffer="serverStore.logBuffer"
            min-height="600px"
            @copied="handleCopied"
          >
            <template #head-extra>
              <UiButton
                v-if="serverStore.running"
                variant="danger-solid"
                size="sm"
                @click="handleStop"
              >
                <Square :size="14" :stroke-width="1.8" aria-hidden="true" />
                <span>{{ t("Stop OAS") }}</span>
              </UiButton>
              <UiButton
                v-else
                variant="primary"
                size="sm"
                :disabled="!serverStore.validation.valid"
                @click="handleStart"
              >
                <Play :size="15" :stroke-width="1.8" aria-hidden="true" />
                <span>{{ t("One-click Start OAS") }}</span>
              </UiButton>
            </template>
          </LogPanel>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.server-workspace {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px 34px 44px;
  background: var(--canvas);
}

.server-content {
  width: min(100%, var(--content-max));
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.server-topbar {
  display: flex;
  align-items: center;
}

.server-path-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.server-path-display {
  flex: 1;
  min-width: 220px;
  min-height: 46px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--surface-soft);
  overflow: hidden;
}

.server-path-icon {
  flex: 0 0 auto;
}

.server-path-icon--ok {
  color: var(--accent);
}

.server-path-icon--err {
  color: var(--danger);
}

.server-path-input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 13px;
}

.server-path-input:focus-visible {
  box-shadow: none;
}

.server-error-box {
  margin-top: 12px;
  padding: 10px 14px;
  border: 1px solid rgb(196 91 85 / 35%);
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.server-meta-list {
  margin: 16px 0 0;
  border-top: 1px solid var(--border-subtle);
}

.server-cm-box {
  height: 360px;
  margin-top: 8px;
}

@media (max-width: 680px) {
  .server-workspace {
    padding: 16px 16px 32px;
  }
}
</style>
