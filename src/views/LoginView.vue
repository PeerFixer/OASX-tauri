<script setup lang="ts">
import { ref, watch } from "vue";
import { Globe, User, Lock, Server, ArrowRight } from "lucide-vue-next";
import WindowTitlebar from "@/components/shell/WindowTitlebar.vue";
import UiCard from "@/components/ui/UiCard.vue";
import UiControl from "@/components/ui/UiControl.vue";
import UiButton from "@/components/ui/UiButton.vue";
import { useAppStore } from "@/stores/app";
import { useNavStore } from "@/stores/nav";
import { t } from "@/i18n";

const appStore = useAppStore();
const navStore = useNavStore();

const addressInput = ref(appStore.address);
const usernameInput = ref(appStore.username);
const passwordInput = ref(appStore.password);
const submitting = ref(false);

watch(
  () => appStore.address,
  (val) => {
    if (val) addressInput.value = val;
  }
);
watch(
  () => appStore.username,
  (val) => {
    usernameInput.value = val;
  }
);
watch(
  () => appStore.password,
  (val) => {
    passwordInput.value = val;
  }
);

async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  try {
    const ok = await appStore.connect(
      addressInput.value,
      usernameInput.value,
      passwordInput.value
    );
    if (ok) {
      await navStore.initWorkbench();
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="workbench-root">
    <WindowTitlebar :with-rail="false" :breadcrumb="`OASX / ${t('Login')}`" />
    <main class="login-canvas">
      <div class="login-container">
        <UiCard
          step="OASX · WORKBENCH"
          :title="t('Login')"
          :hint="t('Project Statement')"
        >
          <form class="login-form" @submit.prevent="handleSubmit">
            <UiControl
              v-model="addressInput"
              :label="t('Server Address')"
              placeholder="127.0.0.1:22288"
              autocomplete="url"
            >
              <template #prefix>
                <Globe :size="18" :stroke-width="1.8" aria-hidden="true" />
              </template>
            </UiControl>

            <UiControl
              v-model="usernameInput"
              :label="`${t('Username')} (${t('Optional')})`"
              autocomplete="username"
            >
              <template #prefix>
                <User :size="18" :stroke-width="1.8" aria-hidden="true" />
              </template>
            </UiControl>

            <UiControl
              v-model="passwordInput"
              :label="`${t('Password')} (${t('Optional')})`"
              type="password"
              autocomplete="current-password"
            >
              <template #prefix>
                <Lock :size="18" :stroke-width="1.8" aria-hidden="true" />
              </template>
            </UiControl>

            <div
              v-if="appStore.connectError"
              class="login-error"
              role="alert"
            >
              {{ appStore.connectError }}
            </div>

            <div class="login-actions">
              <UiButton
                variant="primary"
                type="submit"
                :loading="submitting || appStore.autoConnecting"
                class="login-actions__main"
              >
                <span>{{ t("Connect Workbench") }}</span>
                <ArrowRight :size="17" :stroke-width="1.8" aria-hidden="true" />
              </UiButton>

              <UiButton
                variant="secondary"
                type="button"
                @click="appStore.openServerView()"
              >
                <Server :size="17" :stroke-width="1.8" aria-hidden="true" />
                <span>{{ t("Local Server Deploy") }}</span>
              </UiButton>
            </div>
          </form>
        </UiCard>
      </div>
    </main>
  </div>
</template>

<style scoped>
.login-canvas {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  place-items: center;
  padding: 24px 20px 44px;
  background: var(--canvas);
}

.login-container {
  width: min(100%, 468px);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.login-error {
  padding: 12px 14px;
  border: 1px solid rgb(196 91 85 / 38%);
  border-radius: var(--radius-control);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13.5px;
  line-height: 1.5;
}

.login-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 6px;
}

.login-actions__main {
  min-height: 46px;
  font-size: 15px;
}
</style>
