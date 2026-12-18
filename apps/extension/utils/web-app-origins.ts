// 利用ログから計算したプリセット提案を受け取れるWebアプリの origin（#44）。
// manifest の externally_connectable と、background での送信元チェックの両方に使う。
//
// 開発用の origin（Viteの既定ポート 5173）は開発ビルドにだけ入れる。本番ビルドに入れると、
// ユーザーがローカルで動かした任意のViteアプリから閲覧の傾向（よく一緒に開くURL）を読めてしまうため。

const DEV_WEB_APP_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"] as const;

/** 本番のWebアプリ（Vercel）の origin。https のみ（#106） */
const PRODUCTION_WEB_APP_ORIGINS: readonly string[] = ["https://chrome-tab-psi.vercel.app"];

/**
 * 開発ビルド（wxt / wxt --mode development）か。manifest の externally_connectable（wxt.config.ts）と同じ決め方にする。
 * import.meta.env.DEV はストア向けの版（--mode store）でも true になるので使わない
 */
export const IS_DEV_BUILD = import.meta.env.MODE === "development";

export function webAppOrigins(dev: boolean): readonly string[] {
  return dev ? DEV_WEB_APP_ORIGINS : PRODUCTION_WEB_APP_ORIGINS;
}

export function isWebAppOrigin(origin: string | undefined, dev: boolean = IS_DEV_BUILD): boolean {
  return origin !== undefined && webAppOrigins(dev).includes(origin);
}

/**
 * Webの設定ページのURL（例：`#presets`）。ポップアップの「設定ページを開く」などで使う。
 * 開くページが無いときは null を返し、呼び出し側はボタンを押せなくする
 */
export function settingsPageUrl(hash: string, dev: boolean = IS_DEV_BUILD): string | null {
  const origin = webAppOrigins(dev)[0];
  return origin ? `${origin}/#${hash}` : null;
}
