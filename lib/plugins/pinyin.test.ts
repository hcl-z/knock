import { expect, test } from "nsh/test";
import { pinyinOf, pinyinScore } from "./pinyin";

test("converts Chinese text to full pinyin and initials", () => {
  expect(pinyinOf("微信")).toEqual({ full: "weixin", initials: "wx" });
  expect(pinyinOf("压缩图片")).toEqual({ full: "yasuotupian", initials: "ystp" });
  expect(pinyinOf("TinyPNG 压缩图片")).toEqual({ full: "tinypngyasuotupian", initials: "tinypngystp" });
});

test("matches full pinyin and initials", () => {
  expect(pinyinScore("weixin", "微信") !== null).toBe(true);
  expect(pinyinScore("wx", "微信") !== null).toBe(true);
  expect(pinyinScore("ystp", "压缩图片") !== null).toBe(true);
  expect(pinyinScore("abc", "微信")).toBe(null);
  expect(pinyinScore("微信", "微信")).toBe(null);
});
