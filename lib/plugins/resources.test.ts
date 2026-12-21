import { expect, test } from "nsh/test";
import type { LoadedPlugin } from "./loader";
import {
  buildResourceRegistry,
  buildResourceUri,
  createResourceCache,
  parseResourceUri,
  readResource,
  type ResourceProvider,
} from "./resources";

function plugin(resources: boolean, capability = true): LoadedPlugin {
  const manifest = {
    schema: 1 as const,
    id: "com.example.notes",
    name: "notes",
    title: "Notes",
    description: "desc",
    author: "Example",
    version: "1.0.0",
    build: 1,
    icon: "icon.png",
    categories: ["Developer Tools"],
    runtime: { nsh: ">=0.10.0 <0.11.0" },
    commands: [{ name: "run", title: "Run", mode: "no-view" as const, entry: "run.ts" }],
    ...(resources ? { resources: { entry: "src/resources.ts" } } : {}),
    capabilities: { resources: capability },
  };
  return {
    package: { manifest, manifestPath: "plugin.json", source: "builtin", builtin: true, installedAt: 0 },
    dir: "",
    bundles: resources ? { resources: "code" } : {},
  };
}

test("parses and builds plugin URIs safely", () => {
  expect(parseResourceUri("plugin://com.example.notes/note/123")).toEqual({
    uri: "plugin://com.example.notes/note/123",
    pluginId: "com.example.notes",
    path: "note/123",
  });
  expect(parseResourceUri("https://example.com/x")).toBe(null);
  expect(parseResourceUri("plugin://com.example.notes/a/%2e%2e/b")).toBe(null);
  expect(parseResourceUri("plugin://com.example.notes/")).toBe(null);
  expect(buildResourceUri("com.example.notes", "note/a b")).toBe("plugin://com.example.notes/note/a%20b");
});

test("builds resource registry and requires capability", () => {
  const registry = buildResourceRegistry([plugin(true)]);
  expect(registry.issues).toEqual([]);
  expect(registry.resources[0].bundle).toBe("code");
  const denied = buildResourceRegistry([plugin(true, false)]);
  expect(denied.resources.length).toBe(0);
  expect(denied.issues[0]).toContain("resources");
});

test("reads resources through provider with caching and errors", async () => {
  let calls = 0;
  const provider: ResourceProvider = async (request) => {
    calls += 1;
    if (request.path === "missing") return null;
    return { mimeType: "text/markdown", content: `# ${request.path}`, cacheTtlMs: 1000 };
  };
  const cache = createResourceCache({ ttlMs: 1000 });
  const plugins = [plugin(true)];
  const first = await readResource("plugin://com.example.notes/note/1", { plugins, provider, cache });
  expect(first.ok && first.cached).toBe(false);
  expect(first.ok && first.content.content).toBe("# note/1");
  const second = await readResource("plugin://com.example.notes/note/1", { plugins, provider, cache });
  expect(second.ok && second.cached).toBe(true);
  expect(calls).toBe(1);

  const missing = await readResource("plugin://com.example.notes/missing", { plugins, provider, cache });
  expect(missing.ok).toBe(false);
  expect(!missing.ok && missing.code).toBe("not-found");

  const bad = await readResource("plugin://com.example.notes/%2e%2e/x", { plugins, provider, cache });
  expect(!bad.ok && bad.code).toBe("invalid-uri");

  const denied = await readResource("plugin://com.example.notes/note/1", { plugins: [plugin(true, false)], provider, cache });
  expect(!denied.ok && denied.code).toBe("capability-denied");

  const unknown = await readResource("plugin://com.example.other/x", { plugins, provider, cache });
  expect(!unknown.ok && unknown.code).toBe("not-found");
});

test("cancels and times out resource reads", async () => {
  const plugins = [plugin(true)];
  const slow: ResourceProvider = (request) =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ mimeType: "text/plain", content: "late" }), 50);
      request.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve(null);
      });
    });
  const timedOut = await readResource("plugin://com.example.notes/slow", { plugins, provider: slow, timeoutMs: 5 });
  expect(!timedOut.ok && timedOut.code).toBe("timeout");
  const controller = new AbortController();
  controller.abort();
  const cancelled = await readResource("plugin://com.example.notes/slow", { plugins, provider: slow }, controller.signal);
  expect(!cancelled.ok && cancelled.code).toBe("cancelled");
});
