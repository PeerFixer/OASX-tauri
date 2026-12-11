import { reactive, ref } from "vue";
import zhCnBase from "./locales/zh-CN.json";
import enUsBase from "./locales/en-US.json";
import type { AdditionalTranslatePayload } from "@/types/api";
import { STORAGE_KEYS } from "@/constants/endpoints";
import { readStorage, writeStorage } from "@/services/storage";

export type SupportedLocale = "zh-CN" | "en-US";

const extraUiZh: Record<string, string> = {
  "Workbench": "工作台",
  "Connect Workbench": "连接工作台",
  "Local Server Deploy": "本地部署服务",
  "Server Address": "服务地址",
  "Username": "用户名",
  "Password": "密码",
  "Optional": "可选",
  "Current Instance": "当前实例",
  "Instances": "脚本实例",
  "Function Menu": "功能菜单",
  "Add Config": "新建配置",
  "Local Deploy": "本地部署",
  "One-click Start OAS": "一键启动 OAS",
  "Stop OAS": "停止服务",
  "Save Deploy Config": "保存配置",
  "Validate Path": "校验目录",
  "Running State": "运行状态",
  "Idle": "空闲",
  "Warning": "警告",
  "Updating": "更新中",
  "Start": "启动",
  "Stop": "停止",
  "Auto Scroll": "自动滚动",
  "Copy": "复制",
  "Clear": "清空",
  "Refresh": "刷新",
  "Retry": "重试",
  "OAS Status": "OAS 状态",
  "Open Folder": "打开所在目录",
  "No logs yet": "暂无日志输出",
  "No tasks": "当前无任务",
  "View Details": "查看详情",
  "Go to Download": "前往下载",
  "Back to Login": "返回登录",
  "Back to Workbench": "返回工作台",
  "Danger Zone": "危险操作",
  "Appearance & Language": "语言与偏好",
  "Light Cold Workbench": "浅色冷灰蓝工作台（首期默认）",
  "Saved": "已保存",
  "Saving...": "保存中...",
  "Connected": "已连接",
  "Reconnecting": "重连中",
  "Disconnected": "已断开",
  "Enabled": "开启",
  "Disabled": "关闭",
  "Loading README...": "正在加载说明文档...",
  "Checking update...": "正在检查更新状态...",
};

const extraUiEn: Record<string, string> = {
  "Workbench": "Workbench",
  "Connect Workbench": "Connect Workbench",
  "Local Server Deploy": "Local Server Deploy",
  "Server Address": "Server Address",
  "Username": "Username",
  "Password": "Password",
  "Optional": "Optional",
  "Current Instance": "Current Instance",
  "Instances": "Instances",
  "Function Menu": "Function Menu",
  "Add Config": "New Config",
  "Local Deploy": "Local Deploy",
  "One-click Start OAS": "Start OAS Server",
  "Stop OAS": "Stop Server",
  "Save Deploy Config": "Save Config",
  "Validate Path": "Validate",
  "Running State": "Scheduler State",
  "Idle": "Idle",
  "Warning": "Warning",
  "Updating": "Updating",
  "Start": "Start",
  "Stop": "Stop",
  "Auto Scroll": "Auto Scroll",
  "Copy": "Copy",
  "Clear": "Clear",
  "Refresh": "Refresh",
  "Retry": "Retry",
  "OAS Status": "OAS Status",
  "Open Folder": "Open Folder",
  "No logs yet": "No log lines yet",
  "No tasks": "No tasks",
  "View Details": "View Details",
  "Go to Download": "Go to Download",
  "Back to Login": "Back to Login",
  "Back to Workbench": "Back to Workbench",
  "Danger Zone": "Danger Zone",
  "Appearance & Language": "Language & Preferences",
  "Light Cold Workbench": "Light Cold Blue-Gray Workbench (v1 default)",
  "Saved": "Saved",
  "Saving...": "Saving...",
  "Connected": "Connected",
  "Reconnecting": "Reconnecting",
  "Disconnected": "Disconnected",
  "Enabled": "ON",
  "Disabled": "OFF",
  "Loading README...": "Loading README...",
  "Checking update...": "Checking repository status...",
};

export const currentLocale = ref<SupportedLocale>("zh-CN");

export const dictionaries = reactive<Record<SupportedLocale, Record<string, string>>>({
  "zh-CN": { ...(zhCnBase as Record<string, string>), ...extraUiZh },
  "en-US": { ...(enUsBase as Record<string, string>), ...extraUiEn },
});

export function t(key: string): string {
  const dict = dictionaries[currentLocale.value];
  if (key in dict) {
    return dict[key];
  }
  if (currentLocale.value === "en-US" && key in dictionaries["zh-CN"]) {
    return key;
  }
  return key;
}

export function getAllChineseDictionary(): Record<string, string> {
  return { ...dictionaries["zh-CN"] };
}

export function mergeAdditionalTranslate(
  payload: AdditionalTranslatePayload
): void {
  if (payload["zh-CN"]) {
    Object.assign(dictionaries["zh-CN"], payload["zh-CN"]);
  }
  if (payload["en-US"]) {
    Object.assign(dictionaries["en-US"], payload["en-US"]);
  }
}

export async function initI18n(): Promise<void> {
  const savedLocale = await readStorage<string>(STORAGE_KEYS.language, "zh-CN");
  currentLocale.value = savedLocale === "en-US" ? "en-US" : "zh-CN";
  document.documentElement.lang = currentLocale.value;

  const cachedAdditional = await readStorage<AdditionalTranslatePayload | null>(
    STORAGE_KEYS.additionalTranslate,
    null
  );
  if (cachedAdditional) {
    mergeAdditionalTranslate(cachedAdditional);
  }
}

export async function setLocale(locale: SupportedLocale): Promise<void> {
  currentLocale.value = locale;
  document.documentElement.lang = locale;
  await writeStorage(STORAGE_KEYS.language, locale);
}

export async function saveAdditionalTranslate(
  payload: AdditionalTranslatePayload
): Promise<void> {
  mergeAdditionalTranslate(payload);
  await writeStorage(STORAGE_KEYS.additionalTranslate, payload);
}
