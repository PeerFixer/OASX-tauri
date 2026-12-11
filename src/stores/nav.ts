import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { getAllChineseDictionary, saveAdditionalTranslate, t } from "@/i18n";
import { oasApi } from "@/services/oas-api";
import type { MenuTreeMap } from "@/types/api";
import { useArgsStore } from "./args";
import { useScriptStore } from "./script";
import { useAppStore } from "./app";

export type MainPanelType =
  | "Home"
  | "Updater"
  | "Tool"
  | "Overview"
  | "Args"
  | "Settings";

export const useNavStore = defineStore("nav", () => {
  const navNameList = ref<string[]>(["Home"]);
  const selectedScript = ref("Home");
  const selectedMenu = ref("Home");
  const settingsActive = ref(false);
  const loadingMenu = ref(false);

  const homeMenuJson = ref<MenuTreeMap>({
    Home: [],
    Updater: [],
    Tool: [],
  });
  const scriptMenuJson = ref<MenuTreeMap>({});

  const isHomeContext = computed(() => selectedScript.value === "Home");

  const activeMenuTree = computed<MenuTreeMap>(() =>
    isHomeContext.value ? homeMenuJson.value : scriptMenuJson.value
  );

  const usableMenus = computed<Set<string>>(() => {
    const set = new Set<string>();
    const collect = (map: MenuTreeMap) => {
      for (const [key, children] of Object.entries(map)) {
        if (children.length > 0) {
          for (const child of children) set.add(child);
        } else {
          set.add(key);
        }
      }
    };
    collect(homeMenuJson.value);
    collect(scriptMenuJson.value);
    return set;
  });

  const activePanel = computed<MainPanelType>(() => {
    if (settingsActive.value) return "Settings";
    if (selectedScript.value === "Home") {
      if (selectedMenu.value === "Updater") return "Updater";
      if (selectedMenu.value === "Tool") return "Tool";
      return "Home";
    }
    if (selectedMenu.value === "Overview") return "Overview";
    return "Args";
  });

  async function initWorkbench(): Promise<void> {
    loadingMenu.value = true;
    try {
      // Upload zh-CN dictionary & merge remote additional translations
      await oasApi.putChineseTranslate(getAllChineseDictionary());
      const additional = await oasApi.getAdditionalTranslate();
      if (additional && (additional["zh-CN"] || additional["en-US"])) {
        await saveAdditionalTranslate(additional);
      }

      const [configs, homeMenu, scriptMenu] = await Promise.all([
        oasApi.getConfigList(),
        oasApi.getHomeMenu(),
        oasApi.getScriptMenu(),
      ]);

      navNameList.value = configs.length > 0 ? configs : ["Home"];
      homeMenuJson.value = homeMenu;
      scriptMenuJson.value = scriptMenu;
      selectedScript.value = "Home";
      selectedMenu.value = "Home";
      settingsActive.value = false;

      const scriptStore = useScriptStore();
      await scriptStore.initAllScripts();
    } finally {
      loadingMenu.value = false;
    }
  }

  function switchScript(name: string): void {
    if (!navNameList.value.includes(name)) return;
    settingsActive.value = false;
    if (name === selectedScript.value) return;

    selectedScript.value = name;
    if (name === "Home") {
      selectedMenu.value = "Home";
    } else {
      selectedMenu.value = "Overview";
      const scriptStore = useScriptStore();
      scriptStore.connectScript(name);
    }
  }

  async function switchContent(menuKey: string): Promise<void> {
    if (!usableMenus.value.has(menuKey)) return;
    settingsActive.value = false;
    selectedMenu.value = menuKey;

    if (["Home", "Overview", "Updater", "Tool"].includes(menuKey)) {
      return;
    }
    if (selectedScript.value === "Home") return;

    const argsStore = useArgsStore();
    await argsStore.loadGroups(selectedScript.value, menuKey);
  }

  function openSettings(): void {
    settingsActive.value = true;
  }

  async function addConfig(
    newName: string,
    templateName: string
  ): Promise<boolean> {
    const trimmed = newName.trim();
    if (!trimmed) return false;
    const updated = await oasApi.configCopy(trimmed, templateName);
    navNameList.value = updated;
    const scriptStore = useScriptStore();
    scriptStore.connectScript(trimmed);
    switchScript(trimmed);
    return true;
  }

  async function importConfig(
    newName: string,
    file: File
  ): Promise<{ ok: boolean; error: string | null; name?: string }> {
    const trimmed = newName.trim();
    if (!trimmed) {
      return { ok: false, error: t("Name cannot be empty") };
    }
    const res = await oasApi.importConfig(trimmed, file);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error ?? t("Config Import Failed") };
    }
    const updated = await oasApi.getConfigList();
    navNameList.value = updated.length > 0 ? updated : ["Home"];
    const targetName = res.data.name || trimmed;
    const scriptStore = useScriptStore();
    scriptStore.connectScript(targetName);
    if (navNameList.value.includes(targetName)) {
      switchScript(targetName);
    }
    return { ok: true, error: null, name: targetName };
  }

  function validateRename(oldName: string, newName: string): string | null {
    const trimmed = newName.trim();
    if (!trimmed) return t("Name cannot be empty");
    if (trimmed === "Home" || trimmed === "home") return t("Name cannot be Home");
    if (trimmed === oldName || navNameList.value.includes(trimmed)) {
      return t("Name already exists");
    }
    return null;
  }

  async function renameConfig(
    oldName: string,
    newName: string
  ): Promise<boolean> {
    const scriptStore = useScriptStore();
    const appStore = useAppStore();

    if (!scriptStore.canMutateConfig(oldName)) {
      appStore.pushToast(t("Tip"), t("Config update tip"), "error");
      return false;
    }
    const validationErr = validateRename(oldName, newName);
    if (validationErr) {
      appStore.pushToast(t("Tip"), validationErr, "error");
      return false;
    }

    const trimmed = newName.trim();
    scriptStore.disconnectScript(oldName);
    const ok = await oasApi.renameConfig(oldName, trimmed);
    if (!ok) {
      scriptStore.connectScript(oldName);
      return false;
    }

    const idx = navNameList.value.indexOf(oldName);
    if (idx !== -1) {
      navNameList.value[idx] = trimmed;
    }
    if (selectedScript.value === oldName) {
      selectedScript.value = trimmed;
      selectedMenu.value = "Overview";
    }
    scriptStore.removeScript(oldName);
    scriptStore.connectScript(trimmed);
    return true;
  }

  async function deleteConfig(name: string): Promise<boolean> {
    const scriptStore = useScriptStore();
    const appStore = useAppStore();

    if (!scriptStore.canMutateConfig(name)) {
      appStore.pushToast(t("Tip"), t("Config update tip"), "error");
      return false;
    }

    const idx = navNameList.value.indexOf(name);
    if (idx === -1) return false;

    scriptStore.disconnectScript(name);
    const ok = await oasApi.deleteConfig(name);
    if (!ok) {
      scriptStore.connectScript(name);
      return false;
    }

    navNameList.value.splice(idx, 1);
    scriptStore.removeScript(name);

    if (selectedScript.value === name) {
      const nextName =
        navNameList.value[idx] ??
        navNameList.value[idx - 1] ??
        "Home";
      switchScript(nextName);
    }
    return true;
  }

  function reset(): void {
    navNameList.value = ["Home"];
    selectedScript.value = "Home";
    selectedMenu.value = "Home";
    settingsActive.value = false;
    scriptMenuJson.value = {};
    useArgsStore().clear();
    useScriptStore().resetAll();
  }

  return {
    navNameList,
    selectedScript,
    selectedMenu,
    settingsActive,
    loadingMenu,
    homeMenuJson,
    scriptMenuJson,
    isHomeContext,
    activeMenuTree,
    usableMenus,
    activePanel,
    initWorkbench,
    switchScript,
    switchContent,
    openSettings,
    addConfig,
    importConfig,
    validateRename,
    renameConfig,
    deleteConfig,
    reset,
  };
});
