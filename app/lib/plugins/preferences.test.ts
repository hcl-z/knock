import { expect, test } from "nsh/test";
import {
  emptyPreferenceStore,
  isSecurePreference,
  parsePreferenceStore,
  preferenceDefinitions,
  scopedValues,
  serializePreferenceStore,
  withScopedValue,
} from "./preferences";

test("parses stores tolerantly", () => {
  expect(parsePreferenceStore(null)).toEqual(emptyPreferenceStore());
  expect(parsePreferenceStore("not json")).toEqual(emptyPreferenceStore());
  const parsed = parsePreferenceStore(
    JSON.stringify({
      version: 1,
      plugins: {
        "com.example.a": {
          values: { indent: "2", bad: 5 },
          commands: { run: { indent: "4" } },
        },
      },
    }),
  );
  expect(parsed.plugins["com.example.a"].values).toEqual({ indent: "2" });
  expect(parsed.plugins["com.example.a"].commands.run).toEqual({ indent: "4" });
  expect(parsePreferenceStore(serializePreferenceStore(parsed))).toEqual(parsed);
});

test("command values override plugin values", () => {
  let store = emptyPreferenceStore();
  store = withScopedValue(store, "com.example.a", null, "indent", "2");
  store = withScopedValue(store, "com.example.a", null, "deep", true);
  expect(scopedValues(store, "com.example.a", "run")).toEqual({ indent: "2", deep: true });
  store = withScopedValue(store, "com.example.a", "run", "indent", "4");
  expect(scopedValues(store, "com.example.a", "run")).toEqual({ indent: "4", deep: true });
  expect(scopedValues(store, "com.example.a", "other")).toEqual({ indent: "2", deep: true });
  expect(scopedValues(store, "com.example.other", "run")).toEqual({});
});

test("withScopedValue does not mutate the previous store", () => {
  const before = withScopedValue(emptyPreferenceStore(), "com.example.a", null, "indent", "2");
  const after = withScopedValue(before, "com.example.a", null, "indent", "4");
  expect(scopedValues(before, "com.example.a")).toEqual({ indent: "2" });
  expect(scopedValues(after, "com.example.a")).toEqual({ indent: "4" });
});

test("merges plugin and command preference definitions", () => {
  const definitions = preferenceDefinitions(
    {
      preferences: [
        { name: "indent", title: "缩进", type: "text", default: "2" },
        { name: "token", title: "Token", type: "password" },
      ],
    },
    { preferences: [{ name: "indent", title: "缩进", type: "text", default: "4" }] },
  );
  expect(definitions.map((item) => item.name)).toEqual(["indent", "token"]);
  expect(definitions[0].default).toBe("4");
  expect(isSecurePreference(definitions[1])).toBe(true);
  expect(isSecurePreference(definitions[0])).toBe(false);
});
