import { expect, test } from "nsh/test";
import { getMarketPlugin, parseMarketIndex, planMarketInstall, searchMarket } from "./market";

const hash = "a".repeat(64);
const indexJson = {
  version: 1,
  plugins: [
    {
      id: "com.example.tinypng",
      name: "tinypng",
      title: "TinyPNG 压缩图片",
      description: "压缩图片",
      author: "Example",
      version: "1.2.0",
      build: 2,
      categories: ["Photos"],
      keywords: ["图片", "compress"],
      permissions: ["网络访问"],
      downloadUrl: "https://market.example.com/tinypng.zip",
      hash,
    },
    {
      id: "com.example.json",
      name: "json",
      title: "Format JSON",
      description: "格式化 JSON",
      author: "Example",
      version: "1.0.0",
      build: 1,
      categories: ["Developer Tools"],
      downloadUrl: "https://market.example.com/json.zip",
      hash,
    },
  ],
};

test("parses and searches market index with pinyin", () => {
  const parsed = parseMarketIndex(JSON.stringify(indexJson));
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(searchMarket(parsed.index, "yasuotupian")[0].id).toBe("com.example.tinypng");
  expect(searchMarket(parsed.index, "json")[0].id).toBe("com.example.json");
  expect(searchMarket(parsed.index, "", { category: "Photos" }).length).toBe(1);
  expect(getMarketPlugin(parsed.index, "com.example.tinypng")?.version).toBe("1.2.0");
  const bad = parseMarketIndex({
    version: 1,
    plugins: [{ ...indexJson.plugins[0], downloadUrl: "http://insecure.example.com/x.zip" }],
  });
  expect(bad.ok).toBe(false);
  const badHash = parseMarketIndex({ version: 1, plugins: [{ ...indexJson.plugins[0], hash: "short" }] });
  expect(badHash.ok).toBe(false);
  expect(parseMarketIndex({ version: 1, plugins: [{ ...indexJson.plugins[0], downloadUrl: "http://127.0.0.1:8123/x.zip" }] }).ok).toBe(true);
  const signed = parseMarketIndex({
    version: 1,
    plugins: [{ ...indexJson.plugins[0], signatures: [{ keyId: "root-1", algorithm: "ed25519", value: "sig" }] }],
  });
  expect(signed.ok && signed.index.plugins[0].signatures?.length).toBe(1);
  expect(parseMarketIndex({ version: 1, plugins: [{ ...indexJson.plugins[0], signatures: [{ keyId: "x" }] }] }).ok).toBe(false);
});

test("plans market installs, updates and downgrades", () => {
  const parsed = parseMarketIndex(indexJson);
  if (!parsed.ok) return;
  const entry = parsed.index.plugins[0];
  expect(planMarketInstall(entry, null)).toMatchObject({ ok: true, action: "install" });
  expect(planMarketInstall(entry, { version: "1.1.0", build: 1 })).toMatchObject({ ok: true, action: "update" });
  expect(planMarketInstall(entry, { version: "1.2.0", build: 2 })).toMatchObject({ ok: true, action: "reinstall" });
  expect(planMarketInstall(entry, { version: "2.0.0", build: 1 }).ok).toBe(false);
  expect(planMarketInstall(entry, { version: "2.0.0", build: 1 }, { allowDowngrade: true }).ok).toBe(true);
});
