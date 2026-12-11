export interface UpdateInfoModel {
  is_update: boolean;
  branch: string;
  current_commit: string[];
  latest_commit: string[];
  commit: string[][];
}

export interface DiagnosticExportResult {
  success: boolean;
  path?: string;
  error?: string;
}

export interface GithubReleaseInfo {
  version: string | null;
  body: string | null;
  updatedAt: string | null;
}

export interface AdditionalTranslatePayload {
  "zh-CN"?: Record<string, string>;
  "en-US"?: Record<string, string>;
}

export type MenuTreeMap = Record<string, string[]>;
