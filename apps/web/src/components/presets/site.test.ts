import { describe, expect, it } from "vitest";
import { hostOf, siteTone } from "./site";

describe("hostOf", () => {
  it("URLのドメインを返し、先頭の www. は省く", () => {
    expect(hostOf("https://classroom.google.com/c/123")).toBe("classroom.google.com");
    expect(hostOf("https://www.figma.com/")).toBe("figma.com");
  });

  it("URLとして読めないときはそのまま返す", () => {
    expect(hostOf("not a url")).toBe("not a url");
  });
});

describe("siteTone", () => {
  it("同じドメインには同じ色を返す", () => {
    expect(siteTone("github.com")).toBe(siteTone("github.com"));
  });
});
