import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { OasApiClient, oasApi } from "@/services/oas-api";
import { wsManager } from "@/services/ws-manager";
import { useScriptStore } from "@/stores/script";
import { useNavStore } from "@/stores/nav";
import {
  buildIncomeChartPoints,
  computeIncomeRangeStats,
  formatIncomeAxisValue,
  formatIncomeSignedValue,
  formatIncomeValue,
  niceIncomeAxis,
  type IncomeHistory,
} from "@/types/income";
import { computeScrollInventoryPoints } from "@/types/workbench";
import { formatStatsDuration, getTaskMetricValue } from "@/types/stats";
import OverviewView from "@/views/OverviewView.vue";
import IncomePanel from "@/components/workbench/IncomePanel.vue";
import ScreenPanel from "@/components/workbench/ScreenPanel.vue";
import ScrollsPanel from "@/components/workbench/ScrollsPanel.vue";

describe("Income formatters and chart math", () => {
  it("formats income amounts and signed deltas", () => {
    expect(formatIncomeValue(-1)).toBe("--");
    expect(formatIncomeValue(8500)).toBe("8500");
    expect(formatIncomeValue(12500)).toBe("1.3万");
    expect(formatIncomeValue(20000)).toBe("2万");
    expect(formatIncomeValue(150_000_000)).toBe("1.5亿");
    expect(formatIncomeValue(12543, "jade")).toBe("12543");
    expect(formatIncomeValue(150_000_000, "jade")).toBe("150000000");

    expect(formatIncomeSignedValue(null)).toBe("--");
    expect(formatIncomeSignedValue(0)).toBe("0");
    expect(formatIncomeSignedValue(12000)).toBe("+1.2万");
    expect(formatIncomeSignedValue(-500)).toBe("-500");
    expect(formatIncomeSignedValue(12543, "jade")).toBe("+12543");
    expect(formatIncomeSignedValue(-12543, "jade")).toBe("-12543");
  });

  it("computes nice axis bounds and chart points", () => {
    const axis = niceIncomeAxis(12, 76);
    expect(axis.axisMin).toBeGreaterThanOrEqual(0);
    expect(axis.axisMax).toBeGreaterThanOrEqual(76);
    expect(axis.step).toBeGreaterThan(0);
    expect(formatIncomeAxisValue(18500, 5000)).toBe("18,500");
    expect(formatIncomeAxisValue(250000, 200000)).toBe("25万");
    expect(formatIncomeAxisValue(250000, 200000, "jade")).toBe("250,000");

    const history: IncomeHistory = {
      scriptName: "oas",
      days: 7,
      start: "2026-12-01",
      end: "2026-12-05",
      records: [
        { dateKey: "2026-12-01", values: { gold: 10000, jade: -1 } },
        { dateKey: "2026-12-03", values: { gold: 15000, jade: 200 } },
        { dateKey: "2026-12-05", values: { gold: 22000, jade: 350 } },
      ],
    };

    const goldPts = buildIncomeChartPoints(history, "gold");
    expect(goldPts.map((p) => p.dayOffset)).toEqual([0, 2, 4]);
    const stats = computeIncomeRangeStats(goldPts);
    expect(stats).toEqual({
      count: 3,
      first: 10000,
      last: 22000,
      min: 10000,
      max: 22000,
      change: 12000,
    });

    // Negative values (-1) should be skipped
    const jadePts = buildIncomeChartPoints(history, "jade");
    expect(jadePts.length).toBe(2);
  });
});

describe("Stats and Scrolls model helpers", () => {
  it("formats durations and computes task metrics", () => {
    expect(formatStatsDuration(0)).toBe("0s");
    expect(formatStatsDuration(45)).toBe("45s");
    expect(formatStatsDuration(125)).toBe("2m 5s");
    expect(formatStatsDuration(3665)).toBe("1h 1m 5s");

    const task = {
      taskName: "Orochi",
      runCount: 4,
      totalDurationSeconds: 200,
      battle: { count: 20, avgDurationSeconds: 8.5 },
      runs: [],
    };
    expect(getTaskMetricValue(task, "totalDuration")).toBe(200);
    expect(getTaskMetricValue(task, "runCount")).toBe(4);
    expect(getTaskMetricValue(task, "battleCount")).toBe(20);
    expect(getTaskMetricValue(task, "battleAvgDuration")).toBe(8.5);
    expect(getTaskMetricValue(task, "avgRunDuration")).toBe(50);
  });

  it("computes scroll fragment inventory total points", () => {
    expect(
      computeScrollInventoryPoints({
        roleName: "Tester",
        serverId: "1001",
        source: "game_memory",
        queriedAt: "",
        issue: 12,
        fragmentPoints: { small: 2, medium: 10, large: 20 },
        scrolls: [],
        warnings: [],
        inventory: { small: 10, medium: 3, large: 2 },
      })
    ).toBe(10 * 2 + 3 * 10 + 2 * 20);
  });
});

describe("OasApiClient new parity endpoints", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("calls sync_next_run, income, screen, scrolls, and error logs endpoints", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });

      if (url.includes("/sync_next_run")) {
        return new Response(JSON.stringify(true), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/income/oas/dates")) {
        return new Response(
          JSON.stringify({ script_name: "oas", dates: ["2026-12-11", "2026-12-10"] }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/income/oas?date=2026-12-11")) {
        return new Response(
          JSON.stringify({
            script_name: "oas",
            date: "2026-12-11",
            collected_at: "2026-12-11 20:00:00",
            baseline_date: "2026-12-10",
            items: [{ name: "gold", value: 120000, delta: 5000 }],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/screen/oas/capture")) {
        return new Response(
          JSON.stringify({
            script_name: "oas",
            has_image: true,
            captured_at: "2026-12-11 21:00:00",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/scrolls/oas")) {
        return new Response(
          JSON.stringify({
            script_name: "oas",
            authorized: true,
            message: "",
            selected_account_id: "acc1",
            accounts: [
              {
                id: "acc1",
                identity: { name: "晴明", server_id: "1001", server_name: "春之樱" },
                source_script: "oas",
                available: true,
              },
            ],
            result: null,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.includes("/logs/errors")) {
        return new Response(
          JSON.stringify({
            date: null,
            script_name: "oas",
            items: [],
            next_cursor: null,
            has_more: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const client = new OasApiClient();
    client.setAddress("127.0.0.1:22288");

    expect(await client.syncScriptTaskNextRun("oas", "Orochi", "")).toBe(true);
    const datesRes = await client.getIncomeDates("oas");
    expect(datesRes.data?.dates).toEqual(["2026-12-11", "2026-12-10"]);

    const dayRes = await client.getIncomeDay("oas", "2026-12-11");
    expect(dayRes.data?.items[0]).toEqual({ name: "gold", value: 120000, delta: 5000 });

    const capRes = await client.captureScreen("oas");
    expect(capRes.data?.hasImage).toBe(true);
    expect(client.buildScreenImageUrl("oas", 3)).toBe("http://127.0.0.1:22288/screen/oas/image?v=3");

    const scrollRes = await client.getScrollInfo("oas");
    expect(scrollRes.data?.accounts[0]?.roleName).toBe("晴明");

    const errRes = await client.getErrorLogs({ scriptName: "oas" });
    expect(errRes.ok).toBe(true);
    expect(calls.some((c) => c.method === "PUT" && c.url.includes("/sync_next_run"))).toBe(true);
  });
});

describe("ScriptStore quick dispatch & bulk schedule", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("excludes running task from quick-run but includes it in quick-wait", async () => {
    const scriptStore = useScriptStore();
    const inst = scriptStore.ensureInstance("oas");
    inst.state = "running";
    inst.runningTask = { taskName: "Orochi", nextRun: "2026-12-11 10:00:00" };
    inst.pendingTasks = [{ taskName: "Exploration", nextRun: "2026-12-11 10:05:00" }];
    inst.waitingTasks = [{ taskName: "WantedQuests", nextRun: "2026-12-11 11:00:00" }];

    expect(scriptStore.canQuickScheduleTask("oas", "Orochi", true)).toBe(false);
    expect(scriptStore.canQuickScheduleTask("oas", "Orochi", false)).toBe(true);
    expect(scriptStore.canQuickScheduleTask("oas", "Exploration", true)).toBe(true);
    expect(scriptStore.quickSchedulableTaskNames("oas", true)).toEqual([
      "Exploration",
      "WantedQuests",
    ]);
    expect(scriptStore.quickSchedulableTaskNames("oas", false)).toEqual([
      "Orochi",
      "Exploration",
      "WantedQuests",
    ]);

    const putSpy = vi.spyOn(oasApi, "putScriptArg").mockResolvedValue(true);
    const syncSpy = vi.spyOn(oasApi, "syncScriptTaskNextRun").mockResolvedValue(true);
    const wsSpy = vi.spyOn(wsManager, "send").mockImplementation(() => true);

    const runResult = await scriptStore.bulkQuickScheduleTasks("oas", true);
    expect(runResult).toBe("completed");
    expect(putSpy).toHaveBeenCalledTimes(2);
    expect(putSpy.mock.calls[0]?.slice(0, 5)).toEqual([
      "oas",
      "Exploration",
      "scheduler",
      "next_run",
      "next_run",
    ]);
    expect(wsSpy).toHaveBeenCalledWith("oas", "get_schedule");

    const waitResult = await scriptStore.bulkQuickScheduleTasks("oas", false);
    expect(waitResult).toBe("completed");
    expect(syncSpy).toHaveBeenCalledWith("oas", "Orochi", "");
    expect(syncSpy).toHaveBeenCalledWith("oas", "Exploration", "");
    expect(syncSpy).toHaveBeenCalledWith("oas", "WantedQuests", "");
  });

  it("protects UI lock with timeout when bulk schedule hangs", async () => {
    vi.useFakeTimers();
    const scriptStore = useScriptStore();
    const inst = scriptStore.ensureInstance("oas");
    inst.state = "inactive";
    inst.waitingTasks = [{ taskName: "Orochi", nextRun: "2026-12-11 11:00:00" }];

    vi.spyOn(oasApi, "syncScriptTaskNextRun").mockImplementation(
      () => new Promise<boolean>(() => {})
    );

    const promise = scriptStore.bulkQuickScheduleTasks("oas", false, 500);
    expect(scriptStore.getBulkScheduleMode("oas")).toBe("waitNow");
    // Re-entrant call should be skipped
    expect(await scriptStore.bulkQuickScheduleTasks("oas", true, 500)).toBe("skipped");

    vi.advanceTimersByTime(500);
    expect(await promise).toBe("timedOut");
    expect(scriptStore.getBulkScheduleMode("oas")).toBe("none");
    vi.useRealTimers();
  });
});

describe("Workbench panels rendering", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("OverviewView renders bulk quick schedule controls and right workbench tabs", async () => {
    const navStore = useNavStore();
    navStore.navNameList = ["Home", "oas"];
    navStore.selectedScript = "oas";
    navStore.selectedMenu = "Overview";

    const scriptStore = useScriptStore();
    const inst = scriptStore.ensureInstance("oas");
    inst.state = "inactive";
    inst.waitingTasks = [{ taskName: "Orochi", nextRun: "2026-12-11 12:00:00" }];

    const wrapper = mount(OverviewView);
    expect(wrapper.find('[data-testid="bulk-quick-run"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="bulk-quick-wait"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="running-timer"]').text()).toContain("00:00:00");
    expect(wrapper.find('[data-testid="overview-splitter"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="wb-tab-log"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="wb-tab-errors"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="wb-tab-income"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="wb-tab-stats"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="wb-tab-screen"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="wb-tab-scrolls"]').exists()).toBe(true);
  });

  it("IncomePanel renders tiles and trend chart from API", async () => {
    vi.spyOn(oasApi, "getIncomeDates").mockResolvedValue({
      ok: true,
      data: { scriptName: "oas", dates: ["2026-12-11"] },
      error: null,
      status: 200,
    });
    vi.spyOn(oasApi, "getIncomeDay").mockResolvedValue({
      ok: true,
      data: {
        scriptName: "oas",
        dateKey: "2026-12-11",
        collectedAt: "2026-12-11 18:30:00",
        baselineDate: "2026-12-10",
        items: [
          { name: "gold", value: 150000, delta: 20000 },
          { name: "jade", value: 12543, delta: -10250 },
        ],
      },
      error: null,
      status: 200,
    });
    vi.spyOn(oasApi, "getIncomeHistory").mockResolvedValue({
      ok: true,
      data: {
        scriptName: "oas",
        days: 30,
        start: "2026-12-10",
        end: "2026-12-11",
        records: [
          { dateKey: "2026-12-10", values: { gold: 130000, jade: 22793 } },
          { dateKey: "2026-12-11", values: { gold: 150000, jade: 12543 } },
        ],
      },
      error: null,
      status: 200,
    });

    const wrapper = mount(IncomePanel, { props: { scriptName: "oas" } });
    await flushPromises();
    expect(wrapper.text()).toContain("15万");
    expect(wrapper.text()).toContain("+2万");
    expect(wrapper.text()).toContain("12543");
    expect(wrapper.text()).toContain("-10250");
    expect(wrapper.find("svg.income-chart-svg").exists()).toBe(true);
  });

  it("ScreenPanel and ScrollsPanel render cleanly", async () => {
    vi.spyOn(oasApi, "getScreenInfo").mockResolvedValue({
      ok: true,
      data: { scriptName: "oas", hasImage: true, capturedAt: "2026-12-11 20:00:00" },
      error: null,
      status: 200,
    });
    const screenWrapper = mount(ScreenPanel, { props: { scriptName: "oas" } });
    await flushPromises();
    expect(screenWrapper.find("img.screen-preview__img").exists()).toBe(true);

    vi.spyOn(oasApi, "getScrollInfo").mockResolvedValue({
      ok: true,
      data: {
        scriptName: "oas",
        authorized: true,
        message: "",
        selectedAccountId: "a1",
        accounts: [
          {
            id: "a1",
            roleName: "晴明",
            serverId: "1001",
            serverName: "春之樱",
            sourceScript: "oas",
            available: true,
          },
        ],
        result: {
          roleName: "晴明",
          serverId: "1001",
          source: "game_memory",
          queriedAt: "2026-12-11T20:00:00+08:00",
          issue: 12,
          fragmentPoints: { small: 2, medium: 10, large: 20 },
          inventory: { small: 5, medium: 2, large: 1 },
          scrolls: [
            {
              ordinal: 1,
              percent: 52.34,
              rank20: 12000,
              rank100: 5400,
              rankSource: "live",
              rankQueriedAt: "",
            },
          ],
          warnings: [],
        },
      },
      error: null,
      status: 200,
    });
    const scrollWrapper = mount(ScrollsPanel, { props: { scriptName: "oas" } });
    await flushPromises();
    expect(scrollWrapper.text()).toContain("52.34%");
    expect(scrollWrapper.text()).toContain("12,000");
  });
});
