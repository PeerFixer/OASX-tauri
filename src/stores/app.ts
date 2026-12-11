import { defineStore } from "pinia";
import { ref } from "vue";
import {
  APP_VERSION,
  DEFAULT_SERVER_ADDRESS,
  STORAGE_KEYS,
} from "@/constants/endpoints";
import {
  currentLocale,
  initI18n,
  setLocale,
  t,
  type SupportedLocale,
} from "@/i18n";
import { compareSemver, oasApi } from "@/services/oas-api";
import { readStorage, writeStorage } from "@/services/storage";
import type { GithubReleaseInfo } from "@/types/api";
import type { ToastItem } from "@/components/ui/UiToastHost.vue";

export type TopView = "login" | "server" | "main";

let nextToastId = 1;

export const useAppStore = defineStore("app", () => {
  const topView = ref<TopView>("login");
  const previousViewBeforeServer = ref<TopView>("login");
  const initialized = ref(false);
  const autoConnecting = ref(false);
  const connectError = ref<string | null>(null);

  const address = ref(DEFAULT_SERVER_ADDRESS);
  const username = ref("");
  const password = ref("");
  const locale = currentLocale;

  const toasts = ref<ToastItem[]>([]);
  const releaseNotice = ref<GithubReleaseInfo | null>(null);
  const releaseNoticeDismissed = ref(false);

  function pushToast(
    title: string,
    message?: string,
    tone: ToastItem["tone"] = "info",
    durationMs = 2600
  ): void {
    const id = nextToastId++;
    toasts.value.push({ id, title, message, tone });
    if (durationMs > 0) {
      globalThis.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
    }
  }

  function dismissToast(id: number): void {
    toasts.value = toasts.value.filter((item) => item.id !== id);
  }

  async function bootstrap(): Promise<boolean> {
    if (initialized.value) return topView.value === "main";
    await initI18n();

    const savedAddress = await readStorage<string>(STORAGE_KEYS.address, "");
    username.value = await readStorage<string>(STORAGE_KEYS.username, "");
    password.value = await readStorage<string>(STORAGE_KEYS.password, "");
    address.value = savedAddress || DEFAULT_SERVER_ADDRESS;
    initialized.value = true;

    if (savedAddress.trim().length > 0) {
      autoConnecting.value = true;
      const ok = await connect(savedAddress, username.value, password.value, true);
      autoConnecting.value = false;
      return ok;
    }
    return false;
  }

  async function connect(
    addr: string,
    user: string,
    pass: string,
    silentErrorToast = false
  ): Promise<boolean> {
    const cleanAddr = addr.trim();
    if (!cleanAddr) {
      connectError.value = t("Network Error");
      return false;
    }
    address.value = cleanAddr;
    username.value = user;
    password.value = pass;
    connectError.value = null;

    await writeStorage(STORAGE_KEYS.address, cleanAddr);
    await writeStorage(STORAGE_KEYS.username, user);
    await writeStorage(STORAGE_KEYS.password, pass);

    oasApi.setAddress(cleanAddr);
    const res = await oasApi.testAddress();
    if (res.ok && res.data) {
      topView.value = "main";
      void checkGithubRelease();
      return true;
    }

    const reason = res.error ?? t("Network Connect Timeout");
    connectError.value = `${t("Network Error")}: ${reason}`;
    if (!silentErrorToast) {
      pushToast(t("Network Error"), reason, "error");
    }
    return false;
  }

  async function checkGithubRelease(): Promise<void> {
    const release = await oasApi.getGithubRelease();
    if (release.version && compareSemver(APP_VERSION, release.version)) {
      releaseNotice.value = release;
      releaseNoticeDismissed.value = false;
    }
  }

  function dismissReleaseNotice(): void {
    releaseNoticeDismissed.value = true;
  }

  function openServerView(): void {
    if (topView.value !== "server") {
      previousViewBeforeServer.value = topView.value;
    }
    topView.value = "server";
  }

  function exitServerView(): void {
    topView.value = previousViewBeforeServer.value;
  }

  function logout(): void {
    topView.value = "login";
    connectError.value = null;
  }

  async function switchLocale(next: SupportedLocale): Promise<void> {
    await setLocale(next);
  }

  return {
    topView,
    previousViewBeforeServer,
    initialized,
    autoConnecting,
    connectError,
    address,
    username,
    password,
    locale,
    toasts,
    releaseNotice,
    releaseNoticeDismissed,
    pushToast,
    dismissToast,
    bootstrap,
    connect,
    checkGithubRelease,
    dismissReleaseNotice,
    openServerView,
    exitServerView,
    logout,
    switchLocale,
  };
});
