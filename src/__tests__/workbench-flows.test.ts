import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import ArgFieldRow from "@/components/args/ArgFieldRow.vue";
import { useNavStore } from "@/stores/nav";
import { useScriptStore } from "@/stores/script";
import { oasApi } from "@/services/oas-api";
import { wsManager } from "@/services/ws-manager";

describe("Phase 4 Workbench Business Flows", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("ArgFieldRow supports boolean immediate submit and debounced multi_line -> string submit", async () => {
    const boolWrapper = mount(ArgFieldRow, {
      props: {
        groupName: "scheduler",
        item: { name: "enable", value: false, type: "boolean" },
      },
    });
    await boolWrapper.find('[role="switch"]').trigger("click");
    expect(boolWrapper.emitted("submit")?.[0]).toEqual(["boolean", true]);

    const multiWrapper = mount(ArgFieldRow, {
      props: {
        groupName: "notify",
        item: { name: "notify_config", value: "provider:", type: "multi_line" },
      },
    });
    await multiWrapper.find("textarea").setValue("provider: bark\ntoken: abc");
    expect(multiWrapper.emitted("submit")).toBeUndefined();
    vi.advanceTimersByTime(1000);
    expect(multiWrapper.emitted("submit")?.[0]).toEqual([
      "string",
      "provider: bark\ntoken: abc",
    ]);

    const intWrapper = mount(ArgFieldRow, {
      props: {
        groupName: "orochi",
        item: { name: "limit_count", value: 10, type: "integer" },
      },
    });
    await intWrapper.find("input").setValue("42abc!");
    vi.advanceTimersByTime(1000);
    expect(intWrapper.emitted("submit")?.[0]).toEqual(["integer", "42"]);
  });

  it("blocks rename/delete when script is running and validates rename rules", async () => {
    const navStore = useNavStore();
    const scriptStore = useScriptStore();
    navStore.navNameList = ["Home", "oas1", "oas2"];

    const inst = scriptStore.ensureInstance("oas1");
    inst.state = "running";

    expect(scriptStore.canMutateConfig("oas1")).toBe(false);
    expect(await navStore.renameConfig("oas1", "oas3")).toBe(false);
    expect(await navStore.deleteConfig("oas1")).toBe(false);

    expect(navStore.validateRename("oas1", "")).not.toBeNull();
    expect(navStore.validateRename("oas1", "Home")).not.toBeNull();
    expect(navStore.validateRename("oas1", "home")).not.toBeNull();
    expect(navStore.validateRename("oas1", "oas2")).not.toBeNull();
    expect(navStore.validateRename("oas1", "oas3")).toBeNull();

    inst.state = "inactive";
    const closeSpy = vi.spyOn(wsManager, "close").mockImplementation(() => {});
    vi.spyOn(wsManager, "connect").mockImplementation(() => ({} as never));
    vi.spyOn(oasApi, "renameConfig").mockResolvedValue(true);

    expect(await navStore.renameConfig("oas1", "oas3")).toBe(true);
    expect(closeSpy).toHaveBeenCalledWith("oas1");
    expect(navStore.navNameList).toEqual(["Home", "oas3", "oas2"]);
  });
});
