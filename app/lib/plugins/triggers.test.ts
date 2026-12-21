import { expect, test } from "nsh/test";
import type { CommandRecord } from "./command-index";
import type { PluginTrigger } from "./types";
import {
  fileTriggerInput,
  imageTriggerInput,
  matchFileTriggers,
  matchImageTriggers,
  matchTextTriggers,
  matchWindowTriggers,
  textTriggerInput,
} from "./triggers";

function command(id: string, trigger: PluginTrigger | undefined): CommandRecord {
  return {
    id,
    pluginId: "com.example.tools",
    pluginName: "Tools",
    title: id,
    icon: "🔧",
    mode: "view",
    entry: "entry.tsx",
    keywords: [],
    trigger: trigger ?? null,
    command: { name: "cmd", title: "Cmd", mode: "view", entry: "entry.tsx", trigger },
  };
}

test("matches text triggers by pattern and length", () => {
  const commands = [
    command("link", { type: "text", match: { pattern: "^https?://", minLength: 8 } }),
    command("token", { type: "text", match: { pattern: "^[a-f0-9]{32}$" } }),
  ];
  expect(matchTextTriggers(commands, "https://example.com").map((item) => item.command.id)).toEqual(["link"]);
  expect(matchTextTriggers(commands, "http://").length).toBe(0);
  expect(matchTextTriggers(commands, "").length).toBe(0);
  expect(matchTextTriggers(commands, "a".repeat(32)).map((item) => item.command.id)).toEqual(["token"]);
});

test("matches file triggers by type, extension, exclude, pattern and count", () => {
  const commands = [
    command("images", { type: "files", fileType: "file", extensions: ["png", ".jpg"] }),
    command("folders", { type: "files", fileType: "directory" }),
    command("logs", { type: "files", extensions: ["log"], match: "/var/log/" }),
    command("pair", { type: "files", extensions: ["png", "jpg"], exclude: ["gif"], minLength: 2, maxLength: 2 }),
  ];
  const png = { name: "a.png", path: "/tmp/a.png", isDirectory: false };
  const jpg = { name: "b.JPG", path: "/tmp/b.JPG", isDirectory: false };
  const folder = { name: "photos", path: "/tmp/photos", isDirectory: true };
  expect(matchFileTriggers(commands, [png, jpg]).map((item) => item.command.id)).toEqual(["images", "pair"]);
  expect(matchFileTriggers(commands, [png]).map((item) => item.command.id)).toEqual(["images"]);
  expect(matchFileTriggers(commands, [png, folder]).length).toBe(0);
  expect(matchFileTriggers(commands, [folder]).map((item) => item.command.id)).toEqual(["folders"]);
  expect(matchFileTriggers(commands, [{ name: "x.log", path: "/var/log/x.log" }]).map((item) => item.command.id)).toEqual(["logs"]);
  expect(matchFileTriggers(commands, [])).toEqual([]);
});

test("matches image triggers", () => {
  const commands = [command("ocr", { type: "image" }), command("other", { type: "text" })];
  expect(matchImageTriggers(commands).map((item) => item.command.id)).toEqual(["ocr"]);
});

test("matches window triggers by application and title", () => {
  const commands = [
    command("notes", { type: "window", match: { applications: ["Notes"] } }),
    command("mail", { type: "window", match: { applications: ["Mail", "Outlook"], title: "收件箱" } }),
  ];
  expect(matchWindowTriggers(commands, { application: "notes", title: "x" }).map((item) => item.command.id)).toEqual(["notes"]);
  expect(matchWindowTriggers(commands, { application: "Mail", title: "收件箱 - foo" }).map((item) => item.command.id)).toEqual(["mail"]);
  expect(matchWindowTriggers(commands, { application: "Mail", title: "草稿" })).toEqual([]);
  expect(matchWindowTriggers(commands, { application: "Mail", title: "" }).map((item) => item.command.id)).toEqual(["mail"]);
  expect(matchWindowTriggers(commands, { application: "", title: "" })).toEqual([]);
});

test("builds typed inputs", () => {
  expect(textTriggerInput("hi")).toBe("hi");
  expect(fileTriggerInput([{ name: "a.png", path: "/tmp/a.png", type: "image/png" }])).toEqual([
    { path: "/tmp/a.png", name: "a.png", type: "image/png" },
  ]);
  expect(fileTriggerInput([{ name: "dir", path: "/tmp/dir", isDirectory: true }])).toEqual([
    { path: "/tmp/dir", name: "dir", type: undefined, isDirectory: true },
  ]);
  expect(imageTriggerInput({ url: "data:image/png;base64,xx", type: "image/png" })).toEqual({
    url: "data:image/png;base64,xx",
    type: "image/png",
  });
});
