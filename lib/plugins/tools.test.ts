import { expect, test } from "nsh/test";
import type { LoadedPlugin } from "./loader";
import { buildToolRegistry, formatToolLog, invokeTool, redactSecrets, redactValue } from "./tools";

function plugin(overrides: Partial<LoadedPlugin["package"]["manifest"]> = {}): LoadedPlugin {
  const manifest = {
    schema: 1 as const,
    id: "com.example.tools",
    name: "tools",
    title: "Tools",
    description: "desc",
    author: "Example",
    version: "1.0.0",
    build: 1,
    icon: "icon.png",
    categories: ["Developer Tools"],
    runtime: { nsh: ">=0.10.0 <0.11.0" },
    commands: [{ name: "run-tool", title: "Run Tool", mode: "no-view" as const, entry: "run.ts" }],
    tools: {
      "run-tool": {
        description: "Runs a tool",
        inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
        outputSchema: { type: "object", properties: { items: { type: "array" } }, required: ["items"] },
      },
    },
    capabilities: { tools: true, clipboard: true },
    ...overrides,
  };
  return {
    package: { manifest, manifestPath: "plugin.json", source: "builtin", builtin: true, installedAt: 0 },
    dir: "",
    bundles: {},
  };
}

test("builds the tool registry and reports issues", () => {
  const registry = buildToolRegistry([plugin()]);
  expect(registry.issues).toEqual([]);
  expect(registry.tools.length).toBe(1);
  expect(registry.tools[0].id).toBe("com.example.tools:run-tool");
  expect(registry.tools[0].sideEffect).toBe(true);

  const bad = buildToolRegistry([
    plugin({
      capabilities: { tools: false },
    }),
  ]);
  expect(bad.tools.length).toBe(0);
  expect(bad.issues.length).toBe(1);

  const missingCommand = buildToolRegistry([plugin({ commands: [] })]);
  expect(missingCommand.tools.length).toBe(0);
  expect(missingCommand.issues.length).toBe(1);
});

test("validates input and output and requires confirmation for side effects", async () => {
  const tool = buildToolRegistry([plugin()]).tools[0];
  const badInput = await invokeTool(tool, { query: 1 }, { run: async () => ({ ok: true, value: {} }) });
  expect(badInput.ok).toBe(false);
  expect(!badInput.ok && badInput.error.code).toBe("invalid-arguments");

  const denied = await invokeTool(tool, { query: "x" }, { run: async () => ({ ok: true, value: { items: [] } }) });
  expect(denied.ok).toBe(false);
  expect(!denied.ok && denied.error.code).toBe("capability-denied");

  const badOutput = await invokeTool(
    tool,
    { query: "x" },
    { confirm: () => true, run: async () => ({ ok: true, value: { items: "nope" } }) },
  );
  expect(badOutput.ok).toBe(false);
  expect(!badOutput.ok && badOutput.error.code).toBe("invalid-output");

  const ok = await invokeTool(
    tool,
    { query: "x" },
    { confirm: () => true, run: async () => ({ ok: true, value: { items: [1] } }) },
  );
  expect(ok.ok).toBe(true);
  expect(ok.ok && ok.output).toEqual({ items: [1] });
});

test("retries retryable failures, times out, and cancels", async () => {
  const tool = buildToolRegistry([plugin()]).tools[0];
  let calls = 0;
  const retried = await invokeTool(
    tool,
    { query: "x" },
    {
      confirm: () => true,
      run: async () => {
        calls += 1;
        if (calls === 1) return { ok: false, error: { code: "failed", message: "boom" } };
        return { ok: true, value: { items: [] } };
      },
    },
  );
  expect(retried.ok).toBe(true);
  expect(retried.attempts).toBe(2);

  const timedOut = await invokeTool(
    tool,
    { query: "x" },
    {
      confirm: () => true,
      timeoutMs: 10,
      retries: 0,
      run: () => new Promise(() => {}),
    },
  );
  expect(timedOut.ok).toBe(false);
  expect(!timedOut.ok && timedOut.error.code).toBe("timeout");

  const controller = new AbortController();
  controller.abort();
  const cancelled = await invokeTool(
    tool,
    { query: "x" },
    { confirm: () => true, run: async () => ({ ok: true, value: { items: [] } }) },
    controller.signal,
  );
  expect(cancelled.ok).toBe(false);
  expect(!cancelled.ok && cancelled.error.code).toBe("cancelled");
});

test("redacts secrets in logs", () => {
  expect(redactSecrets("Authorization: Bearer abc123; sk-secretkey")).not.toContain("abc123");
  expect(redactSecrets("Authorization: Bearer abc123; sk-secretkey")).not.toContain("sk-secretkey");
  expect(redactSecrets("https://x.test/?token=abc&api_key=xyz")).toBe("https://x.test/?token=[REDACTED]&api_key=[REDACTED]");
  expect(redactValue({ password: "p", nested: { token: "t", text: "Bearer xyz" } })).toEqual({
    password: "[REDACTED]",
    nested: { token: "[REDACTED]", text: "Bearer [REDACTED]" },
  });
  const line = formatToolLog({
    toolId: "com.example.tools:run-tool",
    pluginId: "com.example.tools",
    ok: false,
    durationMs: 5,
    input: { query: "secret", token: "abc" },
    error: { code: "failed", message: "token=abc" },
  });
  expect(line).not.toContain("abc");
});
