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
  expect(caps.host).toEqual(["reveal", "result"]);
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
