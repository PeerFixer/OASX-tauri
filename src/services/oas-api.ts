import {
  DEFAULT_SERVER_ADDRESS,
  GITHUB_CACHE_TTL_MS,
  GITHUB_README_API_URL,
  GITHUB_RELEASE_API_URL,
  STORAGE_KEYS,
} from "@/constants/endpoints";
import { FALLBACK_README_MD } from "@/constants/fallback-readme";
import type {
  AdditionalTranslatePayload,
  DiagnosticExportResult,
  GithubReleaseInfo,
  MenuTreeMap,
  UpdateInfoModel,
} from "@/types/api";
import type { ArgumentItem } from "@/types/args";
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

export const oasApi = new OasApiClient();
