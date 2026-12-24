import { expect, test } from "nsh/test";
import type { LoadedPlugin } from "../plugins/loader";
import type { CommandRecord } from "../plugins/command-index";
import {
  actionsOpen,
  argumentForm,
  clipboardFiles,
  confirmation,
  dismissLauncher,
  dockOpen,
  droppedFiles,
  hideLauncher,
  isDismissSuppressed,
  pastedImage,
  pastedText,
  pluginCenterQuery,
  pluginCenterSelected,
  query,
  resetLauncher,
  selected,
  settingsPage,
  showLauncher,
  visible,
  view,
  withDismissSuppressed,
} from "./state";

function fill() {
  const plugin = {
    package: { manifest: { id: "p" }, manifestPath: "", source: "local", installedAt: 0 },
    dir: "",
    bundles: {},
  } as unknown as LoadedPlugin;
  const record = {
    id: "p:c",
    pluginId: "p",
    pluginName: "P",
    title: "C",
    icon: "",
    mode: "view",
    entry: "e",
    keywords: [],
    triggers: [],
    command: { name: "c", title: "C", entry: "e", mode: "view" },
  } as unknown as CommandRecord;
  query.set("abc");
  selected.set(2);
  actionsOpen.set(true);
  dockOpen.set(true);
  confirmation.set({ title: "t", message: "m", confirmLabel: "ok", onConfirm: () => {} });
  argumentForm.set({
    record,
    plugin,
    source: "x",
    values: { a: "1" },
    error: null,
  });
  settingsPage.set({ plugin, scopes: [], draft: {}, error: null });
  droppedFiles.set([{ path: "/a", name: "a", type: "text/plain" }]);
  clipboardFiles.set([{ path: "/b", name: "b", type: "text/plain" }]);
  pastedImage.set({ url: "data:image/png;base64,", type: "image/png" });
  pastedText.set("hello");
  view.set("arguments");
  pluginCenterQuery.set("pc");
  pluginCenterSelected.set("p");
}

test("dismiss keeps the launcher scene", () => {
  fill();
  dismissLauncher();
  expect(visible()).toBe(false);
  expect(query()).toBe("abc");
  expect(selected()).toBe(2);
  expect(view()).toBe("arguments");
  expect(argumentForm()).not.toBeNull();
  expect(settingsPage()).not.toBeNull();
  expect(confirmation()).not.toBeNull();
  expect(actionsOpen()).toBe(true);
  expect(dockOpen()).toBe(true);
  expect(droppedFiles()).toHaveLength(1);
  expect(clipboardFiles()).toHaveLength(1);
  expect(pastedImage()).not.toBeNull();
  expect(pastedText()).toBe("hello");
  expect(pluginCenterQuery()).toBe("pc");
  expect(pluginCenterSelected()).toBe("p");
});

test("show keeps the scene", () => {
  fill();
  dismissLauncher();
  showLauncher();
  expect(visible()).toBe(true);
  expect(query()).toBe("abc");
  expect(view()).toBe("arguments");
  expect(argumentForm()).not.toBeNull();
  expect(settingsPage()).not.toBeNull();
  expect(pastedText()).toBe("hello");
});

test("hide resets the launcher scene", () => {
  fill();
  hideLauncher();
  expect(visible()).toBe(false);
  expect(query()).toBe("");
  expect(selected()).toBe(0);
  expect(view()).toBe("launcher");
  expect(argumentForm()).toBeNull();
  expect(confirmation()).toBeNull();
  expect(actionsOpen()).toBe(false);
  expect(dockOpen()).toBe(false);
  expect(droppedFiles()).toHaveLength(0);
  expect(clipboardFiles()).toHaveLength(0);
  expect(pastedImage()).toBeNull();
  expect(pastedText()).toBeNull();
  expect(pluginCenterQuery()).toBe("");
  expect(pluginCenterSelected()).toBeNull();
  expect(settingsPage()).toBeNull();
});

test("reset keeps the launcher visible and cleared", () => {
  fill();
  visible.set(true);
  resetLauncher();
  expect(visible()).toBe(true);
  expect(query()).toBe("");
  expect(view()).toBe("launcher");
});

test("withDismissSuppressed tracks nested async calls", async () => {
  expect(isDismissSuppressed()).toBe(false);
  await withDismissSuppressed(async () => {
    expect(isDismissSuppressed()).toBe(true);
    await withDismissSuppressed(async () => {
      expect(isDismissSuppressed()).toBe(true);
    });
    expect(isDismissSuppressed()).toBe(true);
  });
  expect(isDismissSuppressed()).toBe(false);
});
