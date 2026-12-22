import { expect, test } from "nsh/test";
import { parseMenuBarResult, parsePluginEffect } from "./result";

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
  expect(parsePluginEffect({ hideWindow: true, showWindow: true })).toEqual({ hideWindow: true, showWindow: true });
  expect(parsePluginEffect({ hideWindow: "yes" })).toBe(null);
});

test("parses extended effects with type checks", () => {
  expect(parsePluginEffect({ hud: { title: "已复制", message: "3 项" } })).toEqual({
    hud: { title: "已复制", message: "3 项" },
  });
  expect(parsePluginEffect({ hud: { title: "" } })).toBe(null);
  expect(parsePluginEffect({ openSettings: true })).toEqual({ openSettings: true });
  expect(
    parsePluginEffect({
      run: { command: "detail", pluginId: "com.example.a", arguments: { id: "1", flag: true }, context: { from: "x" }, background: true },
    }),
  ).toEqual({
    run: { command: "detail", pluginId: "com.example.a", arguments: { id: "1", flag: true }, context: { from: "x" }, background: true },
  });
  expect(parsePluginEffect({ run: { command: "x", arguments: { bad: 1 } } })).toBe(null);
  expect(parsePluginEffect({ run: { command: "" } })).toBe(null);
  expect(parsePluginEffect({ metadata: { subtitle: "已同步" } })).toEqual({ metadata: { subtitle: "已同步" } });
  expect(parsePluginEffect({ metadata: { subtitle: null } })).toEqual({ metadata: { subtitle: null } });
  expect(parsePluginEffect({ metadata: { subtitle: 1 } })).toBe(null);
  expect(parsePluginEffect({ notify: { title: "同步完成", body: "3 个文件", id: "sync" } })).toEqual({
    notify: { title: "同步完成", body: "3 个文件", id: "sync" },
  });
  expect(parsePluginEffect({ notify: { title: "" } })).toBe(null);
  expect(
    parsePluginEffect({
      close: true,
      hud: { title: "ok" },
      run: { command: "next" },
      unknown: { a: 1 },
    }),
  ).toEqual({ close: true, hud: { title: "ok" }, run: { command: "next" } });
});

test("parses menu-bar result with nested menu", () => {
  expect(parseMenuBarResult(null)).toBe(null);
  expect(parseMenuBarResult({})).toBe(null);
  expect(
    parseMenuBarResult({
      title: "同步中",
      icon: "icon.png",
      tooltip: "JSON 工具",
      menu: [
        { id: "sync", title: "立即同步", shortcut: "mod+r" },
        { id: "bad" },
        { id: "more", title: "更多", items: [{ id: "pin", title: "置顶", checked: true, disabled: false }] },
      ],
      extra: 1,
    }),
  ).toEqual({
    title: "同步中",
    icon: "icon.png",
    tooltip: "JSON 工具",
    menu: [
      { id: "sync", title: "立即同步", shortcut: "mod+r" },
      { id: "more", title: "更多", items: [{ id: "pin", title: "置顶", checked: true, disabled: false }] },
    ],
  });
});
