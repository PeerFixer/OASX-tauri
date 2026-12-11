import {
  DEFAULT_SERVER_ADDRESS,
  GITHUB_CACHE_TTL_MS,
  GITHUB_README_API_URL,
  GITHUB_RELEASE_API_URL,
  STORAGE_KEYS,
} from "@/constants/endpoints";
import FALLBACK_README_MD from "../../README.md?raw";
import type {
  AdditionalTranslatePayload,
  DiagnosticExportResult,
  GithubReleaseInfo,
  MenuTreeMap,
  UpdateInfoModel,
} from "@/types/api";
import type { ArgumentItem } from "@/types/args";
import type {
  IncomeDateList,
  IncomeDay,
  IncomeDeleteResult,
  IncomeHistory,
  IncomeHistoryRecord,
  IncomeItem,
} from "@/types/income";
import type {
  ScriptStatisticsDateList,
  ScriptStatisticsDay,
  ScriptTaskRunRecord,
  ScriptTaskStats,
} from "@/types/stats";
import type {
  ConfigImportResult,
  ErrorLogDetail,
  ErrorLogListResponse,
  ScreenInfo,
  ScrollAccount,
  ScrollInfo,
  ScrollProgress,
  ScrollResult,
  TaskImportResult,
} from "@/types/workbench";
import {
  httpRequest,
  normalizeBaseAddress,
  readCachedValue,
  writeCachedValue,
  type ApiResult,
} from "./http";

export function decodeBase64Utf8(encoded: string): string {
  const clean = encoded.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export function cleanGithubReadmeMarkdown(raw: string): string {
  let content = raw;
  // Remove legacy badge divs and centered HTML wrappers matching OASX home_model.dart
  content = content.replace(
    /<div>\s*<img\s+alt="python"[^>]*>\s*<\/div>/gi,
    ""
  );
  content = content.replace(
    /<div>\s*<img\s+alt="platform"[^>]*>\s*<\/div>/gi,
    ""
  );
  content = content.replace(
    /<div>\s*<img\s+alt="license"[\s\S]*?<\/div>/gi,
    ""
  );
  content = content.replace(/<br\s*\/?>/gi, "");
  content = content.replace(/<div\s+align="center">/gi, "");
  content = content.replace(/<\/div>/gi, "");
  return content.trim();
}

export function compareSemver(current: string, latest: string): boolean {
  const parse = (v: string): number[] =>
    v
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) ? n : 0;
      });
  const cur = parse(current);
  const next = parse(latest);
  const len = Math.max(cur.length, next.length, 3);
  for (let i = 0; i < len; i++) {
    const a = cur[i] ?? 0;
    const b = next[i] ?? 0;
    if (b > a) return true;
    if (b < a) return false;
  }
  return false;
}

export class OasApiClient {
  private address: string = DEFAULT_SERVER_ADDRESS;

  getAddress(): string {
    return this.address;
  }

  getBaseUrl(): string {
    return `http://${this.address}`;
  }

  setAddress(rawAddress: string): void {
    this.address = normalizeBaseAddress(rawAddress) || DEFAULT_SERVER_ADDRESS;
  }

  async testAddress(): Promise<ApiResult<boolean>> {
    const res = await httpRequest<string>(this.getBaseUrl(), "/test");
    if (res.ok && res.data === "success") {
      return { ok: true, data: true, error: null, status: res.status };
    }
    return {
      ok: false,
      data: false,
      error: res.error ?? "Unexpected response from /test",
      status: res.status,
    };
  }

  async killServer(): Promise<boolean> {
    const res = await httpRequest<string>(
      this.getBaseUrl(),
      "/home/kill_server"
    );
    return res.ok && res.data === "success";
  }

  async notifyTest(
    setting: string,
    title: string,
    content: string
  ): Promise<{ success: boolean; detail: string }> {
    const res = await httpRequest<boolean | string>(
      this.getBaseUrl(),
      "/home/notify_test",
      {
        method: "POST",
        query: { setting, title, content },
      }
    );
    if (res.ok && res.data === true) {
      return { success: true, detail: "" };
    }
    return {
      success: false,
      detail: String(res.data ?? res.error ?? "Failed"),
    };
  }

  async exportDiagnostic(
    configName = ""
  ): Promise<DiagnosticExportResult | null> {
    const res = await httpRequest<DiagnosticExportResult>(
      this.getBaseUrl(),
      "/home/export_diagnostic",
      {
        query: { config_name: configName },
        timeoutMs: 15000,
      }
    );
    return res.ok ? res.data : null;
  }

  async getUpdateInfo(): Promise<ApiResult<UpdateInfoModel | null>> {
    return httpRequest<UpdateInfoModel | null>(
      this.getBaseUrl(),
      "/home/update_info",
      { timeoutMs: 10000 }
    );
  }

  async executeUpdate(): Promise<ApiResult<string>> {
    return httpRequest<string>(this.getBaseUrl(), "/home/execute_update", {
      timeoutMs: 20000,
    });
  }

  async putChineseTranslate(dict: Record<string, string>): Promise<boolean> {
    const res = await httpRequest<boolean>(
      this.getBaseUrl(),
      "/home/chinese_translate",
      {
        method: "PUT",
        body: dict,
      }
    );
    return res.ok && res.data === true;
  }

  async getAdditionalTranslate(): Promise<AdditionalTranslatePayload> {
    const res = await httpRequest<AdditionalTranslatePayload>(
      this.getBaseUrl(),
      "/home/additional_translate"
    );
    return res.ok && res.data ? res.data : {};
  }

  async getHomeMenu(): Promise<MenuTreeMap> {
    const res = await httpRequest<MenuTreeMap>(
      this.getBaseUrl(),
      "/home/home_menu"
    );
    return res.ok && res.data
      ? res.data
      : { Home: [], Updater: [], Tool: [] };
  }

  async getScriptMenu(): Promise<MenuTreeMap> {
    const res = await httpRequest<MenuTreeMap>(
      this.getBaseUrl(),
      "/script_menu"
    );
    return res.ok && res.data ? res.data : {};
  }

  async getScriptList(): Promise<string[]> {
    const res = await httpRequest<string[]>(this.getBaseUrl(), "/config_list");
    return res.ok && Array.isArray(res.data) ? res.data : [];
  }

  async getConfigList(): Promise<string[]> {
    const scripts = await this.getScriptList();
    return ["Home", ...scripts];
  }

  async getNewConfigName(): Promise<string> {
    const res = await httpRequest<string>(
      this.getBaseUrl(),
      "/config_new_name"
    );
    return res.ok && typeof res.data === "string" ? res.data : "";
  }

  async configCopy(file: string, template: string): Promise<string[]> {
    const res = await httpRequest<string[]>(
      this.getBaseUrl(),
      "/config_copy",
      {
        method: "POST",
        query: { file, template },
      }
    );
    const list = res.ok && Array.isArray(res.data) ? res.data : [];
    return ["Home", ...list];
  }

  async getConfigAll(): Promise<string[]> {
    const res = await httpRequest<string[]>(this.getBaseUrl(), "/config_all");
    return res.ok && Array.isArray(res.data) && res.data.length > 0
      ? res.data
      : ["template"];
  }

  async deleteConfig(name: string): Promise<boolean> {
    const res = await httpRequest<boolean>(this.getBaseUrl(), "/config", {
      method: "DELETE",
      query: { name },
    });
    return res.ok && res.data === true;
  }

  async renameConfig(oldName: string, newName: string): Promise<boolean> {
    const res = await httpRequest<boolean>(this.getBaseUrl(), "/config", {
      method: "PUT",
      query: { old_name: oldName, new_name: newName },
    });
    return res.ok && res.data === true;
  }

  async getScriptTaskArgs(
    scriptName: string,
    taskName: string
  ): Promise<Record<string, ArgumentItem[]>> {
    const res = await httpRequest<Record<string, ArgumentItem[]>>(
      this.getBaseUrl(),
      `/${encodeURIComponent(scriptName)}/${encodeURIComponent(taskName)}/args`
    );
    return res.ok && res.data && typeof res.data === "object" ? res.data : {};
  }

  async putScriptArg(
    scriptName: string,
    taskName: string,
    groupName: string,
    argumentName: string,
    type: string,
    value: string | number | boolean
  ): Promise<boolean> {
    const res = await httpRequest<boolean>(
      this.getBaseUrl(),
      `/${encodeURIComponent(scriptName)}/${encodeURIComponent(taskName)}/${encodeURIComponent(groupName)}/${encodeURIComponent(argumentName)}/value`,
      {
        method: "PUT",
        query: { types: type, value },
      }
    );
    return res.ok && res.data === true;
  }

  async syncScriptTaskNextRun(
    scriptName: string,
    taskName: string,
    targetDt = ""
  ): Promise<boolean> {
    const res = await httpRequest<boolean>(
      this.getBaseUrl(),
      `/${encodeURIComponent(scriptName)}/${encodeURIComponent(taskName)}/sync_next_run`,
      {
        method: "PUT",
        query: { target_dt: targetDt },
      }
    );
    return res.ok && res.data === true;
  }

  // -------------------- Income Dashboard (/income) --------------------

  async getIncomeDates(scriptName: string): Promise<ApiResult<IncomeDateList>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/income/${encodeURIComponent(scriptName)}/dates`
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid income dates response", status: res.status };
    }
    const rawDates = Array.isArray(res.data.dates) ? res.data.dates : [];
    return {
      ok: true,
      data: {
        scriptName: String(res.data.script_name ?? scriptName),
        dates: rawDates.map((d) => String(d).trim()).filter(Boolean),
      },
      error: null,
      status: res.status,
    };
  }

  async getIncomeDay(
    scriptName: string,
    dateKey: string
  ): Promise<ApiResult<IncomeDay>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/income/${encodeURIComponent(scriptName)}`,
      { query: { date: dateKey } }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid income day response", status: res.status };
    }
    const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
    const items: IncomeItem[] = rawItems
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((item) => ({
        name: String(item.name ?? ""),
        value: Number(item.value ?? -1),
        delta: item.delta === null || item.delta === undefined ? null : Number(item.delta),
      }));
    return {
      ok: true,
      data: {
        scriptName: String(res.data.script_name ?? scriptName),
        dateKey: String(res.data.date ?? dateKey),
        collectedAt: String(res.data.collected_at ?? ""),
        baselineDate: String(res.data.baseline_date ?? ""),
        items,
      },
      error: null,
      status: res.status,
    };
  }

  async getIncomeHistory(
    scriptName: string,
    days: number
  ): Promise<ApiResult<IncomeHistory>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/income/${encodeURIComponent(scriptName)}/history`,
      { query: { days } }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid income history response", status: res.status };
    }
    const rawRecords = Array.isArray(res.data.records) ? res.data.records : [];
    const records: IncomeHistoryRecord[] = rawRecords
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((rec) => {
        const rawVals =
          typeof rec.values === "object" && rec.values !== null
            ? (rec.values as Record<string, unknown>)
            : {};
        const values: Record<string, number> = {};
        for (const [k, v] of Object.entries(rawVals)) {
          values[k] = Number(v ?? -1);
        }
        return {
          dateKey: String(rec.date ?? ""),
          values,
        };
      });
    return {
      ok: true,
      data: {
        scriptName: String(res.data.script_name ?? scriptName),
        days: Number(res.data.days ?? days),
        start: String(res.data.start ?? ""),
        end: String(res.data.end ?? ""),
        records,
      },
      error: null,
      status: res.status,
    };
  }

  async deleteIncomeDate(
    scriptName: string,
    dateKey: string
  ): Promise<ApiResult<IncomeDeleteResult>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/income/${encodeURIComponent(scriptName)}/${encodeURIComponent(dateKey)}`,
      { method: "DELETE" }
    );
    return parseIncomeDeleteResult(res, scriptName);
  }

  async deleteIncomeDates(
    scriptName: string,
    dateKeys: string[]
  ): Promise<ApiResult<IncomeDeleteResult>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/income/${encodeURIComponent(scriptName)}`,
      { method: "DELETE", query: { dates: dateKeys.join(",") } }
    );
    return parseIncomeDeleteResult(res, scriptName);
  }

  async deleteAllIncomeDates(
    scriptName: string
  ): Promise<ApiResult<IncomeDeleteResult>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/income/${encodeURIComponent(scriptName)}`,
      { method: "DELETE" }
    );
    return parseIncomeDeleteResult(res, scriptName);
  }

  // -------------------- Script Statistics (/stats) --------------------

  async getStatsDates(
    scriptName: string
  ): Promise<ApiResult<ScriptStatisticsDateList>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/stats/${encodeURIComponent(scriptName)}/dates`
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid stats dates response", status: res.status };
    }
    const rawDates = Array.isArray(res.data.dates) ? res.data.dates : [];
    return {
      ok: true,
      data: {
        scriptName: String(res.data.script_name ?? scriptName),
        dates: rawDates.map((d) => String(d).trim()).filter(Boolean),
      },
      error: null,
      status: res.status,
    };
  }

  async getStatsDay(
    scriptName: string,
    dateKey: string
  ): Promise<ApiResult<ScriptStatisticsDay>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/stats/${encodeURIComponent(scriptName)}`,
      { query: { date: dateKey }, timeoutMs: 12000 }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid stats day response", status: res.status };
    }
    return {
      ok: true,
      data: parseStatsDay(res.data, scriptName, dateKey),
      error: null,
      status: res.status,
    };
  }

  buildStatsStreamUrl(scriptName: string, dateKey: string): string {
    return `${this.getBaseUrl()}/stats/${encodeURIComponent(scriptName)}/stream?date=${encodeURIComponent(dateKey)}`;
  }

  // -------------------- Emulator Screen Capture (/screen) --------------------

  async getScreenInfo(scriptName: string): Promise<ApiResult<ScreenInfo>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/screen/${encodeURIComponent(scriptName)}`
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid screen info response", status: res.status };
    }
    return {
      ok: true,
      data: {
        scriptName: String(res.data.script_name ?? scriptName),
        hasImage: res.data.has_image === true,
        capturedAt: String(res.data.captured_at ?? ""),
      },
      error: null,
      status: res.status,
    };
  }

  async captureScreen(scriptName: string): Promise<ApiResult<ScreenInfo>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/screen/${encodeURIComponent(scriptName)}/capture`,
      { method: "POST", timeoutMs: 20000 }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Screen capture failed", status: res.status };
    }
    return {
      ok: true,
      data: {
        scriptName: String(res.data.script_name ?? scriptName),
        hasImage: res.data.has_image === true,
        capturedAt: String(res.data.captured_at ?? ""),
      },
      error: null,
      status: res.status,
    };
  }

  buildScreenImageUrl(scriptName: string, version?: number): string {
    const base = `${this.getBaseUrl()}/screen/${encodeURIComponent(scriptName)}/image`;
    return version !== undefined ? `${base}?v=${version}` : base;
  }

  // -------------------- Scrolls Query (/scrolls) --------------------

  async getScrollInfo(scriptName: string): Promise<ApiResult<ScrollInfo>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/scrolls/${encodeURIComponent(scriptName)}`
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Invalid scrolls info response", status: res.status };
    }
    return { ok: true, data: parseScrollInfo(res.data, scriptName), error: null, status: res.status };
  }

  async importScrollAccounts(scriptName: string): Promise<ApiResult<ScrollInfo>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/scrolls/${encodeURIComponent(scriptName)}/accounts/import`,
      { method: "POST", timeoutMs: 20000 }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Account import failed", status: res.status };
    }
    const parsed = parseScrollInfo(res.data, scriptName);
    if (parsed.accounts.length > 0) {
      parsed.message = "";
    }
    return { ok: true, data: parsed, error: null, status: res.status };
  }

  async selectScrollAccount(
    scriptName: string,
    accountId: string
  ): Promise<ApiResult<ScrollInfo>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/scrolls/${encodeURIComponent(scriptName)}/account`,
      { method: "PUT", body: { account_id: accountId } }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Account selection failed", status: res.status };
    }
    return { ok: true, data: parseScrollInfo(res.data, scriptName), error: null, status: res.status };
  }

  async queryScrolls(scriptName: string): Promise<ApiResult<ScrollInfo>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/scrolls/${encodeURIComponent(scriptName)}/query`,
      { method: "POST", timeoutMs: 70000 }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Scrolls query failed", status: res.status };
    }
    return { ok: true, data: parseScrollInfo(res.data, scriptName), error: null, status: res.status };
  }

  // -------------------- Error Logs (/logs/errors) --------------------

  async getErrorLogs(params: {
    scriptName?: string;
    date?: string;
    limit?: number;
    cursor?: string;
  } = {}): Promise<ApiResult<ErrorLogListResponse>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      "/logs/errors",
      {
        query: {
          limit: params.limit ?? 50,
          script_name: params.scriptName || undefined,
          date: params.date || undefined,
          cursor: params.cursor || undefined,
        },
        headers: { "Cache-Control": "no-cache" },
      }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Failed to load error logs", status: res.status };
    }
    const rawItems = Array.isArray(res.data.items) ? res.data.items : [];
    return {
      ok: true,
      data: {
        date: res.data.date ? String(res.data.date) : null,
        scriptName: res.data.script_name ? String(res.data.script_name) : null,
        nextCursor: res.data.next_cursor ? String(res.data.next_cursor) : null,
        hasMore: res.data.has_more === true,
        items: rawItems
          .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
          .map((item) => ({
            id: String(item.id ?? ""),
            directory: String(item.directory ?? ""),
            scriptName: item.script_name ? String(item.script_name) : null,
            timestampMs: Number(item.timestamp_ms ?? 0),
            time: String(item.time ?? ""),
            legacy: item.legacy === true,
            logSize: Number(item.log_size ?? 0),
            imageCount: Number(item.image_count ?? 0),
          })),
      },
      error: null,
      status: res.status,
    };
  }

  async getErrorLogDetail(
    errorId: string,
    logLimitBytes = 262144
  ): Promise<ApiResult<ErrorLogDetail>> {
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      `/logs/errors/${encodeURIComponent(errorId)}`,
      {
        query: { log_limit_bytes: logLimitBytes },
        headers: { "Cache-Control": "no-cache" },
      }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Failed to load error detail", status: res.status };
    }
    const rawLog =
      typeof res.data.log === "object" && res.data.log !== null
        ? (res.data.log as Record<string, unknown>)
        : null;
    const rawImages = Array.isArray(res.data.images) ? res.data.images : [];
    return {
      ok: true,
      data: {
        id: String(res.data.id ?? errorId),
        directory: String(res.data.directory ?? ""),
        scriptName: res.data.script_name ? String(res.data.script_name) : null,
        timestampMs: Number(res.data.timestamp_ms ?? 0),
        time: String(res.data.time ?? ""),
        log: rawLog
          ? {
              fileName: String(rawLog.file_name ?? "log.txt"),
              content: String(rawLog.content ?? ""),
              size: Number(rawLog.size ?? 0),
              limitBytes: Number(rawLog.limit_bytes ?? logLimitBytes),
              truncated: rawLog.truncated === true,
            }
          : null,
        images: rawImages
          .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
          .map((img) => ({
            name: String(img.name ?? ""),
            size: Number(img.size ?? 0),
            modifiedTime: String(img.modified_time ?? ""),
          })),
      },
      error: null,
      status: res.status,
    };
  }

  buildErrorImageUrl(errorId: string, imageName: string): string {
    return `${this.getBaseUrl()}/logs/errors/${encodeURIComponent(errorId)}/images/${encodeURIComponent(imageName)}`;
  }

  // -------------------- Config & Task JSON Transfer (/config/*) --------------------

  async importConfig(
    name: string,
    file: File
  ): Promise<ApiResult<ConfigImportResult>> {
    const formData = new FormData();
    formData.append("name", name.trim());
    formData.append("file", file, file.name);
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      "/config/import",
      { method: "POST", formData, timeoutMs: 15000 }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Config import failed", status: res.status };
    }
    return {
      ok: true,
      data: {
        name: String(res.data.name ?? name.trim()),
        file: String(res.data.file ?? `${name.trim()}.json`),
      },
      error: null,
      status: res.status,
    };
  }

  async exportConfig(name: string): Promise<ApiResult<{ fileName: string; content: string }>> {
    const res = await httpRequest<string>(
      this.getBaseUrl(),
      "/config/export",
      {
        query: { name },
        responseType: "text",
        headers: { "Cache-Control": "no-cache" },
        timeoutMs: 15000,
      }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Config export failed", status: res.status };
    }
    const clean = name.trim() || "config";
    const fileName = clean.toLowerCase().endsWith(".json") ? clean : `${clean}.json`;
    return { ok: true, data: { fileName, content: res.data }, error: null, status: res.status };
  }

  async importTaskJson(params: {
    configName: string;
    taskName: string;
    jsonText?: string;
    file?: File | null;
  }): Promise<ApiResult<TaskImportResult>> {
    const formData = new FormData();
    formData.append("config_name", params.configName.trim());
    formData.append("task_name", params.taskName.trim());
    if (params.jsonText && params.jsonText.trim()) {
      formData.append("json_text", params.jsonText.trim());
    }
    if (params.file) {
      formData.append("file", params.file, params.file.name);
    }
    const res = await httpRequest<Record<string, unknown>>(
      this.getBaseUrl(),
      "/config/task/import",
      { method: "POST", formData, timeoutMs: 15000 }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Task JSON import failed", status: res.status };
    }
    return {
      ok: true,
      data: {
        configName: String(res.data.config_name ?? params.configName),
        taskName: String(res.data.task_name ?? params.taskName),
        file: String(res.data.file ?? ""),
        updated: res.data.updated === true,
      },
      error: null,
      status: res.status,
    };
  }

  async exportTaskJson(
    configName: string,
    taskName: string
  ): Promise<ApiResult<{ fileName: string; content: string }>> {
    const res = await httpRequest<string>(
      this.getBaseUrl(),
      "/config/task/export",
      {
        query: { config_name: configName, task_name: taskName },
        responseType: "text",
        headers: { "Cache-Control": "no-cache" },
        timeoutMs: 15000,
      }
    );
    if (!res.ok || !res.data) {
      return { ok: false, data: null, error: res.error ?? "Task JSON export failed", status: res.status };
    }
    return {
      ok: true,
      data: { fileName: `${configName}-${taskName}.json`, content: res.data },
      error: null,
      status: res.status,
    };
  }

  async copyTaskJson(
    configName: string,
    taskName: string
  ): Promise<ApiResult<unknown>> {
    return httpRequest<unknown>(
      this.getBaseUrl(),
      "/config/task/copy-json",
      {
        query: { config_name: configName, task_name: taskName },
        headers: { "Cache-Control": "no-cache" },
        timeoutMs: 15000,
      }
    );
  }

  async getGithubRelease(): Promise<GithubReleaseInfo> {
    const cached = await readCachedValue<GithubReleaseInfo>(
      STORAGE_KEYS.githubReleaseCache,
      GITHUB_CACHE_TTL_MS
    );
    if (cached) return cached;

    const res = await httpRequest<{
      tag_name?: string;
      body?: string;
      updated_at?: string;
    }>(GITHUB_RELEASE_API_URL, "", {
      timeoutMs: 5000,
    });

    // Silently ignore 404 or network failure without throwing global error
    if (!res.ok || !res.data) {
      return { version: null, body: null, updatedAt: null };
    }

    const info: GithubReleaseInfo = {
      version: res.data.tag_name ?? null,
      body: res.data.body ?? null,
      updatedAt: res.data.updated_at ?? null,
    };
    await writeCachedValue(STORAGE_KEYS.githubReleaseCache, info);
    return info;
  }

  async getGithubReadme(): Promise<string> {
    const cached = await readCachedValue<string>(
      STORAGE_KEYS.githubReadmeCache,
      GITHUB_CACHE_TTL_MS
    );
    if (cached) return cached;

    const res = await httpRequest<{ content?: string }>(
      GITHUB_README_API_URL,
      "",
      {
        timeoutMs: 5000,
      }
    );
    if (res.ok && res.data?.content) {
      try {
        const decoded = decodeBase64Utf8(res.data.content);
        const cleaned = cleanGithubReadmeMarkdown(decoded);
        if (cleaned) {
          await writeCachedValue(STORAGE_KEYS.githubReadmeCache, cleaned);
          return cleaned;
        }
      } catch {
        // Fallback to bundled README below
      }
    }
    return FALLBACK_README_MD;
  }
}

function parseIncomeDeleteResult(
  res: ApiResult<Record<string, unknown>>,
  scriptName: string
): ApiResult<IncomeDeleteResult> {
  if (!res.ok || !res.data) {
    return {
      ok: false,
      data: null,
      error: res.error ?? "Invalid income delete response",
      status: res.status,
    };
  }
  const rawDeleted = Array.isArray(res.data.deleted) ? res.data.deleted : [];
  return {
    ok: true,
    data: {
      scriptName: String(res.data.script_name ?? scriptName),
      deleted: rawDeleted.map(String),
      remaining: Number(res.data.remaining ?? 0),
    },
    error: null,
    status: res.status,
  };
}

export function parseStatsTaskEntry(
  taskName: string,
  raw: Record<string, unknown>
): ScriptTaskStats {
  const rawBattle =
    typeof raw.battle === "object" && raw.battle !== null
      ? (raw.battle as Record<string, unknown>)
      : null;
  const rawRuns = Array.isArray(raw.runs) ? raw.runs : [];
  const runs: ScriptTaskRunRecord[] = rawRuns
    .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    .map((r) => {
      const rb =
        typeof r.battle === "object" && r.battle !== null
          ? (r.battle as Record<string, unknown>)
          : null;
      return {
        startTime: String(r.start_time ?? ""),
        endTime: String(r.end_time ?? ""),
        durationSeconds: Number(r.duration_seconds ?? 0),
        battle: rb
          ? {
              count: Number(rb.count ?? 0),
              avgDurationSeconds: Number(rb.avg_duration_seconds ?? 0),
            }
          : null,
      };
    });

  return {
    taskName,
    runCount: Number(raw.run_count ?? 0),
    totalDurationSeconds: Number(raw.total_duration_seconds ?? 0),
    battle: rawBattle
      ? {
          count: Number(rawBattle.count ?? 0),
          avgDurationSeconds: Number(rawBattle.avg_duration_seconds ?? 0),
        }
      : null,
    runs,
  };
}

export function parseStatsDay(
  data: Record<string, unknown>,
  scriptName: string,
  dateKey: string
): ScriptStatisticsDay {
  const rawTasks =
    typeof data.tasks === "object" && data.tasks !== null
      ? (data.tasks as Record<string, unknown>)
      : {};
  const tasks: Record<string, ScriptTaskStats> = {};
  for (const [taskName, val] of Object.entries(rawTasks)) {
    if (typeof val === "object" && val !== null) {
      tasks[taskName] = parseStatsTaskEntry(taskName, val as Record<string, unknown>);
    }
  }
  return {
    scriptName: String(data.script_name ?? scriptName),
    dateKey,
    totalRuntimeSeconds: Number(data.total_runtime_seconds ?? 0),
    totalTaskRunCount: Number(data.total_task_run_count ?? 0),
    totalBattleCount: Number(data.total_battle_count ?? 0),
    tasks,
  };
}

function parseScrollInfo(
  json: Record<string, unknown>,
  fallbackScriptName: string
): ScrollInfo {
  const scriptName = String(json.script_name ?? fallbackScriptName);
  const rawAccounts = Array.isArray(json.accounts) ? json.accounts : [];
  const accounts: ScrollAccount[] = rawAccounts
    .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    .map((item) => {
      const identity =
        typeof item.identity === "object" && item.identity !== null
          ? (item.identity as Record<string, unknown>)
          : {};
      return {
        id: String(item.id ?? ""),
        roleName: String(identity.name ?? ""),
        serverId: String(identity.server_id ?? ""),
        serverName: String(identity.server_name ?? ""),
        sourceScript: String(item.source_script ?? ""),
        available: item.available === true,
      };
    })
    .filter((acc) => !acc.sourceScript || acc.sourceScript === scriptName);

  const selectedAccountId = String(json.selected_account_id ?? "");
  const selectionVisible =
    !selectedAccountId || accounts.some((a) => a.id === selectedAccountId);

  const rawResult =
    typeof json.result === "object" && json.result !== null
      ? (json.result as Record<string, unknown>)
      : null;
  const hasActivity =
    rawResult !== null &&
    typeof rawResult.activity === "object" &&
    rawResult.activity !== null;

  let result: ScrollResult | null = null;
  if (selectionVisible && hasActivity && rawResult) {
    const identity =
      typeof rawResult.identity === "object" && rawResult.identity !== null
        ? (rawResult.identity as Record<string, unknown>)
        : {};
    const activity = rawResult.activity as Record<string, unknown>;
    const rawPts =
      typeof activity.fragment_points === "object" && activity.fragment_points !== null
        ? (activity.fragment_points as Record<string, unknown>)
        : {};
    const fragmentPoints: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawPts)) {
      fragmentPoints[k] = Number(v ?? 0);
    }
    const rawScrolls = Array.isArray(rawResult.scrolls) ? rawResult.scrolls : [];
    const scrolls: ScrollProgress[] = rawScrolls
      .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
      .map((s) => ({
        ordinal: Number(s.scroll ?? 0),
        percent: Number(s.percent ?? 0),
        rank20: s.rank_20_score === null || s.rank_20_score === undefined ? null : Number(s.rank_20_score),
        rank100: s.rank_100_score === null || s.rank_100_score === undefined ? null : Number(s.rank_100_score),
        rankSource: String(s.rank_source ?? ""),
        rankQueriedAt: String(s.rank_queried_at ?? ""),
      }));
    const warnings = Array.isArray(rawResult.warnings)
      ? rawResult.warnings.map(String)
      : [];
    let inventory: Record<string, number> | null = null;
    if (typeof rawResult.inventory === "object" && rawResult.inventory !== null) {
      inventory = {};
      for (const [k, v] of Object.entries(rawResult.inventory as Record<string, unknown>)) {
        inventory[k] = Number(v ?? 0);
      }
    }
    result = {
      roleName: String(identity.name ?? ""),
      serverId: String(identity.server_id ?? ""),
      source: String(rawResult.source ?? ""),
      queriedAt: String(rawResult.queried_at ?? ""),
      issue: activity.issue === null || activity.issue === undefined ? null : Number(activity.issue),
      fragmentPoints,
      scrolls,
      warnings,
      inventory,
    };
  }

  return {
    scriptName,
    authorized: json.authorized === true && selectionVisible,
    message: String(json.message ?? ""),
    selectedAccountId,
    accounts,
    result,
  };
}

export const oasApi = new OasApiClient();
