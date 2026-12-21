import { expect, open, test } from "nsh/test";

test("shows the launcher", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("操作");
  expect(app.texts()).not.toContain("Format JSON");
});
