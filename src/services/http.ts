import { HTTP_TIMEOUT_MS } from "@/constants/endpoints";
import { readStorage, writeStorage } from "./storage";

export interface ApiResult<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
  status: number | null;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  formData?: FormData;
  responseType?: "json" | "text" | "blob";
  timeoutMs?: number;
  headers?: Record<string, string>;
}

interface CacheEnvelope<T> {
  savedAt: number;
  value: T;
}

export function normalizeBaseAddress(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed.replace(/^https?:\/\//i, "");
}

export function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>
): string {
  const isAbsolute = /^https?:\/\//i.test(path);
  const root = isAbsolute
    ? path
    : `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;

  if (!query) return root;
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (val !== undefined && val !== null) {
      params.set(key, String(val));
    }
  }
  const qs = params.toString();
  if (!qs) return root;
  return root.includes("?") ? `${root}&${qs}` : `${root}?${qs}`;
}

function extractErrorDetail(parsed: unknown, fallback: string): string {
  if (typeof parsed === "string" && parsed.trim()) {
    return parsed.trim();
  }
  if (typeof parsed === "object" && parsed !== null) {
    const obj = parsed as Record<string, unknown>;
    const detail = obj.detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail.trim();
    }
    if (typeof detail === "object" && detail !== null) {
      const detailObj = detail as Record<string, unknown>;
      const base =
        typeof detailObj.message === "string" ? detailObj.message : fallback;
      const fields = Array.isArray(detailObj.fields) ? detailObj.fields : [];
      if (fields.length > 0) {
        const summary = fields
          .slice(0, 3)
          .map((f) => {
            if (typeof f === "object" && f !== null) {
              const fo = f as Record<string, unknown>;
              return [fo.field, fo.message].filter(Boolean).join(" ");
            }
            return String(f);
          })
          .join("; ");
        return summary ? `${base}: ${summary}` : base;
      }
      return base;
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      return obj.message.trim();
    }
  }
  return fallback;
}

export async function httpRequest<T>(
  baseUrl: string,
  path: string,
  options: RequestOptions = {}
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? HTTP_TIMEOUT_MS;
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const url = buildUrl(baseUrl, path, options.query);
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body,
      signal: controller.signal,
    });

    if (options.responseType === "blob") {
      if (!response.ok) {
        let errorText = response.statusText || "Request failed";
        try {
          const text = await response.text();
          if (text) {
            try {
              errorText = extractErrorDetail(JSON.parse(text), errorText);
            } catch {
              errorText = text;
            }
          }
        } catch {
          // ignore
        }
        return { ok: false, data: null, error: errorText, status: response.status };
      }
      const blob = await response.blob();
      return { ok: true, data: blob as unknown as T, error: null, status: response.status };
    }

    if (options.responseType === "text") {
      const text = await response.text();
      if (!response.ok) {
        let errorText = text || response.statusText || "Request failed";
        try {
          errorText = extractErrorDetail(JSON.parse(text), errorText);
        } catch {
          // keep text
        }
        return { ok: false, data: null, error: errorText, status: response.status };
      }
      return { ok: true, data: text as unknown as T, error: null, status: response.status };
    }

    const contentType = response.headers.get("content-type") ?? "";
    let parsed: unknown = null;
    if (contentType.includes("application/json")) {
      parsed = await response.json();
    } else {
      const text = await response.text();
      if (text.length > 0) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }
    }

    if (!response.ok) {
      const detail = extractErrorDetail(parsed, response.statusText || "Request failed");
      return {
        ok: false,
        data: null,
        error: detail,
        status: response.status,
      };
    }

    return {
      ok: true,
      data: parsed as T,
      error: null,
      status: response.status,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      data: null,
      error: isAbort
        ? "Request timeout"
        : err instanceof Error
          ? err.message
          : String(err),
      status: null,
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function readCachedValue<T>(
  cacheKey: string,
  ttlMs: number
): Promise<T | null> {
  const envelope = await readStorage<CacheEnvelope<T> | null>(cacheKey, null);
  if (!envelope || typeof envelope.savedAt !== "number") return null;
  if (Date.now() - envelope.savedAt > ttlMs) return null;
  return envelope.value;
}

export async function writeCachedValue<T>(
  cacheKey: string,
  value: T
): Promise<void> {
  await writeStorage<CacheEnvelope<T>>(cacheKey, {
    savedAt: Date.now(),
    value,
  });
}
