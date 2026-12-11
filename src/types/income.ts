export const INCOME_RESOURCE_NAMES = [
  "gold",
  "jade",
  "ap",
  "mystery_amulet",
  "sca_orochi_scales",
  "sca_reverse_scale",
  "sca_demon_souls",
  "sca_picture_book",
] as const;

export type IncomeResourceName = (typeof INCOME_RESOURCE_NAMES)[number] | string;

export const INCOME_HISTORY_RANGES = [3, 7, 14, 30, 180, 365] as const;

export interface IncomeItem {
  name: string;
  value: number;
  delta: number | null;
}

export interface IncomeDay {
  scriptName: string;
  dateKey: string;
  collectedAt: string;
  baselineDate: string;
  items: IncomeItem[];
}

export interface IncomeDateList {
  scriptName: string;
  dates: string[];
}

export interface IncomeHistoryRecord {
  dateKey: string;
  values: Record<string, number>;
}

export interface IncomeHistory {
  scriptName: string;
  days: number;
  start: string;
  end: string;
  records: IncomeHistoryRecord[];
}

export interface IncomeChartPoint {
  dayOffset: number;
  value: number;
  dateKey: string;
}

export interface IncomeRangeStats {
  count: number;
  first: number;
  last: number;
  min: number;
  max: number;
  change: number | null;
}

export interface IncomeDeleteResult {
  scriptName: string;
  deleted: string[];
  remaining: number;
}

const RESOURCE_LABEL_KEY_MAP: Record<string, string> = {
  gold: "Income Gold",
  jade: "Income Jade",
  ap: "Income Ap",
  mystery_amulet: "Income Mystery Amulet",
  sca_orochi_scales: "Income Orochi Scales",
  sca_reverse_scale: "Income Reverse Scale",
  sca_demon_souls: "Income Demon Souls",
  sca_picture_book: "Income Picture Book",
};

export function incomeResourceLabelKey(name: string): string {
  return RESOURCE_LABEL_KEY_MAP[name] ?? name;
}

export function incomeResourceIconUrl(name: string): string {
  return `/icons/${encodeURIComponent(name)}.png`;
}

function trimTrailingZero(value: number): string {
  const fixed = value.toFixed(1);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}

export function formatIncomeValue(
  value: number,
  resourceName?: string
): string {
  if (!Number.isFinite(value) || value < 0) return "--";
  if (resourceName === "jade") return String(Math.round(value));
  if (value >= 100_000_000) return `${trimTrailingZero(value / 100_000_000)}亿`;
  if (value >= 10_000) return `${trimTrailingZero(value / 10_000)}万`;
  return String(Math.round(value));
}

export function formatIncomeSignedValue(
  value: number | null,
  resourceName?: string
): string {
  if (value === null || !Number.isFinite(value)) return "--";
  const rounded = Math.round(value);
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${sign}${formatIncomeValue(Math.abs(rounded), resourceName)}`;
}

export function formatIncomeTimeLabel(collectedAt: string): string {
  const text = collectedAt.trim();
  if (!text) return "";
  const parts = text.split(/\s+/);
  return parts.length >= 2 ? parts[1] ?? text : text;
}

export function formatIncomeDayLabel(dayKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!match) return dayKey;
  return `${match[2]}-${match[3]}`;
}

export function parseDateKeyToUtcMs(dayKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10) - 1;
  const day = Number.parseInt(match[3]!, 10);
  return Date.UTC(year, month, day);
}

export function buildIncomeChartPoints(
  history: IncomeHistory | null,
  resourceName: string
): IncomeChartPoint[] {
  if (!history || history.records.length === 0) return [];
  const firstKey = history.records[0]?.dateKey ?? history.start;
  const startMs = parseDateKeyToUtcMs(firstKey);
  const points: IncomeChartPoint[] = [];

  for (const record of history.records) {
    const val = record.values[resourceName];
    if (val === undefined || val === null || val < 0) continue;
    const curMs = parseDateKeyToUtcMs(record.dateKey);
    const dayOffset =
      curMs !== null && startMs !== null
        ? Math.round((curMs - startMs) / 86_400_000)
        : points.length;
    points.push({
      dayOffset,
      value: val,
      dateKey: record.dateKey,
    });
  }
  return points;
}

export function computeIncomeRangeStats(
  points: IncomeChartPoint[]
): IncomeRangeStats | null {
  if (points.length === 0) return null;
  let min = points[0]!.value;
  let max = points[0]!.value;
  for (const p of points) {
    if (p.value < min) min = p.value;
    if (p.value > max) max = p.value;
  }
  const first = points[0]!.value;
  const last = points[points.length - 1]!.value;
  return {
    count: points.length,
    first,
    last,
    min,
    max,
    change: points.length >= 2 ? last - first : null,
  };
}

function niceStep(rawStep: number): number {
  if (rawStep <= 0) return 1;
  const exponent = Math.floor(Math.log10(rawStep));
  const base = 10 ** exponent;
  const fraction = rawStep / base;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * base;
}

export function niceIncomeAxis(
  min: number,
  max: number
): { axisMin: number; axisMax: number; step: number } {
  let low = min;
  let high = max;
  if (high - low < 1) {
    const pad = Math.abs(high) * 0.1 + 1;
    low -= pad;
    high += pad;
  }
  const span = high - low;
  const step = span <= 4 ? 1 : niceStep(span / 5);
  let axisMin = Math.floor(low / step) * step;
  let axisMax = Math.ceil(high / step) * step;
  if (axisMax - axisMin < step) {
    axisMax = axisMin + step;
  }
  if (min >= 0 && axisMin < 0) {
    axisMin = 0;
  }
  return { axisMin, axisMax, step };
}

export function formatIncomeAxisValue(
  value: number,
  span = 0,
  resourceName?: string
): string {
  const rounded = Math.round(value);
  if (resourceName === "jade" || (span > 0 && span < 100_000)) {
    return rounded.toLocaleString();
  }
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? "-" : "";
  if (abs >= 100_000_000) {
    return `${sign}${(abs / 100_000_000).toFixed(1)}亿`;
  }
  if (abs >= 10_000) {
    return `${sign}${Math.round(abs / 10_000)}万`;
  }
  return String(rounded);
}
