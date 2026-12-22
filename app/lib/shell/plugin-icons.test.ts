import { expect, test } from "nsh/test";
import type { LoadedPlugin } from "../plugins/loader";
import { pluginIconImages, pluginGlyph, resolvePluginIcon } from "./plugin-icons";

function devPluginWithIcon(icon: string) {
  return {
    package: {
      manifest: { id: "com.example.icon", version: "1.0.0", build: 1, icon, commands: [] },
      manifestPath: "",
      source: "dev" as const,
      installedAt: 0,
    },
    dir: "",
    bundles: {},
    dev: { url: "http://127.0.0.1:1234", token: "tok", revision: 7, error: null },
  } as unknown as LoadedPlugin;
}

test("resolves lucide, mapped emoji, urls and glyphs", () => {
  expect(resolvePluginIcon(null, "lucide:clipboard-list")).toEqual({ kind: "icon", name: "clipboard-list" });
  expect(resolvePluginIcon(null, "{ }")).toEqual({ kind: "icon", name: "braces" });
  expect(resolvePluginIcon(null, "📸")).toEqual({ kind: "glyph", text: "📸" });
  expect(resolvePluginIcon(null, "https://example.com/i.png")).toEqual({ kind: "image", src: "https://example.com/i.png" });
  expect(resolvePluginIcon(null, "data:image/png;base64,AAAA")).toEqual({ kind: "image", src: "data:image/png;base64,AAAA" });
  expect(resolvePluginIcon(null, "assets/compress/src/assets/tinypng.png")).toEqual({ kind: "glyph", text: "T" });
  expect(pluginGlyph("")).toBe("?");
});

test("loads a dev plugin asset icon as a data url", async () => {
  const plugin = devPluginWithIcon("assets/compress/icon.png");
  const original = globalThis.fetch;
  const requested: string[] = [];
  globalThis.fetch = (async (input: string) => {
    requested.push(String(input));
    return {
      ok: true,
      headers: { get: () => "image/png" },
      arrayBuffer: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer,
    };
  }) as unknown as typeof fetch;
  try {
    expect(resolvePluginIcon(plugin, plugin.package.manifest.icon)).toEqual({ kind: "glyph", text: "I" });
    let src: string | null = null;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const spec = resolvePluginIcon(plugin, plugin.package.manifest.icon);
      if (spec.kind === "image") {
        src = spec.src;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(requested).toContain("http://127.0.0.1:1234/t/tok/r/7/assets/compress/icon.png");
    expect(src).toBe("data:image/png;base64,iVBORw==");
    expect(Object.keys(pluginIconImages()).length).toBeGreaterThan(0);
  } finally {
    globalThis.fetch = original;
  }
});
