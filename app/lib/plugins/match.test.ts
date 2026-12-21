import { expect, test } from "nsh/test";
import { foldText, matchEntries, type MatchEntry } from "./match";

function entry(partial: Partial<MatchEntry> & { key: string; title: string }): MatchEntry {
  return { kind: "command", ...partial };
}

test("folds case, width, diacritics and format characters", () => {
  expect(foldText("Format JSON")).toBe("format json");
  expect(foldText("ＦＯＲＭＡＴ")).toBe("format");
  expect(foldText("café")).toBe("cafe");
  expect(foldText("for​mat")).toBe("format");
  expect(foldText("  a   b  ")).toBe("a b");
});

test("ranks exact over prefix over word over substring over subsequence", () => {
  const entries = [
    entry({ key: "sub", title: "xjsonx" }),
    entry({ key: "subseq", title: "j_x_s_o_n" }),
    entry({ key: "word", title: "format json" }),
    entry({ key: "prefix", title: "json format" }),
    entry({ key: "exact", title: "json" }),
  ];
  const hits = matchEntries(entries, "json");
  expect(hits.map((hit) => hit.key)).toEqual(["exact", "prefix", "word", "sub", "subseq"]);
  expect(hits.map((hit) => hit.quality)).toEqual(["exact", "prefix", "word", "substring", "subsequence"]);
});

test("exact keyword outranks title prefix", () => {
  const entries = [
    entry({ key: "title-prefix", title: "json tools" }),
    entry({ key: "keyword-exact", title: "Format", keywords: ["json"] }),
  ];
  const hits = matchEntries(entries, "json");
  expect(hits[0].key).toBe("keyword-exact");
  expect(hits[0].matchedBy).toBe("keyword");
  expect(hits[0].quality).toBe("exact");
});

test("word boundaries cover separators, camel case and digits", () => {
  const entries = [
    entry({ key: "camel", title: "CodeRunner" }),
    entry({ key: "digit", title: "App2Go" }),
    entry({ key: "plain", title: "myrunner" }),
  ];
  const hits = matchEntries(entries, "runner");
  expect(hits.map((hit) => hit.key)).toEqual(["camel", "plain"]);
  expect(hits[0].quality).toBe("word");
  expect(hits[1].quality).toBe("substring");
  const digit = matchEntries(entries, "go");
  expect(digit.find((hit) => hit.key === "digit")?.quality).toBe("word");
});

test("takes the best field per entry and never returns duplicates", () => {
  const entries = [entry({ key: "a", title: "Format JSON", keywords: ["json", "formatter"] })];
  const hits = matchEntries(entries, "json");
  expect(hits.length).toBe(1);
  expect(hits[0].matchedBy).toBe("keyword");
  expect(hits[0].quality).toBe("exact");
});

test("sorts ties by kind, title length and title order", () => {
  const byKind = [
    entry({ key: "app", kind: "app", title: "Json" }),
    entry({ key: "plugin", kind: "plugin", title: "Json" }),
    entry({ key: "command-a", title: "Json" }),
    entry({ key: "command-b", title: "Json" }),
  ];
  expect(matchEntries(byKind, "json").map((hit) => hit.key)).toEqual([
    "command-a",
    "command-b",
    "plugin",
    "app",
  ]);
  expect(matchEntries([...byKind].reverse(), "json").map((hit) => hit.key)).toEqual([
    "command-a",
    "command-b",
    "plugin",
    "app",
  ]);
  const byLength = [entry({ key: "long", title: "xjsonx" }), entry({ key: "short", title: "xjson" })];
  expect(matchEntries(byLength, "json").map((hit) => hit.key)).toEqual(["short", "long"]);
});

test("pinyin matches full pinyin and initials below substring", () => {
  const entries = [
    entry({ key: "ascii", title: "ystp" }),
    entry({ key: "cn", title: "压缩图片" }),
  ];
  const full = matchEntries(entries, "yasuotupian");
  expect(full.map((hit) => hit.key)).toEqual(["cn"]);
  expect(full[0].matchedBy).toBe("pinyin");
  const initials = matchEntries(entries, "ystp");
  expect(initials[0].key).toBe("ascii");
  expect(initials.find((hit) => hit.key === "cn")?.quality).toBe("pinyin");
  expect(matchEntries([entry({ key: "cn", title: "压缩图片" })], "ystp", { pinyin: false }).length).toBe(0);
});

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test("fuzz: matching never throws and order is deterministic", () => {
  const random = seeded(42);
  const alphabet = [..."abcXYZ_- 0{}[]图片压缩😀é"];
  const word = (length: number) => {
    let text = "";
    for (let index = 0; index < length; index += 1) text += alphabet[Math.floor(random() * alphabet.length)];
    return text;
  };
  const entries: MatchEntry[] = [];
  for (let index = 0; index < 200; index += 1) {
    entries.push({
      key: `k${index}`,
      kind: index % 3 === 0 ? "command" : index % 3 === 1 ? "plugin" : "app",
      title: word(1 + Math.floor(random() * 12)),
      subtitle: random() > 0.5 ? word(4) : undefined,
      keywords: random() > 0.5 ? [word(2), word(5)] : undefined,
    });
  }
  for (let round = 0; round < 50; round += 1) {
    const query = word(1 + Math.floor(random() * 4));
    const first = matchEntries(entries, query).map((hit) => hit.key);
    const second = matchEntries(entries, query).map((hit) => hit.key);
    expect(first).toEqual(second);
    expect(new Set(first).size).toBe(first.length);
  }
});
