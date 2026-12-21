import { expect, test } from "nsh/test";
import { collectPackage, hashFiles, installPackage, readZip, textFile, type InstallFile, type InstallFs } from "./install";

const manifestJson = JSON.stringify({
  schema: 1,
  id: "com.example.demo",
  name: "demo",
  title: "Demo",
  description: "Demo plugin",
  author: "Example",
  version: "1.0.0",
  build: 1,
  icon: "icon.png",
  categories: ["Developer Tools"],
  runtime: { nsh: ">=0.10.0 <0.11.0" },
  commands: [{ name: "run", title: "Run", mode: "no-view", entry: "bundle.js" }],
  capabilities: {},
});

function makeZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(18, entry.data.byteLength, true);
    lv.setUint32(22, entry.data.byteLength, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    chunks.push(local, entry.data);
    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, entry.data.byteLength, true);
    cv.setUint32(24, entry.data.byteLength, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cd.set(name, 46);
    central.push(cd);
    offset += local.length + entry.data.byteLength;
  }
  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  chunks.push(...central, eocd);
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

class MemoryFs implements InstallFs {
  files = new Map<string, Uint8Array>();
  dirs = new Set<string>(["/plugins"]);
  failWrite = false;

  async exists(path: string) {
    return this.files.has(path) || this.dirs.has(path);
  }
  async mkdir(path: string) {
    const parts = path.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current += `/${part}`;
      this.dirs.add(current);
    }
  }
  async writeFile(path: string, data: Uint8Array) {
    if (this.failWrite) throw new Error("disk full");
    const parent = path.slice(0, path.lastIndexOf("/")) || "/";
    if (!this.dirs.has(parent)) throw new Error(`missing dir ${parent}`);
    this.files.set(path, data.slice());
  }
  async rename(from: string, to: string) {
    if (this.files.has(from)) {
      this.files.set(to, this.files.get(from)!);
      this.files.delete(from);
      return;
    }
    if (!this.dirs.has(from)) throw new Error(`missing ${from}`);
    for (const key of [...this.files.keys()]) {
      if (key.startsWith(`${from}/`)) {
        this.files.set(`${to}${key.slice(from.length)}`, this.files.get(key)!);
        this.files.delete(key);
      }
    }
    for (const key of [...this.dirs]) {
      if (key === from || key.startsWith(`${from}/`)) {
        this.dirs.delete(key);
        this.dirs.add(`${to}${key.slice(from.length)}`);
      }
    }
  }
  async unlink(path: string) {
    this.files.delete(path);
  }
  async rmdir(path: string) {
    this.dirs.delete(path);
  }
  async readdir(path: string) {
    const prefix = `${path}/`;
    const names = new Set<string>();
    for (const key of [...this.files.keys(), ...this.dirs]) {
      if (key.startsWith(prefix)) names.add(key.slice(prefix.length).split("/")[0]);
    }
    if (names.size === 0 && !this.dirs.has(path)) throw new Error("ENOENT");
    return [...names];
  }
}

test("reads zip archives and collects packages", () => {
  const zip = makeZip([
    { name: "demo/plugin.json", data: new TextEncoder().encode(manifestJson) },
    { name: "demo/bundle.js", data: new TextEncoder().encode("code") },
  ]);
  const entries = readZip(zip);
  expect(entries.length).toBe(2);
  const collected = collectPackage(entries);
  expect(collected.ok).toBe(true);
  if (collected.ok) {
    expect(collected.package.manifest.id).toBe("com.example.demo");
    expect(collected.package.rootDir).toBe("demo");
    expect(collected.package.files.map((file) => file.path).sort()).toEqual(["bundle.js", "plugin.json"]);
    expect(collected.package.hash).toBe(hashFiles(collected.package.files));
  }
  const traversal = collectPackage([{ path: "../evil.txt", bytes: new Uint8Array([1]) }]);
  expect(traversal.ok).toBe(false);
  const missing = collectPackage([textFile("readme.md", "hi")]);
  expect(missing.ok).toBe(false);
});

test("installs atomically and verifies hash", async () => {
  const files: InstallFile[] = [
    textFile("plugin.json", manifestJson),
    textFile("bundle.js", "console.log(1)"),
  ];
  const fs = new MemoryFs();
  fs.dirs.add("/plugins/com.example.demo");
  fs.files.set("/plugins/com.example.demo/old.txt", new Uint8Array([1]));
  const hash = hashFiles(files);
  const badHash = await installPackage(files, { root: "/plugins", fs, expectedHash: "deadbeef" });
  expect(badHash.ok).toBe(false);
  const installed = await installPackage(files, { root: "/plugins", fs, expectedHash: hash });
  expect(installed.ok).toBe(true);
  expect(fs.files.has("/plugins/com.example.demo/plugin.json")).toBe(true);
  expect(fs.files.has("/plugins/com.example.demo/old.txt")).toBe(false);
  for (const key of fs.dirs) expect(key.includes(".staging-") || key.includes(".backup-")).toBe(false);

  fs.failWrite = true;
  const failed = await installPackage(files, { root: "/plugins", fs });
  expect(failed.ok).toBe(false);
  expect(fs.files.has("/plugins/com.example.demo/plugin.json")).toBe(true);
  for (const key of fs.dirs) expect(key.includes(".staging-")).toBe(false);
});
