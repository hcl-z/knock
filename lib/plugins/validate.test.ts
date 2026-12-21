import { expect, test } from "nsh/test";
import { validatePluginManifest } from "./validate";

const validManifest = {
  schema: 1,
  id: "com.example.tools",
  name: "tools",
  title: "Tools",
  description: "Developer tools",
  author: "Example",
  version: "1.2.3",
  build: 1,
  icon: "icon.png",
  categories: ["Developer Tools"],
  runtime: { nsh: ">=0.10.0 <0.11.0" },
  commands: [
    {
      name: "search",
      title: "Search",
      mode: "view",
      entry: "src/search.tsx",
      triggers: [{ type: "keyword", value: "search" }],
    },
  ],
  capabilities: {
    network: { hosts: ["api.example.com"] },
    fs: { read: ["${dataDir}"], write: ["${pluginDir}"] },
    host: ["reveal"],
  },
};

test("accepts a valid plugin manifest", () => {
  const result = validatePluginManifest(validManifest);
  expect(result.manifest?.id).toBe("com.example.tools");
  expect(result.issues.length).toBe(0);
});

test("rejects unsafe ids, entries, hosts, and file roots", () => {
  const result = validatePluginManifest({
    ...validManifest,
    id: "../plugin",
    commands: [{ ...validManifest.commands[0], entry: "../entry.tsx" }],
    capabilities: {
      network: { hosts: ["https://example.com/path"] },
      fs: { read: ["/Users/example"] },
    },
  });
  expect(result.manifest).toBe(null);
  expect(result.issues.map((item) => item.code)).toContain("id.invalid");
  expect(result.issues.map((item) => item.code)).toContain("network.host");
  expect(result.issues.map((item) => item.code)).toContain("fs.root");
});

test("accepts wildcard subdomain hosts", () => {
  const result = validatePluginManifest({
    ...validManifest,
    capabilities: { ...validManifest.capabilities, network: { hosts: ["*.example.com"] } },
  });
  expect(result.manifest).not.toBe(null);
});

test("rejects unsupported command modes and triggers", () => {
  const result = validatePluginManifest({
    ...validManifest,
    commands: [{ ...validManifest.commands[0], mode: "shell", triggers: [{ type: "clipboard" }] }],
  });
  expect(result.manifest).toBe(null);
  expect(result.issues.map((item) => item.code)).toContain("command.mode");
  expect(result.issues.map((item) => item.code)).toContain("trigger.type");
});

test("rejects duplicate commands and unsafe path segments", () => {
  const result = validatePluginManifest({
    ...validManifest,
    commands: [
      { name: "search", title: "Search", mode: "view", entry: "src/search.tsx" },
      { name: "search", title: "Search 2", mode: "view", entry: "src/search.tsx" },
      { name: "bad", title: "Bad", mode: "view", entry: "src/./hidden.tsx" },
      { name: "abs", title: "Abs", mode: "view", entry: "/etc/passwd" },
    ],
  });
  const codes = result.issues.map((item) => item.code);
  expect(codes).toContain("command.duplicate");
  expect(codes).toContain("entry.unsafe");
});

test("allows commands to share one entry file", () => {
  const result = validatePluginManifest({
    ...validManifest,
    commands: [
      { name: "compress", title: "Compress", mode: "view", entry: "src/tool.tsx" },
      { name: "convert", title: "Convert", mode: "view", entry: "src/tool.tsx" },
    ],
  });
  expect(result.manifest?.commands.length).toBe(2);
});

test("validates arguments and preferences", () => {
  const bad = validatePluginManifest({
    ...validManifest,
    preferences: [
      { name: "token", title: "Token", type: "password" },
      { name: "token", title: "Token 2", type: "password" },
      { name: "mode", title: "Mode", type: "dropdown" },
    ],
    commands: [
      {
        ...validManifest.commands[0],
        arguments: [
          { name: "q", title: "Query", type: "text" },
          { name: "q", title: "Query 2", type: "text" },
          { name: "kind", title: "Kind", type: "dropdown" },
        ],
      },
    ],
  });
  const codes = bad.issues.map((item) => item.code);
  expect(codes).toContain("preference.duplicate");
  expect(codes).toContain("preference.options");
  expect(codes).toContain("argument.duplicate");
  expect(codes).toContain("argument.options");
});

test("rejects plugins without commands", () => {
  const result = validatePluginManifest({ ...validManifest, commands: [] });
  expect(result.manifest).toBe(null);
  expect(result.issues.map((item) => item.code)).toContain("commands.required");
});

test("validates file triggers and requires fs.read", () => {
  const withoutRead = validatePluginManifest({
    ...validManifest,
    commands: [{ ...validManifest.commands[0], triggers: [{ type: "files", extensions: ["png"] }] }],
    capabilities: { network: { hosts: ["api.example.com"] } },
  });
  expect(withoutRead.manifest).toBe(null);
  expect(withoutRead.issues.map((item) => item.code)).toContain("trigger.files");

  const badPattern = validatePluginManifest({
    ...validManifest,
    commands: [
      {
        ...validManifest.commands[0],
        triggers: [{ type: "files", extensions: ["a/b"], match: "(" }],
      },
    ],
  });
  expect(badPattern.manifest).toBe(null);
  const codes = badPattern.issues.map((item) => item.code);
  expect(codes).toContain("trigger.extensions");
  expect(codes).toContain("trigger.files");

  const valid = validatePluginManifest({
    ...validManifest,
    commands: [{ ...validManifest.commands[0], triggers: [{ type: "files", extensions: ["png", ".jpg"], match: "\\.png$" }] }],
  });
  expect(valid.manifest?.id).toBe("com.example.tools");
});

test("validates AI tool, MCP, skill and resource declarations", () => {
  const toolsMissingCap = validatePluginManifest({
    ...validManifest,
    commands: [{ ...validManifest.commands[0], mode: "no-view" }],
    tools: { search: { description: "Search", inputSchema: { type: "object" } } },
  });
  expect(toolsMissingCap.manifest).toBe(null);
  expect(toolsMissingCap.issues.map((item) => item.code)).toContain("tool.capability");

  const toolsMissingCommand = validatePluginManifest({
    ...validManifest,
    capabilities: { ...validManifest.capabilities, tools: true },
    tools: { search: { description: "Search", inputSchema: { type: "object" } } },
  });
  expect(toolsMissingCommand.manifest).toBe(null);
  expect(toolsMissingCommand.issues.map((item) => item.code)).toContain("tool.command");

  const toolsValid = validatePluginManifest({
    ...validManifest,
    commands: [{ ...validManifest.commands[0], mode: "no-view" }],
    capabilities: { ...validManifest.capabilities, tools: true },
    tools: { search: { description: "Search", inputSchema: { type: "object" } } },
  });
  expect(toolsValid.manifest?.id).toBe("com.example.tools");

  const mcpMissingCap = validatePluginManifest({
    ...validManifest,
    mcp: [{ name: "local", transport: "stdio", command: "/bin/mcp" }],
  });
  expect(mcpMissingCap.manifest).toBe(null);
  expect(mcpMissingCap.issues.map((item) => item.code)).toContain("mcp.capability");

  const mcpBad = validatePluginManifest({
    ...validManifest,
    capabilities: { ...validManifest.capabilities, mcp: true },
    mcp: [
      { name: "local", transport: "stdio", command: "sh -c x" },
      { name: "remote", transport: "http", url: "ftp://example.com" },
    ],
  });
  expect(mcpBad.manifest).toBe(null);
  expect(mcpBad.issues.map((item) => item.code)).toContain("mcp.command");
  expect(mcpBad.issues.map((item) => item.code)).toContain("mcp.url");

  const mcpValid = validatePluginManifest({
    ...validManifest,
    capabilities: { ...validManifest.capabilities, mcp: true },
    mcp: [
      { name: "local", transport: "stdio", command: "/usr/local/bin/mcp", args: ["--stdio"] },
      { name: "remote", transport: "http", url: "https://mcp.example.com/sse" },
    ],
  });
  expect(mcpValid.manifest?.id).toBe("com.example.tools");

  const skillsMissingCap = validatePluginManifest({
    ...validManifest,
    skills: [{ name: "review", entry: "skills/review/SKILL.md" }],
  });
  expect(skillsMissingCap.manifest).toBe(null);
  expect(skillsMissingCap.issues.map((item) => item.code)).toContain("skill.capability");

  const resourcesMissingCap = validatePluginManifest({
    ...validManifest,
    resources: { entry: "src/resources.ts" },
  });
  expect(resourcesMissingCap.manifest).toBe(null);
  expect(resourcesMissingCap.issues.map((item) => item.code)).toContain("resource.capability");
});

test("accepts service commands and clipboard watch capability", () => {
  const result = validatePluginManifest({
    ...validManifest,
    capabilities: { ...validManifest.capabilities, clipboardWatch: true },
    commands: [
      ...validManifest.commands,
      { name: "watch", title: "Watch clipboard", mode: "service", entry: "src/Service.tsx" },
    ],
  });
  expect(result.manifest?.commands.some((command) => command.mode === "service")).toBe(true);
  expect(result.manifest?.capabilities.clipboardWatch).toBe(true);
});
