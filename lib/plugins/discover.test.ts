import { expect, test } from "nsh/test";
import { discoverManifest, recordsFromPackages } from "./discover";

const manifest = {
  schema: 1,
  id: "com.example.tools",
  name: "tools",
  title: "Tools",
  description: "Developer tools",
  author: "Example",
  version: "1.0.0",
  build: 1,
  icon: "icon.png",
  categories: ["Developer Tools"],
  runtime: { nsh: ">=0.10.0 <0.11.0" },
  commands: [{ name: "search", title: "Search", mode: "view", entry: "src/search.tsx" }],
  capabilities: { clipboard: true },
};

test("discovers a valid manifest", () => {
  const result = discoverManifest(manifest, {
    manifestPath: "/plugins/com.example.tools/plugin.json",
    source: "local",
    builtin: false,
    installedAt: 1,
  });
  expect(result.plugin?.manifest.id).toBe("com.example.tools");
  expect(result.issues.length).toBe(0);
});

test("reports validation errors and returns no plugin", () => {
  const result = discoverManifest({ ...manifest, id: "bad" }, {
    manifestPath: "/plugins/bad/plugin.json",
    source: "local",
    builtin: false,
    installedAt: 1,
  });
  expect(result.plugin).toBe(null);
  expect(result.issues.some((item) => item.message.includes("id.invalid"))).toBe(true);
});

test("maps packages to records", () => {
  const result = discoverManifest(manifest, {
    manifestPath: "/plugins/com.example.tools/plugin.json",
    source: "builtin",
    builtin: true,
    installedAt: 0,
  });
  const records = recordsFromPackages(result.plugin ? [result.plugin] : []);
  expect(records.length).toBe(1);
  expect(records[0].id).toBe("com.example.tools");
  expect(records[0].name).toBe("Tools");
  expect(records[0].builtin).toBe(true);
  expect(records[0].commands.length).toBe(1);
});
