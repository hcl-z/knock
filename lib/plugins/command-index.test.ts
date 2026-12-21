import { expect, test } from "nsh/test";
import { buildCommandIndex, commandsForTrigger, matchCommands, matchPlugins } from "./command-index";
import type { PluginRecord } from "./types";

const plugin: PluginRecord = {
  id: "com.example.git",
  name: "Git Tools",
  version: "1.0.0",
  build: 1,
  icon: "git.png",
  manifestPath: "plugin.json",
  source: "builtin",
  builtin: true,
  enabled: true,
  installedAt: 0,
  commands: [
    {
      name: "search",
      title: "Search Repositories",
      mode: "view",
      entry: "search.tsx",
      keywords: ["github", "repo"],
      triggers: [{ type: "keyword", value: "repo" }],
    },
    {
      name: "sync",
      title: "Sync Repositories",
      mode: "no-view",
      entry: "sync.ts",
      triggers: [{ type: "files", extensions: ["git"] }],
    },
  ],
};

test("builds one indexed command per command entry", () => {
  const commands = buildCommandIndex([plugin]);
  expect(commands.length).toBe(2);
  expect(commands[0].id).toBe("com.example.git:search");
  expect(commands[0].icon).toBe("git.png");
});

test("matches title and keyword with ranked results", () => {
  const commands = buildCommandIndex([plugin]);
  const results = matchCommands(commands, "github");
  expect(results[0].id).toBe("com.example.git:search");
  expect(results[0].matchedBy).toBe("keyword");
});

test("filters commands by trigger type", () => {
  const commands = buildCommandIndex([plugin]);
  expect(commandsForTrigger(commands, "files")[0].id).toBe("com.example.git:sync");
  expect(commandsForTrigger(commands, "image").length).toBe(0);
});

test("matches Chinese titles by full pinyin and initials", () => {
  const chinese: PluginRecord = {
    ...plugin,
    id: "com.example.tinypng",
    name: "TinyPNG 压缩图片",
    commands: [
      { name: "compress", title: "压缩图片", mode: "view", entry: "compress.tsx", keywords: ["图片压缩"] },
    ],
  };
  const commands = buildCommandIndex([chinese]);
  expect(matchCommands(commands, "yasuotupian")[0]?.matchedBy).toBe("pinyin");
  expect(matchCommands(commands, "ystp")[0]?.id).toBe("com.example.tinypng:compress");
  expect(matchCommands(commands, "tupian")[0]?.id).toBe("com.example.tinypng:compress");
});

test("ranks used commands by recency and frequency", () => {
  const commands = buildCommandIndex([plugin]);
  const now = 1_000_000_000;
  const usage = {
    "com.example.git:search": { count: 5, lastUsedAt: now - 1000 },
    "com.example.git:sync": { count: 1, lastUsedAt: now - 30 * 24 * 3_600_000 },
  };
  const recent = matchCommands(commands, "", { usage, now });
  expect(recent[0].id).toBe("com.example.git:search");
  const query = matchCommands(commands, "repo", { usage, now });
  expect(query[0].id).toBe("com.example.git:search");
});

test("matches plugin names by title, keyword and pinyin", () => {
  const plugins = [
    { id: "com.example.tinypng", title: "TinyPNG 压缩图片", description: "压缩图片", keywords: ["图片压缩"] },
    { id: "com.example.git", title: "Git Tools", description: "Git helper", keywords: ["github"] },
  ];
  expect(matchPlugins(plugins, "")).toEqual([]);
  expect(matchPlugins(plugins, "yasuotupian")[0]?.pluginId).toBe("com.example.tinypng");
  expect(matchPlugins(plugins, "github")[0]?.pluginId).toBe("com.example.git");
});

test("can disable pinyin matching", () => {
  const chinese: PluginRecord = {
    ...plugin,
    id: "com.example.tinypng",
    name: "TinyPNG 压缩图片",
    commands: [{ name: "compress", title: "压缩图片", mode: "view", entry: "compress.tsx", keywords: ["图片压缩"] }],
  };
  const commands = buildCommandIndex([chinese]);
  expect(matchCommands(commands, "ystp", { pinyin: false }).length).toBe(0);
  expect(matchCommands(commands, "ystp").length).toBe(1);
  expect(matchPlugins([{ id: "com.example.tinypng", title: "压缩图片" }], "ystp", { pinyin: false }).length).toBe(0);
});

test("leaves service commands out of the launcher index", () => {
  const withService: PluginRecord = {
    ...plugin,
    commands: [
      ...plugin.commands,
      { name: "watch", title: "Clipboard Watch", mode: "service", entry: "watch.tsx" },
    ],
  };
  const commands = buildCommandIndex([withService]);
  expect(commands.map((command) => command.id)).not.toContain("com.example.git:watch");
});
