export const DEFAULT_SERVER_ADDRESS = "127.0.0.1:22288";
export const HTTP_TIMEOUT_MS = 3000;
export const GITHUB_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const GITHUB_RELEASE_API_URL =
  "https://api.github.com/repos/PeerFixer/OASX-tauri/releases/latest";
export const GITHUB_README_API_URL =
  "https://api.github.com/repos/PeerFixer/OASX-tauri/readme";
export const OASX_RELEASE_PAGE_URL =
  "https://github.com/PeerFixer/OASX-tauri/releases";

export const APP_VERSION = "v0.1.0";

export const STORAGE_KEYS = {
  language: "language",
  username: "username",
  password: "password",
  address: "address",
  rootPathServer: "rootPathServer",
  additionalTranslate: "additionalTranslate",
  githubReleaseCache: "githubReleaseCache",
  githubReadmeCache: "githubReadmeCache",
} as const;
