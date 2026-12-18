import { describe, expect, it } from "vitest";
import { isOpenSuggestionsRequested, OPEN_SUGGESTIONS_QUERY } from "./preset-suggestion";

describe("isOpenSuggestionsRequested", () => {
  it("suggestions=open が付いていれば true", () => {
    expect(isOpenSuggestionsRequested("?suggestions=open")).toBe(true);
    expect(isOpenSuggestionsRequested(`?a=1&${OPEN_SUGGESTIONS_QUERY}`)).toBe(true);
  });

  it("付いていない・値が違うときは false", () => {
    expect(isOpenSuggestionsRequested("")).toBe(false);
    expect(isOpenSuggestionsRequested("?suggestions=closed")).toBe(false);
    expect(isOpenSuggestionsRequested("?other=open")).toBe(false);
  });
});
