import { expect, test } from "nsh/test";
import { toNshCapabilities } from "./nsh-caps";

test("maps window kinds and filters menu-bar", () => {
  const caps = toNshCapabilities(
    { windows: { kinds: ["normal", "panel", "menu-bar"] } },
    { mode: "view" },
  );
  expect(caps.windows).toEqual({ kinds: ["normal", "panel"] });
});

test("drops interactive capabilities for background runs", () => {
  const caps = toNshCapabilities(
    {
      clipboard: true,
      picker: true,
      openUrl: true,
      notifications: true,
      network: { hosts: ["api.example.com"] },
      fs: { read: ["${dataDir}"], write: ["${dataDir}"] },
      host: ["reveal"],
      windows: { kinds: ["panel"] },
    },
    { mode: "no-view", background: true },
  );
  expect(caps.clipboard).toBe(undefined);
  expect(caps.picker).toBe(undefined);
  expect(caps.openUrl).toBe(undefined);
  expect(caps.notifications).toBe(true);
  expect(caps.network).toEqual({ hosts: ["api.example.com"] });
  expect(caps.fs).toEqual({ read: ["${dataDir}"], write: ["${dataDir}"] });
  expect(caps.windows).toBe(undefined);
  const hostRpcs = caps.host as string[];
  expect(hostRpcs).toContain("reveal");
  expect(hostRpcs).toContain("result");
  expect(hostRpcs).toContain("log");
  expect(hostRpcs).toContain("knock.run");
});

test("grants clipboard in background only with clipboardWatch", () => {
  const watched = toNshCapabilities(
    { clipboardWatch: true, storage: true },
    { mode: "service", background: true },
  );
  expect(watched.clipboard).toBe(true);
  const plain = toNshCapabilities({ clipboard: true }, { mode: "service", background: true });
  expect(plain.clipboard).toBe(undefined);
});

test("maps storage, webview, process and capability-scoped host RPCs", () => {
  const caps = toNshCapabilities(
    {
      storage: true,
      webview: { hosts: ["example.com"], input: true },
      process: { execute: ["ffmpeg"], env: ["HOME"] },
      screen: { capture: true, colorPick: true, input: true },
      selection: true,
      apps: true,
      secureStorage: true,
      clipboard: true,
      picker: true,
      host: ["reveal"],
    },
    { mode: "view" },
  );
  expect(caps.fs).toEqual({ read: ["${dataDir}", "${cacheDir}"], write: ["${dataDir}", "${cacheDir}"] });
  expect(caps.webview).toEqual({ hosts: ["example.com"], input: true });
  expect(caps.process).toEqual({ execute: ["ffmpeg"], env: ["HOME"] });
  const rpcs = caps.host as string[];
  for (const name of [
    "result",
    "log",
    "knock.run",
    "reveal",
    "clipboard.writeFiles",
    "picker.pickFiles",
    "picker.pickFolder",
    "context.selectedText",
    "context.finderItems",
    "context.frontApp",
    "context.frontWindow",
    "apps.list",
    "apps.icon",
    "secureStorage.get",
    "secureStorage.set",
    "secureStorage.delete",
    "screen.displays",
    "screen.cursor",
    "screen.capture",
    "screen.colorPick",
    "screen.keyboardTap",
    "screen.mouseMove",
    "screen.mouseClick",
    "screen.mouseDrag",
  ]) {
    expect(rpcs).toContain(name);
  }
  const background = toNshCapabilities(
    { storage: true, selection: true, apps: true, secureStorage: true, webview: { hosts: ["example.com"] }, screen: { capture: true }, clipboard: true },
    { mode: "no-view", background: true },
  );
  expect(background.host).toEqual(["result", "log", "knock.run", "secureStorage.get", "secureStorage.set", "secureStorage.delete"]);
  expect(background.webview).toBe(undefined);
  expect(background.fs).toEqual({ read: ["${dataDir}", "${cacheDir}"], write: ["${dataDir}", "${cacheDir}"] });
});

test("grants screen RPCs by declared screen scope", () => {
  const info = toNshCapabilities({ screen: {} }, { mode: "view" });
  expect(info.host).toContain("screen.displays");
  expect(info.host).toContain("screen.cursor");
  expect(info.host).not.toContain("screen.capture");
  expect(info.host).not.toContain("screen.keyboardTap");
  const capture = toNshCapabilities({ screen: { capture: true } }, { mode: "view" });
  expect(capture.host).toContain("screen.capture");
  expect(capture.host).not.toContain("screen.colorPick");
  const input = toNshCapabilities({ screen: { input: true } }, { mode: "view" });
  expect(input.host).toContain("screen.keyboardTap");
  expect(input.host).toContain("screen.mouseDrag");
  expect(input.host).not.toContain("screen.capture");
});
