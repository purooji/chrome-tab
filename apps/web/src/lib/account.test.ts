import { describe, expect, it } from "vitest";
import { accountOf } from "./account";

describe("accountOf", () => {
  it("Googleのプロフィールから、名前・メールアドレス・画像を取り出す", () => {
    expect(
      accountOf({
        email: "taro@example.com",
        user_metadata: {
          full_name: "山田 太郎",
          avatar_url: "https://lh3.googleusercontent.com/a/abc",
        },
      }),
    ).toEqual({
      name: "山田 太郎",
      email: "taro@example.com",
      avatarUrl: "https://lh3.googleusercontent.com/a/abc",
      initial: "山",
    });
  });

  it("名前が無ければメールアドレスの @ より前を使い、頭文字は大文字にする", () => {
    expect(accountOf({ email: "taro@example.com", user_metadata: {} })).toMatchObject({
      name: "taro",
      initial: "T",
      avatarUrl: undefined,
    });
  });

  it("name・picture でも読み、https でない画像は使わない", () => {
    expect(
      accountOf({
        email: "a@example.com",
        user_metadata: { name: "Hanako", picture: "http://example.com/a.png" },
      }),
    ).toMatchObject({ name: "Hanako", avatarUrl: undefined });
  });

  it("何も無くても、表示できる値を返す", () => {
    expect(accountOf({ email: undefined, user_metadata: {} })).toEqual({
      name: "Googleアカウント",
      email: "",
      avatarUrl: undefined,
      initial: "G",
    });
  });
});
