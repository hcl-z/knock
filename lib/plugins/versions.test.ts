import { expect, test } from "nsh/test";
import { textFile, type InstallFs } from "./install";
import { compareVersions, installVersion, parseCurrent, rollbackVersion, serializeCurrent, type VersionFs } from "./versions";

function manifestJson(version: string, build: number) {
  return JSON.stringify({
    schema: 1,
    id: "com.example.demo",
    name: "demo",
    title: "Demo",
    description: "Demo plugin",
    author: "Example",
    version,
    build,
    icon: "icon.png",
    categories: ["Developer Tools"],
    runtime: { nsh: ">=0.10.0 <0.11.0" },
    commands: [{ name: "run", title: "Run", mode: "no-view", entry: "bundle.js" }],
    capabilities: {},
  });
}

function filesFor(version: string, build: number) {
  return [textFile("plugin.json", manifestJson(version, build)), textFile("bundle.js", `// ${version}`)];
}

class MemoryFs implements VersionFs {
  files = new Map<string, Uint8Array>();
  dirs = new Set<string>(["/plugins"]);

  async exists(path: string) {
    return this.files.has(path) || this.dirs.has(path);
  }
  async mkdir(path: string) {
    let current = "";
    for (const part of path.split("/").filter(Boolean)) {
      current += `/${part}`;
      this.dirs.add(current);
    }
  }
  async writeFile(path: string, data: Uint8Array) {
    const parent = path.slice(0, path.lastIndexOf("/")) || "/";
    if (!this.dirs.has(parent)) throw new Error(`missing dir ${parent}`);
    this.files.set(path, data.slice());
  }
  async readFile(path: string) {
    const value = this.files.get(path);
    if (!value) throw new Error(`missing file ${path}`);
    return value.slice();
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

test("compares versions and parses current pointers", () => {
  expect(compareVersions({ version: "1.2.0", build: 1 }, { version: "1.10.0", build: 1 })).toBe(-1);
  expect(compareVersions({ version: "2.0.0", build: 2 }, { version: "2.0.0", build: 1 })).toBe(1);
  expect(compareVersions({ version: "1.0.0", build: 1 }, { version: "1.0.0", build: 1 })).toBe(0);
  const record = { id: "com.example.demo", version: "1.0.0", build: 1, dir: "versions/1.0.0+1", hash: "abc", installedAt: 5 };
  expect(parseCurrent(serializeCurrent(record))).toEqual(record);
  expect(parseCurrent(JSON.stringify({ ...record, dir: "../evil" }))).toBe(null);
});

test("installs versions, rejects downgrades and rolls back", async () => {
  const fs = new MemoryFs();
  const first = await installVersion(filesFor("1.0.0", 1), { root: "/plugins", fs, nonce: "a" });
  expect(first.ok).toBe(true);
  if (first.ok) expect(first.record.dir).toBe("versions/1.0.0+1");
  const same = await installVersion(filesFor("1.0.0", 1), { root: "/plugins", fs, nonce: "b" });
  expect(same.ok).toBe(false);
  const second = await installVersion(filesFor("1.1.0", 1), { root: "/plugins", fs, nonce: "c" });
  expect(second.ok).toBe(true);
  const downgrade = await installVersion(filesFor("1.0.5", 1), { root: "/plugins", fs, nonce: "d" });
  expect(downgrade.ok).toBe(false);
  const third = await installVersion(filesFor("1.2.0", 1), { root: "/plugins", fs, nonce: "e", maxVersions: 2 });
  expect(third.ok).toBe(true);
  const currentRaw = new TextDecoder().decode(fs.files.get("/plugins/com.example.demo/current.json")!);
  expect(parseCurrent(currentRaw)?.version).toBe("1.2.0");
  expect([...fs.dirs].some((dir) => dir.endsWith("1.0.0+1"))).toBe(false);

  const rolled = await rollbackVersion("com.example.demo", { root: "/plugins", fs });
  expect(rolled.ok).toBe(true);
  if (rolled.ok) expect(rolled.record.version).toBe("1.1.0");
  const after = parseCurrent(new TextDecoder().decode(fs.files.get("/plugins/com.example.demo/current.json")!));
  expect(after?.version).toBe("1.1.0");
});
