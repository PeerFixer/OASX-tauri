export interface ScreenInfo {
  scriptName: string;
  hasImage: boolean;
  capturedAt: string;
}

export interface ScrollAccount {
  id: string;
  roleName: string;
  serverId: string;
  serverName: string;
  sourceScript: string;
  available: boolean;
}

export interface ScrollProgress {
  ordinal: number;
  percent: number;
  rank20: number | null;
  rank100: number | null;
  rankSource: string;
  rankQueriedAt: string;
}

export interface ScrollResult {
  roleName: string;
  serverId: string;
  source: string;
  queriedAt: string;
  issue: number | null;
  fragmentPoints: Record<string, number>;
  scrolls: ScrollProgress[];
  warnings: string[];
  inventory: Record<string, number> | null;
}

export interface ScrollInfo {
  scriptName: string;
  authorized: boolean;
  message: string;
  selectedAccountId: string;
  accounts: ScrollAccount[];
  result: ScrollResult | null;
}

export function formatScrollAccountLabel(account: ScrollAccount): string {
  const server = account.serverName || account.serverId;
  return server ? `${account.roleName} · ${server}` : account.roleName;
}

export function computeScrollInventoryPoints(
  result: ScrollResult | null
): number | null {
  if (!result || !result.inventory) return null;
  const pts = result.fragmentPoints;
  if (
    pts.large === undefined ||
    pts.medium === undefined ||
    pts.small === undefined
  ) {
    return null;
  }
  let total = 0;
  for (const [k, count] of Object.entries(result.inventory)) {
    total += count * (pts[k] ?? 0);
  }
  return total;
}

export interface ErrorLogItem {
  id: string;
  directory: string;
  scriptName: string | null;
  timestampMs: number;
  time: string;
  legacy: boolean;
  logSize: number;
  imageCount: number;
}

export interface ErrorLogListResponse {
  date: string | null;
  scriptName: string | null;
  items: ErrorLogItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ErrorImageInfo {
  name: string;
  size: number;
  modifiedTime: string;
}

export interface ErrorLogDetail {
  id: string;
  directory: string;
  scriptName: string | null;
  timestampMs: number;
  time: string;
  log: {
    fileName: string;
    content: string;
    size: number;
    limitBytes: number;
    truncated: boolean;
  } | null;
  images: ErrorImageInfo[];
}

export interface ConfigImportResult {
  name: string;
  file: string;
}

export interface TaskImportResult {
  configName: string;
  taskName: string;
  file: string;
  updated: boolean;
}
