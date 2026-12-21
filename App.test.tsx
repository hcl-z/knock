import { expect, open, test } from "nsh/test";

test("shows the launcher", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("Format JSON");
  expect(app.texts()).toContain("Format Clipboard JSON");
  expect(app.texts()).toContain("操作");
});
