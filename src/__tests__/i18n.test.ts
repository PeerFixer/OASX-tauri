import { describe, expect, it } from "vitest";
import {
  currentLocale,
  dictionaries,
  mergeAdditionalTranslate,
  setLocale,
  t,
} from "@/i18n";

describe("i18n dictionary and remote merge", () => {
  it("loads migrated zh-CN and en-US dictionaries", async () => {
    expect(Object.keys(dictionaries["zh-CN"]).length).toBeGreaterThan(900);
    expect(Object.keys(dictionaries["en-US"]).length).toBeGreaterThan(900);

    await setLocale("zh-CN");
    expect(currentLocale.value).toBe("zh-CN");
    expect(t("scheduler")).toBe("调度器");

    await setLocale("en-US");
    expect(t("Log out")).toBe("Logout");

    await setLocale("zh-CN");
  });

  it("merges additional remote translations dynamically", async () => {
    mergeAdditionalTranslate({
      "zh-CN": { custom_plugin_key: "自定义插件任务" },
      "en-US": { custom_plugin_key: "Custom Plugin Task" },
    });

    await setLocale("zh-CN");
    expect(t("custom_plugin_key")).toBe("自定义插件任务");
    await setLocale("en-US");
    expect(t("custom_plugin_key")).toBe("Custom Plugin Task");
    await setLocale("zh-CN");
  });
});
