import { expect, test } from "nsh/test";
import { parseUsage, recordUsage, serializeUsage, usageBoost } from "./usage";

test("parses usage tolerantly", () => {
  expect(parseUsage(null)).toEqual({});
  expect(parseUsage("{bad")).toEqual({});
  expect(parseUsage(JSON.stringify({ a: { count: 2, lastUsedAt: 100 }, b: { count: -1 }, c: "x" }))).toEqual({
    a: { count: 2, lastUsedAt: 100 },
  });
});

test("records usage and round-trips through serialization", () => {
  let store = recordUsage({}, "cmd:a", 1000);
  store = recordUsage(store, "cmd:a", 2000);
  expect(store["cmd:a"]).toEqual({ count: 2, lastUsedAt: 2000 });
  expect(parseUsage(serializeUsage(store))).toEqual(store);
});

test("boosts frequent and recent commands", () => {
  const now = 10 * 24 * 3_600_000;
  expect(usageBoost(undefined, now)).toBe(0);
  expect(usageBoost({ count: 3, lastUsedAt: now - 1000 }, now)).toBe(23);
  expect(usageBoost({ count: 50, lastUsedAt: now - 2 * 24 * 3_600_000 }, now)).toBe(28);
  expect(usageBoost({ count: 2, lastUsedAt: now - 30 * 24 * 3_600_000 }, now)).toBe(2);
});
