// 利用ログから計算したプリセット提案を受け取れるWebアプリの origin（#44）。
// manifest の externally_connectable と、background での送信元チェックの両方に使う。
//
// 開発用の origin（Viteの既定ポート 5173）は開発ビルドにだけ入れる。本番ビルドに入れると、
// ユーザーがローカルで動かした任意のViteアプリから閲覧の傾向（よく一緒に開くURL）を読めてしまうため。

const DEV_WEB_APP_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"] as const;

/**
 * 本番のWebアプリの origin。https のみ。
 * TODO: Webアプリを本番公開したら追加する。空のあいだは本番ビルドで外部メッセージを一切受け付けない
 */
const PRODUCTION_WEB_APP_ORIGINS: readonly string[] = [];

export function webAppOrigins(dev: boolean): readonly string[] {
  return dev ? DEV_WEB_APP_ORIGINS : PRODUCTION_WEB_APP_ORIGINS;
}

export function isWebAppOrigin(
  origin: string | undefined,
  dev: boolean = import.meta.env.DEV,
): boolean {
  return origin !== undefined && webAppOrigins(dev).includes(origin);
}

/**
 * Webの設定ページのURL（例：`#presets`）。ポップアップの「設定ページを開く」などで使う。
 * 本番のWebアプリがまだ無いあいだ（本番ビルド）は null を返し、呼び出し側はボタンを押せなくする
 */
export function settingsPageUrl(hash: string, dev: boolean = import.meta.env.DEV): string | null {
  const origin = webAppOrigins(dev)[0];
  return origin ? `${origin}/#${hash}` : null;
}
