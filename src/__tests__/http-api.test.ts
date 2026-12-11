import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanGithubReadmeMarkdown,
  compareSemver,
  decodeBase64Utf8,
  OasApiClient,
} from "@/services/oas-api";
import { clearMemoryStorage } from "@/services/storage";

describe("OasApiClient & GitHub helpers", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearMemoryStorage();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("tests server address and prepends Home to config_list", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/test")) {
        return new Response(JSON.stringify("success"), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/config_list")) {
        return new Response(JSON.stringify(["oas1", "oas2"]), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const client = new OasApiClient();
    client.setAddress("http://127.0.0.1:22288/");
    expect(client.getBaseUrl()).toBe("http://127.0.0.1:22288");

    const testRes = await client.testAddress();
    expect(testRes.ok).toBe(true);
    expect(testRes.data).toBe(true);

    const configs = await client.getConfigList();
    expect(configs).toEqual(["Home", "oas1", "oas2"]);
  });

  it("sends putScriptArg with expected path and query params", async () => {
    let capturedUrl = "";
    let capturedMethod = "";
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedMethod = init?.method ?? "GET";
      return new Response(JSON.stringify(true), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const client = new OasApiClient();
    client.setAddress("127.0.0.1:22288");
    const ok = await client.putScriptArg(
      "oas1",
      "Orochi",
      "scheduler",
      "next_run",
      "date_time",
      "2026-12-11 08:30:00"
    );

    expect(ok).toBe(true);
    expect(capturedMethod).toBe("PUT");
    expect(capturedUrl).toContain("/oas1/Orochi/scheduler/next_run/value?");
    expect(capturedUrl).toContain("types=date_time");
    expect(capturedUrl).toContain("value=2026-12-11+08%3A30%3A00");
  });

  it("silently handles 404 on GitHub release check", async () => {
    globalThis.fetch = vi.fn(async () => new Response("Not Found", { status: 404 })) as typeof fetch;
    const client = new OasApiClient();
    const release = await client.getGithubRelease();
    expect(release.version).toBeNull();
  });

  it("decodes UTF-8 Base64 README and strips legacy badge divs", () => {
    const sample = `<div align="center">
<div>
    <img alt="python" src="https://img.shields.io/badge/python-3.10">
</div>
# 阴阳师脚本<br>
</div>`;
    const bytes = new TextEncoder().encode(sample);
    let binary = "";
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    const b64 = btoa(binary);

    const decoded = decodeBase64Utf8(b64);
    const cleaned = cleanGithubReadmeMarkdown(decoded);
    expect(cleaned).toContain("# 阴阳师脚本");
    expect(cleaned).not.toContain('alt="python"');
    expect(cleaned).not.toContain("<br>");
    expect(cleaned).not.toContain('<div align="center">');
  });

  it("compares semver versions accurately", () => {
    expect(compareSemver("v0.1.0", "v0.2.0")).toBe(true);
    expect(compareSemver("v1.2.3", "v1.2.3")).toBe(false);
    expect(compareSemver("v1.3.0", "v1.2.9")).toBe(false);
    expect(compareSemver("0.1.0", "v0.1.1")).toBe(true);
  });
});
