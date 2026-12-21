import { expect, test } from "nsh/test";
import {
  createCommandContext,
  parseDuration,
  pluginError,
  resolveArguments,
  resolvePreferences,
  runCommand,
  validateJsonSchema,
} from "./runtime";
import type { CommandContext, PluginCommand } from "./types";

const command: PluginCommand = {
  name: "search",
  title: "Search",
  mode: "view",
  entry: "src/search.tsx",
  arguments: [
    { name: "query", title: "Query", type: "text", required: true },
    { name: "kind", title: "Kind", type: "dropdown", data: [{ title: "Repo", value: "repo" }] },
    { name: "deep", title: "Deep", type: "checkbox", default: false },
  ],
  preferences: [{ name: "limit", title: "Limit", type: "text", default: "10" }],
};

test("parses durations", () => {
  expect(parseDuration("500ms")).toBe(500);
  expect(parseDuration("15m")).toBe(900000);
  expect(parseDuration("2h")).toBe(7200000);
  expect(parseDuration("nope")).toBe(null);
});

test("resolves arguments with defaults, validation and unknown keys", () => {
  const ok = resolveArguments(command, { query: "nsh", kind: "repo" });
  expect(ok).toEqual({ ok: true, value: { query: "nsh", kind: "repo", deep: false } });
  const missing = resolveArguments(command, {});
  expect(missing.ok).toBe(false);
  if (!missing.ok) expect(missing.error.code).toBe("invalid-arguments");
  const badDropdown = resolveArguments(command, { query: "nsh", kind: "other" });
  expect(badDropdown.ok).toBe(false);
  const unknown = resolveArguments(command, { query: "nsh", extra: "x" });
  expect(unknown.ok).toBe(false);
  const badCheckbox = resolveArguments(command, { query: "nsh", deep: "yes" });
  expect(badCheckbox.ok).toBe(false);
});

test("merges command preferences over plugin preferences", () => {
  const resolved = resolvePreferences(
    { preferences: [{ name: "limit", title: "Limit", type: "text", default: "10" }, { name: "token", title: "Token", type: "password" }] },
    { preferences: [{ name: "limit", title: "Limit", type: "text", default: "25" }] },
    { token: "secret" },
  );
  expect(resolved).toEqual({ limit: "25", token: "secret" });
});

test("runs a handler and wraps thrown errors", async () => {
  const { context, dispose } = createCommandContext({ pluginId: "com.example.a", commandName: "run" }, "no-view", {
    preferences: { limit: "5" },
  });
  expect(context.background).toBe(false);
  expect(context.preferences).toEqual({ limit: "5" });
  const ok = await runCommand(() => ({ ok: true, value: 1 }), context);
  expect(ok).toEqual({ ok: true, value: 1 });
  const thrown = await runCommand(() => {
    throw pluginError("conflict", "busy");
  }, context);
  expect(thrown).toEqual({ ok: false, error: { code: "conflict", message: "busy" } });
  const generic = await runCommand(() => {
    throw new Error("boom");
  }, context);
  expect(generic.ok).toBe(false);
  if (!generic.ok) expect(generic.error.code).toBe("failed");
  dispose();
});

test("cancels and times out commands", async () => {
  const timed = createCommandContext({ pluginId: "com.example.a", commandName: "slow" }, "no-view", { timeoutMs: 5 });
  const result = await runCommand(
    (ctx: CommandContext) =>
      new Promise((resolve) => {
        ctx.signal.addEventListener("abort", () => resolve({ ok: true, value: "late" }));
      }),
    timed.context,
  );
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe("timeout");
  timed.dispose();
  const cancelled = createCommandContext({ pluginId: "com.example.a", commandName: "slow" }, "view", { timeoutMs: 1000 });
  const pending = runCommand(
    (ctx: CommandContext) =>
      new Promise((resolve) => {
        ctx.signal.addEventListener("abort", () => resolve({ ok: true, value: "late" }));
      }),
    cancelled.context,
  );
  cancelled.cancel();
  const out = await pending;
  expect(out.ok).toBe(false);
  if (!out.ok) expect(out.error.code).toBe("cancelled");
});

test("validates json schemas", () => {
  const schema = {
    type: "object",
    properties: { query: { type: "string" }, tags: { type: "array", items: { type: "string" } } },
    required: ["query"],
    additionalProperties: false,
  };
  expect(validateJsonSchema(schema, { query: "x", tags: ["a"] })).toBe(null);
  expect(validateJsonSchema(schema, {})).toContain("query");
  expect(validateJsonSchema(schema, { query: "x", extra: 1 })).toContain("extra");
  expect(validateJsonSchema(schema, { query: "x", tags: [1] })).toContain("tags");
});
