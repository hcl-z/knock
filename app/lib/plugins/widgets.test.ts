import { expect, test } from "nsh/test";
import { WIDGET_REFRESH_MAX_MS, WIDGET_REFRESH_MIN_MS, clampWidgetRefresh, createWidgetCache, widgetDimensions } from "./widgets";

test("maps widget sizes to dimensions", () => {
  expect(widgetDimensions(["medium", "small"])).toEqual({ width: 380, height: 180 });
  expect(widgetDimensions(["large"])).toEqual({ width: 380, height: 380 });
  expect(widgetDimensions([])).toEqual({ width: 180, height: 180 });
});

test("clamps widget refresh intervals", () => {
  expect(clampWidgetRefresh(1000)).toBe(WIDGET_REFRESH_MIN_MS);
  expect(clampWidgetRefresh(120_000)).toBe(120_000);
  expect(clampWidgetRefresh(WIDGET_REFRESH_MAX_MS * 2)).toBe(WIDGET_REFRESH_MAX_MS);
  expect(clampWidgetRefresh(Number.NaN)).toBe(WIDGET_REFRESH_MIN_MS);
});

test("caches widget data with ttl and capacity", () => {
  let time = 1000;
  const cache = createWidgetCache({ ttlMs: 100, maxEntries: 2, now: () => time });
  cache.set("a", { value: 1 });
  cache.set("b", { value: 2 });
  expect(cache.get<{ value: number }>("a")?.value).toBe(1);
  cache.set("c", { value: 3 });
  expect(cache.size()).toBe(2);
  expect(cache.get("a")).toBe(null);
  expect(cache.get<{ value: number }>("b")?.value).toBe(2);
  time += 200;
  expect(cache.get("a")).toBe(null);
  expect(cache.size()).toBe(0);
});
