<script setup lang="ts">
import { computed, ref } from "vue";
import { Power, LogOut } from "lucide-vue-next";
import UiCard from "@/components/ui/UiCard.vue";
import UiSegmentedControl from "@/components/ui/UiSegmentedControl.vue";
import UiButton from "@/components/ui/UiButton.vue";
import UiModal from "@/components/ui/UiModal.vue";
import { oasApi } from "@/services/oas-api";
import { useAppStore } from "@/stores/app";
import { useNavStore } from "@/stores/nav";
import { t, type SupportedLocale } from "@/i18n";

const appStore = useAppStore();
const navStore = useNavStore();

const killModalOpen = ref(false);
const killing = ref(false);

const langOptions = computed(() => [
  { value: "zh-CN", label: t("zh-CN") },
  { value: "en-US", label: t("en-US") },
]);

async function handleLanguageChange(val: string): Promise<void> {
  await appStore.switchLocale(val === "en-US" ? "en-US" : ("zh-CN" as SupportedLocale));
}

async function handleConfirmKill(): Promise<void> {
  if (killing.value) return;
  killing.value = true;
  try {
    const ok = await oasApi.killServer();
    killModalOpen.value = false;
    if (ok) {
      appStore.pushToast(t("Kill server success"), undefined, "success");
      navStore.reset();
      appStore.logout();
    } else {
      appStore.pushToast(t("Kill server failure"), undefined, "error");
    }
  } finally {
    killing.value = false;
  }
}

function handleLogout(): void {
  navStore.reset();
  appStore.logout();
}
</script>

<template>
  <div class="ui-card-grid">
    <UiCard step="01 · PREFERENCES" :title="t('Appearance & Language')">
      <div class="settings-section">
        <div>
          <p class="settings-label">{{ t("Change Language") }}</p>
          <UiSegmentedControl
            :model-value="appStore.locale"
            :options="langOptions"
            :ariaLabel="t('Change Language')"
            @update:model-value="handleLanguageChange"
          />
        </div>

        <div class="ui-inline-panel">
          <p class="settings-sub-title">{{ t("Change Theme") }}</p>
          <p class="ui-note">{{ t("Light Cold Workbench") }}</p>
        </div>
      </div>
    </UiCard>

    <UiCard step="02 · SESSION" :title="t('Danger Zone')">
      <div class="settings-section">
        <div class="ui-inline-panel settings-action-row">
          <div>
            <p class="settings-sub-title">{{ t("Kill OAS server") }}</p>
            <p class="ui-note">{{ t("Are you sure kill OAS server") }}</p>
          </div>
          <UiButton variant="danger" @click="killModalOpen = true">
            <Power :size="16" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("Kill OAS server") }}</span>
          </UiButton>
        </div>

        <div class="ui-inline-panel settings-action-row">
          <div>
            <p class="settings-sub-title">{{ t("Log out") }}</p>
            <p class="ui-note">{{ appStore.address }}</p>
          </div>
          <UiButton variant="secondary" @click="handleLogout">
            <LogOut :size="16" :stroke-width="1.8" aria-hidden="true" />
            <span>{{ t("Log out") }}</span>
          </UiButton>
        </div>
      </div>
    </UiCard>

    <UiModal
      :open="killModalOpen"
      :title="t('Kill OAS server')"
      :subtitle="t('Are you sure kill OAS server')"
      @close="killModalOpen = false"
    >
      <p class="ui-note">{{ t("Are you sure kill OAS server") }}</p>
      <template #footer>
        <UiButton variant="secondary" @click="killModalOpen = false">
          {{ t("Cancel") }}
        </UiButton>
        <UiButton
          variant="danger-solid"
          :loading="killing"
          @click="handleConfirmKill"
        >
          {{ t("Confirm") }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<style scoped>
.settings-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.settings-label {
  margin: 0 0 10px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 600;
}

.settings-sub-title {
  margin: 0 0 4px;
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
}

.settings-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
</style>
