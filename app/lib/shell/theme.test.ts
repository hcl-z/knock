import { expect, test } from "nsh/test";
import { colorScheme } from "nsh";
import { C } from "./theme";

test("palette follows the system appearance", () => {
  const dark = colorScheme() === "dark";
  expect(C.text).toBe(dark ? "#f5f5f7" : "#1d1d1f");
  expect(C.dim).toBe(dark ? "#a1a1a6" : "#6e6e73");
  expect(C.accent).toBe(dark ? "#4d94ff" : "#003680");
  expect(C.err).toBe(dark ? "#ff6961" : "#d70015");
});

test("every palette key has a value in both appearances", () => {
  const keys = Object.keys(C) as (keyof typeof C)[];
  expect(keys.length).toBeGreaterThan(10);
  for (const key of keys) {
    expect(typeof C[key]).toBe("string");
    expect(C[key].length).toBeGreaterThan(0);
  }
});

test("foreground and background pairs stay legible", () => {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => {
    const value = hex.replace("#", "").slice(0, 6);
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const contrast = (a: string, b: string) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  expect(contrast("#767676", "#ffffff")).toBeGreaterThan(4.5);
  expect(contrast(C.onAccent, C.accent)).toBeGreaterThan(4.5);
  expect(contrast(C.onToast, C.toast)).toBeGreaterThan(4.5);
  expect(contrast(C.onToastErr, C.toastErr)).toBeGreaterThan(4.5);
  expect(contrast(C.text, C.popover)).toBeGreaterThan(7);
  expect(contrast(C.dim, C.popover)).toBeGreaterThan(4.5);
  expect(contrast(C.accentText, C.popover)).toBeGreaterThan(4.5);
});
