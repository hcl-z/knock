import { expect, test } from "nsh/test";
import { folderName, imageTypeOf, pathFromFileUrl, shortenHome } from "./paths";

test("parses file URLs into paths", () => {
  expect(pathFromFileUrl("file:///Users/me/My%20File.png")).toBe("/Users/me/My File.png");
  expect(pathFromFileUrl("file:///tmp/a%20b.pdf")).toBe("/tmp/a b.pdf");
  expect(pathFromFileUrl("/plain/path")).toBe("/plain/path");
});

test("infers image MIME types from names and shortens home paths", () => {
  expect(imageTypeOf("shot.PNG")).toBe("image/png");
  expect(imageTypeOf("photo.jpeg")).toBe("image/jpeg");
  expect(imageTypeOf("notes.txt")).toBeUndefined();
  expect(imageTypeOf("noext")).toBeUndefined();
  expect(shortenHome("/Users/me/Desktop/a.png")).toBe("~/Desktop/a.png");
  expect(shortenHome("/home/me/work")).toBe("~/work");
  expect(shortenHome("/tmp/x")).toBe("/tmp/x");
});

test("names the folder an app lives in", () => {
  expect(folderName("/System/Applications/Utilities/Activity Monitor.app")).toBe("Utilities");
  expect(folderName("/Applications/Arc.app")).toBe("Applications");
  expect(folderName("/Applications/Arc.app/")).toBe("Applications");
  expect(folderName("/Arc.app")).toBe("");
});
