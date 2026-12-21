import { expect, test } from "nsh/test";
import type { LoadedPlugin } from "./loader";
import { buildSkillRegistry, loadSkills, parseSkillDocument } from "./skills";

function plugin(skills: LoadedPlugin["package"]["manifest"]["skills"], capability = true): LoadedPlugin {
  const manifest = {
    schema: 1 as const,
    id: "com.example.skills",
    name: "skills",
    title: "Skills",
    description: "desc",
    author: "Example",
    version: "1.0.0",
    build: 1,
    icon: "icon.png",
    categories: ["Developer Tools"],
    runtime: { nsh: ">=0.10.0 <0.11.0" },
    commands: [{ name: "run", title: "Run", mode: "no-view" as const, entry: "run.ts" }],
    skills,
    capabilities: { skills: capability },
  };
  return {
    package: { manifest, manifestPath: "plugin.json", source: "builtin", builtin: true, installedAt: 0 },
    dir: "",
    bundles: {},
  };
}

test("parses SKILL.md front matter", () => {
  const parsed = parseSkillDocument("---\nname: review\n description: Code review\ntitle: Review\nversion: 1.2.0\n---\n# Steps\nDo it");
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.document.name).toBe("review");
    expect(parsed.document.description).toBe("Code review");
    expect(parsed.document.version).toBe("1.2.0");
    expect(parsed.document.body).toBe("# Steps\nDo it");
  }
  expect(parseSkillDocument("no header").ok).toBe(false);
  expect(parseSkillDocument("---\nname: only\n---\nbody").ok).toBe(false);
});

test("builds skill registry and loads files", async () => {
  const loaded = await loadSkills([plugin([{ name: "review", entry: "skills/review/SKILL.md", version: "1.0.0", title: "Review" }])], {
    readText: async () => "---\nname: review\ndescription: Review code\nversion: 2.0.0\n---\nbody",
  });
  expect(loaded.issues).toEqual([]);
  expect(loaded.skills[0].effectiveVersion).toBe("1.0.0");
  expect(loaded.skills[0].document.description).toBe("Review code");

  const missingCap = buildSkillRegistry([plugin([{ name: "x", entry: "a/SKILL.md" }], false)]);
  expect(missingCap.skills.length).toBe(0);
  expect(missingCap.issues[0]).toContain("skills");

  const failed = await loadSkills([plugin([{ name: "x", entry: "a/SKILL.md" }])], { readText: async () => null });
  expect(failed.skills.length).toBe(0);
  expect(failed.issues.length).toBe(1);
});
