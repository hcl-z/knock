import { expect, test } from "nsh/test";
import { DEFAULT_APP_SETTINGS, parseAppSettings, serializeAppSettings } from "./app-settings";

test("parses app settings tolerantly", () => {
  expect(parseAppSettings(null)).toEqual(DEFAULT_APP_SETTINGS);
  expect(parseAppSettings("{bad")).toEqual(DEFAULT_APP_SETTINGS);
  expect(parseAppSettings(JSON.stringify({ dismissOnBlur: false, pinyinSearch: "x" }))).toEqual({
    ...DEFAULT_APP_SETTINGS,
    dismissOnBlur: false,
    pinyinSearch: true,
  });
  expect(parseAppSettings(serializeAppSettings({ ...DEFAULT_APP_SETTINGS, dismissOnBlur: false, pinyinSearch: false }))).toEqual({
    ...DEFAULT_APP_SETTINGS,
    dismissOnBlur: false,
    pinyinSearch: false,
  });
});

test("glass effect setting defaults to on and tolerates other values", () => {
  expect(DEFAULT_APP_SETTINGS.glassEffect).toBe(true);
  expect(parseAppSettings(JSON.stringify({})).glassEffect).toBe(true);
  expect(parseAppSettings(JSON.stringify({ glassEffect: false })).glassEffect).toBe(false);
  expect(parseAppSettings(JSON.stringify({ glassEffect: "off" })).glassEffect).toBe(true);
});
