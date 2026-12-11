import { isTauriEnvironment } from "./tauri-bridge";

const STORE_FILE = "oasx-settings.json";
const LOCAL_PREFIX = "oasx_tauri:";
const memoryFallback = new Map<string, string>();

interface TauriStoreLike {
  get<T>(key: string): Promise<T | undefined | null>;
  set(key: string, value: unknown): Promise<void>;
  save(): Promise<void>;
}

let storePromise: Promise<TauriStoreLike | null> | null = null;

async function getTauriStore(): Promise<TauriStoreLike | null> {
  if (!isTauriEnvironment()) return null;
  if (!storePromise) {
    storePromise = import("@tauri-apps/plugin-store")
      .then(async ({ load }) => (await load(STORE_FILE)) as unknown as TauriStoreLike)
      .catch(() => null);
  }
  return storePromise;
}

function getBrowserLocalStorage(): Storage | null {
  try {
    if (
      typeof window !== "undefined" &&
      window.localStorage &&
      typeof window.localStorage.getItem === "function"
    ) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted localStorage
  }
  return null;
}

export function clearMemoryStorage(): void {
  memoryFallback.clear();
  const ls = getBrowserLocalStorage();
  if (ls) {
    ls.clear();
  }
}

export async function readStorage<T>(key: string, fallback: T): Promise<T> {
  const store = await getTauriStore();
  if (store) {
    try {
      const value = await store.get<T>(key);
      if (value !== undefined && value !== null) {
        return value;
      }
    } catch {
      // Fall through
    }
  }
  const fullKey = `${LOCAL_PREFIX}${key}`;
  const ls = getBrowserLocalStorage();
  try {
    const raw = ls ? ls.getItem(fullKey) : memoryFallback.get(fullKey) ?? null;
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore storage read failure
  }
  return fallback;
}

export async function writeStorage<T>(key: string, value: T): Promise<void> {
  const store = await getTauriStore();
  if (store) {
    try {
      await store.set(key, value);
      await store.save();
    } catch {
      // Continue writing browser copy
    }
  }
  const fullKey = `${LOCAL_PREFIX}${key}`;
  const serialized = JSON.stringify(value);
  const ls = getBrowserLocalStorage();
  try {
    if (ls) {
      ls.setItem(fullKey, serialized);
    } else {
      memoryFallback.set(fullKey, serialized);
    }
  } catch {
    memoryFallback.set(fullKey, serialized);
  }
}
