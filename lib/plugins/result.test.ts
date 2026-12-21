import { expect, test } from "nsh/test";
import { parsePluginEffect } from "./result";

test("parses known effect fields and ignores everything else", () => {
  expect(parsePluginEffect(null)).toBe(null);
  expect(parsePluginEffect("close")).toBe(null);
  expect(parsePluginEffect([])).toBe(null);
  expect(parsePluginEffect({})).toBe(null);
  expect(parsePluginEffect({ close: true, unknown: 1 })).toEqual({ close: true });
  expect(
    parsePluginEffect({
      closeLauncher: true,
      restoreFocus: true,
      paste: true,
      toast: { text: "已复制", tone: "err" },
    }),
  ).toEqual({
    closeLauncher: true,
    restoreFocus: true,
    paste: true,
    toast: { text: "已复制", tone: "err" },
  });
  expect(parsePluginEffect({ toast: { text: "完成" } })).toEqual({ toast: { text: "完成", tone: "ok" } });
  expect(parsePluginEffect({ toast: { text: "完成", tone: "weird" } })).toEqual({ toast: { text: "完成", tone: "ok" } });
  expect(parsePluginEffect({ toast: { text: "" } })).toBe(null);
  expect(parsePluginEffect({ close: "yes", paste: 1 })).toBe(null);
});
