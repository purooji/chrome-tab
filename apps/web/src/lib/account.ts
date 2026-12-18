import type { User } from "@supabase/supabase-js";

/** ヘッダーに出す、ログイン中のアカウント（#101） */
export type Account = {
  /** 名前。無ければメールアドレスの @ より前 */
  name: string;
  email: string;
  /** Googleのプロフィール画像（https のみ）。無いときは頭文字を出す */
  avatarUrl?: string;
  /** 画像が無い・読めないときに出す、名前の頭文字 */
  initial: string;
};

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/**
 * ログインしたときに Supabase が Google から受け取ったプロフィールを、ヘッダーで使う形にする。
 * 新しく何かを保存・送信はしない
 */
export function accountOf(user: Pick<User, "email" | "user_metadata">): Account {
  const meta: Record<string, unknown> = user.user_metadata ?? {};
  const email = text(user.email) ?? text(meta.email) ?? "";
  const name =
    text(meta.full_name) ?? text(meta.name) ?? (email.split("@")[0] || "Googleアカウント");
  const avatar = text(meta.avatar_url) ?? text(meta.picture);
  return {
    name,
    email,
    avatarUrl: avatar?.startsWith("https://") ? avatar : undefined,
    initial: (Array.from(name)[0] ?? "?").toUpperCase(),
  };
}
