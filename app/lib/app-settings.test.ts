import { expect, test } from "nsh/test";
import { DEFAULT_APP_SETTINGS, parseAppSettings, serializeAppSettings } from "./app-settings";

test("parses app settings tolerantly", () => {
  expect(parseAppSettings(null)).toEqual(DEFAULT_APP_SETTINGS);
  expect(parseAppSettings("{bad")).toEqual(DEFAULT_APP_SETTINGS);
  expect(parseAppSettings(JSON.stringify({ dismissOnBlur: false, pinyinSearch: "x" }))).toEqual({
    dismissOnBlur: false,
    pinyinSearch: true,
  });
  expect(parseAppSettings(serializeAppSettings({ dismissOnBlur: false, pinyinSearch: false }))).toEqual({
    dismissOnBlur: false,
    pinyinSearch: false,
  });
});
