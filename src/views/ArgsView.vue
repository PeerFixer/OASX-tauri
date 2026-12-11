<script setup lang="ts">
import { computed } from "vue";
import UiCard from "@/components/ui/UiCard.vue";
import UiEmptyState from "@/components/ui/UiEmptyState.vue";
import UiButton from "@/components/ui/UiButton.vue";
import ArgFieldRow from "@/components/args/ArgFieldRow.vue";
import { useAppStore } from "@/stores/app";
import { useArgsStore } from "@/stores/args";
import { useNavStore } from "@/stores/nav";
import type { ArgumentItem } from "@/types/args";
import { t } from "@/i18n";

const appStore = useAppStore();
const argsStore = useArgsStore();
const navStore = useNavStore();

const singleColumn = computed(() => argsStore.groups.length <= 1);

function stepLabel(idx: number): string {
  const num = idx + 1;
  return num < 10 ? `0${num} · GROUP` : `${num} · GROUP`;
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
</script>

<template>
  <UiEmptyState
    v-if="argsStore.loading"
    mode="loading"
    :title="`Loading ${t(navStore.selectedMenu)}...`"
  />

  <UiEmptyState
    v-else-if="argsStore.error"
    mode="error"
    :title="t('Network Error')"
    :description="argsStore.error"
  >
    <template #actions>
      <UiButton variant="secondary" size="sm" @click="retryLoad">
        重试
      </UiButton>
    </template>
  </UiEmptyState>

  <UiEmptyState
    v-else-if="argsStore.groups.length === 0"
    mode="empty"
    :title="t('No Data')"
  />

  <div
    v-else
    class="ui-card-grid"
    :class="{ 'ui-card-grid--single': singleColumn }"
  >
    <UiCard
      v-for="(group, idx) in argsStore.groups"
      :key="group.groupName"
      :step="stepLabel(idx)"
      :title="t(group.groupName)"
    >
      <div class="arg-group-list">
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
</template>

<style scoped>
.arg-group-list {
  display: flex;
  flex-direction: column;
  container-type: inline-size;
}
</style>
