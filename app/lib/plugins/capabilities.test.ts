import { expect, test } from "nsh/test";
import {
  capabilityAllowsBackground,
  capabilitySummary,
  normalizeCapabilities,
  permissionsForManifest,
} from "./capabilities";

test("normalizes enabled capabilities and omits disabled booleans", () => {
  const value = normalizeCapabilities({
    clipboard: true,
    picker: false,
    network: { hosts: ["api.example.com"] },
    fs: { read: ["${dataDir}"], write: [] },
  });
  expect(value.clipboard).toBe(true);
  expect("picker" in value).toBe(false);
  expect(value.network).toEqual({ hosts: ["api.example.com"] });
});

test("summarizes capability risk", () => {
  const summary = capabilitySummary({
    clipboard: true,
    picker: true,
    network: { hosts: ["api.example.com"] },
  });
  expect(summary.capabilities.map((item) => item.name)).toContain("clipboard");
  expect(summary.highestRisk).toBe("medium");
});

test("reports whether a capability may run in background", () => {
  expect(capabilityAllowsBackground("storage")).toBe(true);
  expect(capabilityAllowsBackground("clipboard")).toBe(false);
});

test("derives permissions and background restrictions from a manifest", () => {
  const result = permissionsForManifest({
    capabilities: { clipboard: true, storage: true, network: { hosts: ["api.example.com"] } },
    commands: [{ name: "sync", title: "Sync", mode: "no-view", entry: "sync.ts" }],
  });
  expect(result.highestRisk).toBe("medium");
  expect(result.disabledForBackground).toContain("clipboard");
  expect(result.disabledForBackground).not.toContain("storage");
  expect(result.summary.some((item) => item.includes("网络访问"))).toBe(true);
});

test("treats clipboard watch as a background-capable capability", () => {
  expect(capabilityAllowsBackground("clipboardWatch")).toBe(true);
  const result = permissionsForManifest({
    capabilities: { clipboardWatch: true, storage: true },
    commands: [{ name: "watch", title: "Watch", mode: "service", entry: "watch.tsx" }],
  });
  expect(result.capabilities.map((item) => item.name)).toContain("clipboardWatch");
  expect(result.disabledForBackground).not.toContain("clipboardWatch");
  expect(result.highestRisk).toBe("medium");
});

test("scales screen capability risk and description by declared scope", () => {
  const info = capabilitySummary({ screen: {} });
  expect(info.highestRisk).toBe("low");
  expect(info.capabilities[0].description).toContain("显示器");
  const capture = capabilitySummary({ screen: { capture: true } });
  expect(capture.highestRisk).toBe("medium");
  expect(capture.capabilities[0].description).toContain("屏幕截图");
  const input = capabilitySummary({ screen: { capture: true, input: true } });
  expect(input.highestRisk).toBe("high");
  expect(input.capabilities[0].description).toContain("模拟键鼠输入");
});
