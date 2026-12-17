import { describe, expect, it } from "vitest";
import { findDuplicateTabs } from "../utils/duplicate-tabs";
import { normalizeUrl } from "../utils/url";

describe("normalizeUrl", () => {
  it.each([
    ["https://example.com/", "https://example.com"],
    ["http://EXAMPLE.com:80/docs/#install", "http://example.com/docs#install"],
    [
      "https://example.com/docs/?utm_source=mail&id=2#install",
      "https://example.com/docs?id=2#install",
    ],
    [
      "https://example.com/docs/?id=2&utm_medium=mail&name=a%20b",
      "https://example.com/docs?id=2&name=a%20b",
    ],
    ["chrome://settings/", "chrome://settings/"],
    ["chrome://", "chrome://"],
    ["not a URL", "not a URL"],
  ])("正規化するか、対象外の値をそのまま返す (%s)", (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected);
  });
});

const tab = {
  url: "https://example.com/docs",
  index: 0,
  active: false,
  pinned: false,
};

describe("findDuplicateTabs", () => {
  it("正規化後のURLでグループ化し、左端のタブを残す", () => {
    const groups = findDuplicateTabs([
      { ...tab, id: 2, index: 1, url: `${tab.url}/?utm_source=mail` },
      { ...tab, id: 1 },
      { ...tab, id: 3, index: 2, url: `${tab.url}?id=3` },
    ]);

    expect(groups).toEqual([
      {
        url: tab.url,
        tabs: [
          { id: 1, url: tab.url, title: tab.url, keep: true },
          {
            id: 2,
            url: `${tab.url}/?utm_source=mail`,
            title: `${tab.url}/?utm_source=mail`,
            keep: false,
          },
        ],
      },
    ]);
  });

  it.each([
    ["https://mail.google.com/mail/u/0/#inbox", "https://mail.google.com/mail/u/0/#inbox/mail-id"],
    ["https://example.com/#/settings", "https://example.com/#/profile"],
    ["https://example.com/#!/settings", "https://example.com/#!/profile"],
  ])("ハッシュで区別されるページを重複とみなさない (%s, %s)", (firstUrl, secondUrl) => {
    expect(
      findDuplicateTabs([
        { ...tab, id: 1, url: firstUrl },
        { ...tab, id: 2, index: 1, url: secondUrl },
      ]),
    ).toEqual([]);
  });

  it("同じメールを開いたタブは重複とみなす", () => {
    const url = "https://mail.google.com/mail/u/0/#inbox/mail-id";
    const groups = findDuplicateTabs([
      { ...tab, id: 1, url },
      { ...tab, id: 2, index: 1, url },
    ]);

    expect(groups[0]?.tabs.map(({ id, keep }) => [id, keep])).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it("アクティブとピン留めのタブを残し、移動中のタブを対象から外す", () => {
    const groups = findDuplicateTabs([
      { ...tab, id: 1 },
      { ...tab, id: 2, index: 1, active: true },
      { ...tab, id: 3, index: 2, pinned: true },
      { ...tab, id: 4, index: 3, pendingUrl: "https://example.com/other" },
    ]);

    expect(groups[0]?.tabs.map(({ id, keep }) => [id, keep])).toEqual([
      [1, false],
      [2, true],
      [3, true],
    ]);
  });
});
