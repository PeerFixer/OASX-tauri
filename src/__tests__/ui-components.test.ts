import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import UiSegmentedControl from "@/components/ui/UiSegmentedControl.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSwitch from "@/components/ui/UiSwitch.vue";
import UiModal from "@/components/ui/UiModal.vue";
import SidebarNav from "@/components/shell/SidebarNav.vue";
import TimeInput from "@/components/args/TimeInput.vue";
import DateTimeInput from "@/components/args/DateTimeInput.vue";
import TimeDeltaInput from "@/components/args/TimeDeltaInput.vue";

describe("Phase 1 UI Design Components", () => {
  it("UiSegmentedControl renders accessible tablist and supports arrow navigation", async () => {
    const wrapper = mount(UiSegmentedControl, {
      props: {
        modelValue: "zh-CN",
        ariaLabel: "Language",
        options: [
          { value: "zh-CN", label: "简体中文" },
          { value: "en-US", label: "English" },
        ],
      },
    });

    expect(wrapper.find('[role="tablist"]').exists()).toBe(true);
    const tabs = wrapper.findAll('[role="tab"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].attributes("aria-selected")).toBe("true");

    await tabs[0].trigger("keydown", { key: "ArrowRight" });
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["en-US"]);
  });

  it("UiSelect opens, selects option, and closes on Escape", async () => {
    const wrapper = mount(UiSelect, {
      props: {
        modelValue: "a",
        label: "Config",
        options: [
          { value: "a", label: "Option A" },
          { value: "b", label: "Option B" },
        ],
      },
    });

    const trigger = wrapper.find("button.ui-select");
    expect(trigger.attributes("aria-expanded")).toBe("false");

    await trigger.trigger("click");
    expect(trigger.attributes("aria-expanded")).toBe("true");
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true);

    await wrapper.trigger("keydown", { key: "Escape" });
    expect(trigger.attributes("aria-expanded")).toBe("false");

    await trigger.trigger("click");
    const options = wrapper.findAll('[role="option"]');
    await options[1].trigger("click");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["b"]);
  });

  it("UiSwitch toggles aria-checked state", async () => {
    const wrapper = mount(UiSwitch, {
      props: {
        modelValue: false,
        onLabel: "已开启",
        offLabel: "已关闭",
      },
    });

    const btn = wrapper.find('[role="switch"]');
    expect(btn.attributes("aria-checked")).toBe("false");
    expect(btn.text()).toContain("已关闭");

    await btn.trigger("click");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([true]);
  });

  it("UiModal emits close on Escape when open", async () => {
    const wrapper = mount(UiModal, {
      props: {
        open: true,
        title: "Rename Config",
      },
      global: {
        stubs: {
          Teleport: true,
        },
      },
    });

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("close")).toBeTruthy();
    wrapper.unmount();
  });

  it("SidebarNav expands/collapses groups and emits item selection", async () => {
    const wrapper = mount(SidebarNav, {
      props: {
        activeKey: "Overview",
        serverLabel: "本地部署",
        settingsLabel: "设置",
        groups: [
          { key: "Overview", label: "概览", children: [] },
          {
            key: "Daily",
            label: "日常任务",
            children: [{ key: "WantedQuests", label: "悬赏封印" }],
          },
        ],
      },
    });

    const subItem = wrapper.findAll("button.ui-nav__item--sub")[0];
    expect(subItem.text()).toContain("悬赏封印");
    await subItem.trigger("click");
    expect(wrapper.emitted("select")?.[0]).toEqual(["WantedQuests"]);

    await wrapper.find('button[aria-label="设置"]').trigger("click");
    expect(wrapper.emitted("openSettings")).toBeTruthy();
  });

  it("TimeInput supports segmented keyboard editing and minute-precision popover", async () => {
    const wrapper = mount(TimeInput, {
      props: { modelValue: "05:15:30", ariaLabel: "Server Time" },
      global: { stubs: { Teleport: true } },
    });

    // Shows HH:MM without seconds
    const segs = wrapper.findAll(".tp-seg");
    expect(segs).toHaveLength(2);
    expect(segs[0].text()).toBe("05");
    expect(segs[1].text()).toBe("15");

    // Keyboard ArrowUp + Enter commits HH:MM:00
    await segs[0].trigger("keydown", { key: "ArrowUp" });
    await segs[0].trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted("change")?.[0]).toEqual(["06:15:00"]);

    // Popover has no seconds column and selects preset
    await wrapper.find("button.tp-icon-btn").trigger("click");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true);
    expect(wrapper.find('[data-col="seconds"]').exists()).toBe(false);

    const preset = wrapper.findAll("button.tp-chip").find((b) => b.text() === "08:00");
    expect(preset).toBeTruthy();
    await preset!.trigger("click");

    const confirmBtn = wrapper.findAll(".tp-foot__actions button")[1];
    await confirmBtn.trigger("click");
    expect(wrapper.emitted("change")?.[1]).toEqual(["08:00:00"]);
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
  });

  it("DateTimeInput supports segmented input and calendar + HH:MM popover", async () => {
    const wrapper = mount(DateTimeInput, {
      props: { modelValue: "2026-12-12 09:30:00", ariaLabel: "Next Run" },
      global: { stubs: { Teleport: true } },
    });

    // 5 segments: YYYY, MM, DD, HH, MM (no seconds)
    const segs = wrapper.findAll(".tp-seg");
    expect(segs).toHaveLength(5);
    expect(segs.map((s) => s.text())).toEqual(["2026", "12", "12", "09", "30"]);

    await wrapper.find("button.tp-icon-btn").trigger("click");
    expect(wrapper.find(".tp-cal").exists()).toBe(true);
    expect(wrapper.find('[data-col="seconds"]').exists()).toBe(false);

    const hourBtn = wrapper.findAll('[data-col="hours"] button')[14];
    await hourBtn.trigger("click");

    const confirmBtn = wrapper.findAll(".tp-foot__actions button")[1];
    await confirmBtn.trigger("click");
    expect(wrapper.emitted("change")?.[0]).toEqual(["2026-12-12 14:30:00"]);
  });

  it("TimeDeltaInput supports segmented input and day/hour/minute popover without seconds", async () => {
    const wrapper = mount(TimeDeltaInput, {
      props: { modelValue: "00 00:30:00", ariaLabel: "Interval" },
      global: { stubs: { Teleport: true } },
    });

    // 3 segments: D, HH, MM (no seconds)
    const segs = wrapper.findAll(".tp-seg");
    expect(segs).toHaveLength(3);
    expect(segs.map((s) => s.text())).toEqual(["0", "00", "30"]);

    await wrapper.find("button.tp-icon-btn").trigger("click");
    expect(wrapper.find('[data-col="seconds"]').exists()).toBe(false);
    const preset1d = wrapper.findAll("button.tp-chip").find((b) => b.text() === "1d");
    expect(preset1d).toBeTruthy();
    await preset1d!.trigger("click");

    const confirmBtn = wrapper.findAll(".tp-foot__actions button")[1];
    await confirmBtn.trigger("click");
    expect(wrapper.emitted("change")?.[0]).toEqual(["01 00:00:00"]);
  });
});
