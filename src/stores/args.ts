import { defineStore } from "pinia";
import { ref } from "vue";
import { oasApi } from "@/services/oas-api";
import { wsManager } from "@/services/ws-manager";
import type { ArgumentGroup, ArgumentItem } from "@/types/args";

export const useArgsStore = defineStore("args", () => {
  const currentConfig = ref("");
  const currentTask = ref("");
  const groups = ref<ArgumentGroup[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const savingKey = ref<string | null>(null);

  async function loadGroups(config: string, task: string): Promise<void> {
    currentConfig.value = config;
    currentTask.value = task;
    loading.value = true;
    error.value = null;
    groups.value = [];

    try {
      const data = await oasApi.getScriptTaskArgs(config, task);
      const parsed: ArgumentGroup[] = Object.entries(data).map(
        ([groupName, list]) => ({
          groupName,
          members: Array.isArray(list)
            ? list.map((item) => ({
                name: String(item.name ?? ""),
                value: item.value,
                type: String(item.type ?? "string"),
                description: item.description ?? null,
                enumEnum: Array.isArray(item.enumEnum)
                  ? item.enumEnum.map(String)
                  : [],
                minimum: item.minimum ?? null,
                maximum: item.maximum ?? null,
                defaultValue: item.defaultValue,
              }))
            : [],
        })
      );
      groups.value = parsed;
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
    } finally {
      loading.value = false;
    }
  }

  async function updateArgument(
    groupName: string,
    item: ArgumentItem,
    submitType: string,
    newValue: string | number | boolean
  ): Promise<boolean> {
    if (!currentConfig.value || !currentTask.value) return false;
    const key = `${groupName}:${item.name}`;
    savingKey.value = key;
    item.value = newValue;
    try {
      const ok = await oasApi.putScriptArg(
        currentConfig.value,
        currentTask.value,
        groupName,
        item.name,
        submitType,
        newValue
      );
      if (ok && groupName === "scheduler") {
        wsManager.send(currentConfig.value, "get_schedule");
      }
      return ok;
    } finally {
      if (savingKey.value === key) {
        savingKey.value = null;
      }
    }
  }

  function clear(): void {
    currentConfig.value = "";
    currentTask.value = "";
    groups.value = [];
    error.value = null;
    loading.value = false;
  }

  return {
    currentConfig,
    currentTask,
    groups,
    loading,
    error,
    savingKey,
    loadGroups,
    updateArgument,
    clear,
  };
});
