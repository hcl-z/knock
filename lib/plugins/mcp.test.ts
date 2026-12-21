import { expect, test } from "nsh/test";
import type { LoadedPlugin } from "./loader";
import {
  buildMcpRegistry,
  confirmMcpServer,
  createMcpSession,
  isMcpServerConfirmed,
  mcpPermissionSummary,
  parseMcpPermissions,
  revokeMcpServer,
  serializeMcpPermissions,
} from "./mcp";

function plugin(mcp: LoadedPlugin["package"]["manifest"]["mcp"], mcpCapability = true): LoadedPlugin {
  const manifest = {
    schema: 1 as const,
    id: "com.example.mcp",
    name: "mcp",
    title: "MCP Tools",
    description: "desc",
    author: "Example",
    version: "1.0.0",
    build: 1,
    icon: "icon.png",
    categories: ["Developer Tools"],
    runtime: { nsh: ">=0.10.0 <0.11.0" },
    commands: [{ name: "run", title: "Run", mode: "no-view" as const, entry: "run.ts" }],
    mcp,
    capabilities: { mcp: mcpCapability },
  };
  return {
    package: { manifest, manifestPath: "plugin.json", source: "builtin", builtin: true, installedAt: 0 },
    dir: "",
    bundles: {},
  };
}

test("builds MCP registry for stdio and http servers", () => {
  const registry = buildMcpRegistry([
    plugin([
      { name: "local", transport: "stdio", command: "/usr/local/bin/mcp", args: ["--stdio"], env: { TOKEN: "x" } },
      { name: "remote", transport: "http", url: "https://mcp.example.com/sse" },
    ]),
  ]);
  expect(registry.issues).toEqual([]);
  expect(registry.servers.map((item) => item.id)).toEqual(["com.example.mcp:local", "com.example.mcp:remote"]);
  expect(registry.servers[0].args).toEqual(["--stdio"]);
  expect(mcpPermissionSummary(registry.servers)[0]).toContain("stdio");
});

test("rejects unsafe MCP declarations", () => {
  const registry = buildMcpRegistry([
    plugin([
      { name: "bad-shell", transport: "stdio", command: "sh -c x" },
      { name: "bad-url", transport: "http", url: "file:///etc/passwd" },
    ]),
  ]);
  expect(registry.servers.length).toBe(0);
  expect(registry.issues.length).toBe(2);
  const noCap = buildMcpRegistry([plugin([{ name: "local", transport: "stdio", command: "/bin/mcp" }], false)]);
  expect(noCap.servers.length).toBe(0);
  expect(noCap.issues[0]).toContain("mcp");
});

test("tracks MCP server confirmation", () => {
  let store = parseMcpPermissions(null);
  expect(isMcpServerConfirmed(store, "s")).toBe(false);
  store = confirmMcpServer(store, "s", 123);
  expect(isMcpServerConfirmed(store, "s")).toBe(true);
  expect(parseMcpPermissions(serializeMcpPermissions(store))).toEqual(store);
  store = revokeMcpServer(store, "s");
  expect(isMcpServerConfirmed(store, "s")).toBe(false);
  expect(parseMcpPermissions("not json")).toEqual({});
});

test("drives an MCP session over JSON-RPC", async () => {
  const requests: { id: number; method: string; params?: unknown }[] = [];
  const session = createMcpSession(async (request) => {
    requests.push(request);
    if (request.method === "tools/list") return { tools: [{ name: "echo", description: "Echo" }] };
    if (request.method === "tools/call") return { content: [{ type: "text", text: "ok" }] };
    return { protocolVersion: "2024-11-05" };
  });
  await session.initialize();
  const tools = await session.listTools();
  expect(tools[0].name).toBe("echo");
  const result = await session.callTool("echo", { text: "hi" });
  expect(result).toEqual({ content: [{ type: "text", text: "ok" }] });
  expect(requests.map((item) => item.method)).toEqual(["initialize", "tools/list", "tools/call"]);
  expect(requests[2].params).toEqual({ name: "echo", arguments: { text: "hi" } });
});
