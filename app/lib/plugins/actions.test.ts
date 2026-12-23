import { expect, test } from "nsh/test";
import { findShortcutConflicts, formatShortcut, keysToShortcut, normalizeShortcut } from "./actions";

test("normalizes shortcuts to nsh keystrokes", () => {
  expect(normalizeShortcut("cmd+shift+c")).toBe("mod+shift+c");
  expect(normalizeShortcut("Shift+Command+R")).toBe("mod+shift+r");
  expect(normalizeShortcut("option+ctrl+x")).toBe("ctrl+alt+x");
  expect(normalizeShortcut("mod+,")).toBe("mod+,");
  expect(normalizeShortcut("mod+space")).toBe("mod+space");
  expect(normalizeShortcut("mod+meta+a")).toBe("mod+a");
  expect(normalizeShortcut("shift")).toBeNull();
  expect(normalizeShortcut("mod+shift")).toBeNull();
  expect(normalizeShortcut("mod+hyper+x")).toBeNull();
  expect(normalizeShortcut("x")).toBeNull();
});

test("formats shortcuts for display", () => {
  expect(formatShortcut("mod+shift+r")).toBe("⇧⌘R");
  expect(formatShortcut("cmd+,")).toBe("⌘,");
  expect(formatShortcut("mod+space")).toBe("⌘Space");
  expect(formatShortcut("alt+escape")).toBe("⌥⎋");
  expect(formatShortcut("not a shortcut")).toBe("not a shortcut");
});

test("detects invalid, reserved and duplicate shortcuts", () => {
  const conflicts = findShortcutConflicts([
    { title: "设置", shortcut: "cmd+," },
    { title: "复制", shortcut: "mod+shift+c" },
    { title: "再复制", shortcut: "cmd+shift+c" },
    { title: "打开操作", shortcut: "mod+k" },
    { title: "坏键", shortcut: "mod+hyper+z" },
    { title: "没有快捷键" },
    { title: "全局", shortcut: "mod+shift+space" },
  ]);
  expect(conflicts).toEqual([
    { index: 2, title: "再复制", shortcut: "cmd+shift+c", reason: "duplicate" },
    { index: 3, title: "打开操作", shortcut: "mod+k", reason: "reserved" },
    { index: 4, title: "坏键", shortcut: "mod+hyper+z", reason: "invalid" },
    { index: 6, title: "全局", shortcut: "mod+shift+space", reason: "reserved" },
  ]);
});

test("accepts custom reserved shortcuts", () => {
  const conflicts = findShortcutConflicts(
    [
      { title: "甲", shortcut: "mod+j" },
      { title: "乙", shortcut: "mod+l" },
    ],
    ["cmd+l"],
  );
  expect(conflicts).toEqual([{ index: 1, title: "乙", shortcut: "mod+l", reason: "reserved" }]);
});


test("converts recorded keycaps to nsh keystrokes", () => {
  expect(keysToShortcut(["⌥", "Space"])).toBe("alt+space");
  expect(keysToShortcut(["⌘", "⇧", "V"])).toBe("mod+shift+v");
  expect(keysToShortcut(["⇧", "⌘", "C"])).toBe("mod+shift+c");
  expect(keysToShortcut(["⌃", "⌥", "X"])).toBe("ctrl+alt+x");
  expect(keysToShortcut(["⌘", ","])).toBe("mod+,");
  expect(keysToShortcut(["⌘", "↵"])).toBe("mod+enter");
  expect(keysToShortcut(["F5"])).toBe("f5");
  expect(keysToShortcut([])).toBeNull();
  expect(keysToShortcut(["⌘"])).toBeNull();
  expect(keysToShortcut(["⌘", "A", "B"])).toBeNull();
  expect(keysToShortcut(["⌘", "??"])).toBeNull();
});
