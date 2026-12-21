import { expect, test } from "nsh/test";
import type { CommandRecord } from "./command-index";
import { fileTriggerPayload, matchFileTriggers, matchImageTriggers, matchTextTriggers, textTriggerPayload } from "./triggers";

function command(id: string, triggers: CommandRecord["triggers"]): CommandRecord {
  return {
    id,
    pluginId: "com.example.tools",
    pluginName: "Tools",
    title: id,
    icon: "🔧",
    mode: "view",
    entry: "entry.tsx",
    keywords: [],
    triggers,
    command: { name: "cmd", title: "Cmd", mode: "view", entry: "entry.tsx", triggers },
  };
}

test("matches text triggers by pattern and length", () => {
  const commands = [
    command("link", [{ type: "text", match: { pattern: "^https?://", minLength: 8 } }]),
    command("token", [{ type: "text", match: { pattern: "^[a-f0-9]{32}$" } }]),
  ];
  expect(matchTextTriggers(commands, "https://example.com").map((item) => item.command.id)).toEqual(["link"]);
  expect(matchTextTriggers(commands, "http://").length).toBe(0);
  expect(matchTextTriggers(commands, "").length).toBe(0);
  expect(matchTextTriggers(commands, "a".repeat(32)).map((item) => item.command.id)).toEqual(["token"]);
});

test("matches file triggers by type, extension and pattern", () => {
  const commands = [
    command("images", [{ type: "files", fileType: "file", extensions: ["png", ".jpg"] }]),
    command("folders", [{ type: "files", fileType: "directory" }]),
    command("logs", [{ type: "files", extensions: ["log"], match: "/var/log/" }]),
  ];
  const png = { name: "a.png", path: "/tmp/a.png", isDirectory: false };
  const jpg = { name: "b.JPG", path: "/tmp/b.JPG", isDirectory: false };
  const folder = { name: "photos", path: "/tmp/photos", isDirectory: true };
  expect(matchFileTriggers(commands, [png, jpg]).map((item) => item.command.id)).toEqual(["images"]);
  expect(matchFileTriggers(commands, [png, folder]).length).toBe(0);
  expect(matchFileTriggers(commands, [folder]).map((item) => item.command.id)).toEqual(["folders"]);
  expect(matchFileTriggers(commands, [{ name: "x.log", path: "/var/log/x.log" }]).map((item) => item.command.id)).toEqual(["logs"]);
  expect(matchFileTriggers(commands, []).length).toBe(0);
});

test("lists image triggers and builds payloads", () => {
  const commands = [command("ocr", [{ type: "image" }]), command("other", [{ type: "keyword", value: "x" }])];
  expect(matchImageTriggers(commands).map((item) => item.command.id)).toEqual(["ocr"]);
  expect(textTriggerPayload("hi")).toEqual({ type: "text", text: "hi" });
  expect(fileTriggerPayload([{ name: "a.png", path: "/tmp/a.png", type: "image/png" }])).toEqual({
    type: "files",
    files: [{ path: "/tmp/a.png", name: "a.png", type: "image/png" }],
  });
});
