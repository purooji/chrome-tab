# リリース手順

## 拡張機能（Chromeウェブストア）

### 版の種類

| コマンド（`apps/extension`）                | 用途               | 拡張機能ID                                                 | Webアプリの origin                               |
| ------------------------------------------- | ------------------ | ---------------------------------------------------------- | ------------------------------------------------ |
| `pnpm dev` / `wxt build --mode development` | 開発・手元での確認 | 固定（開発用の `key`、`jddhkadomjaibjoehadkemlcjdignpoj`） | `http://localhost:5173`・`http://127.0.0.1:5173` |
| `pnpm zip:store`（`wxt zip --mode store`）  | ストアに出す       | ストアが決める（`bjimdfclemeokggnfkndoajkbdomofpf`）       | `https://chrome-tab-psi.vercel.app`              |

ストア向けの版は `.output/chrome-mv3-store/` にビルドされ、`.output/tab-tidyextension-<version>-chrome-store.zip` ができる。

### いまの方針（v0.2.0〜）：ストア版もWebアプリとつなぐ

- v0.1.x は、Webアプリがまだ公開されていなかったので、ストア版ではログイン・プリセット・Webの設定ページを隠していた。
- v0.2.0 から、ストア版でもすべての機能を出す（#106）。
  - Webアプリの origin は `utils/web-app-origins.ts` の `PRODUCTION_WEB_APP_ORIGINS`。`externally_connectable` と、background で送信元を確かめるのに使う。
  - 開発用の origin（5173番）は開発ビルドにだけ入れる。ストア版に入れると、ユーザーが手元で動かした任意のViteアプリから閲覧の傾向を読めてしまうため。
- 権限は `tabs`・`storage`・`alarms`・`sidePanel`・`tabGroups`・`identity`。

### 新しい版を出す

1. `apps/extension/package.json` の `version` を上げる（ストアは前の版より大きい番号しか受け付けない）
2. 本番のSupabaseの値を、リポジトリ直下の `.env.store.local` に入れる（`VITE_SUPABASE_URL`・`VITE_SUPABASE_ANON_KEY`。コミットしない）。無いとログインできない版になる
3. `pnpm --filter ./apps/extension zip:store`
4. zip を展開して `manifest.json` を確認する（`version`、`key` が無いこと、`permissions`、`externally_connectable` に本番の origin だけがあること）。展開したフォルダを「パッケージ化されていない拡張機能を読み込む」で入れて、ひと通り動かす
5. [デベロッパーダッシュボード](https://chrome.google.com/webstore/devconsole) の「パッケージ」から zip をアップロードし、審査に出す（審査は数時間〜数日）
6. 公開されると、インストール済みのユーザーには数時間以内に自動で更新が届く

権限を足すときの注意：インストール時に警告が出る権限を後から足すと、ユーザーが承認するまで拡張機能が無効になる。足す前に [権限の警告の一覧](https://developer.chrome.com/docs/extensions/develop/concepts/permission-warnings) で確認すること。

### 初回の掲載情報（ダッシュボードで入力）

- **プライバシーポリシーのURL**：`https://github.com/purooji/chrome-tab/blob/main/docs/privacy-policy.md`（`main` にマージしてから登録する）
- **単一用途の説明**：開いているタブを整理する（似たタブを隣に並べる、重複タブ・しばらく使っていないタブを確認して閉じる）
- **権限が必要な理由**

  | 権限        | 理由                                                                                                                      |
  | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
  | `tabs`      | 開いているタブのURL・タイトル・最後に表示した時刻を読み、似たタブ・重複タブ・未使用のタブを見つけて、並べ替え・閉じるため |
  | `storage`   | 設定（未使用とみなす日数など）を端末内に保存するため                                                                      |
  | `alarms`    | 端末内の利用ログから、90日より前の記録を1日1回削除するため                                                                |
  | `sidePanel` | 開いているタブの一覧をサイドパネルに表示するため                                                                          |
  | `tabGroups` | プリセットを開いたときに、タブグループにプリセットの名前を付けるため                                                      |
  | `identity`  | Googleアカウントでログインし、保存したプリセットを読むため                                                                |

- **データの使用**：v0.2.0 から、ログインしたユーザーの「個人を特定できる情報」（メールアドレス・名前）と、プリセット（名前・URL）を Supabase に保存する。タブの情報と利用ログは端末内（と、同じChromeで開いたWebアプリ）でのみ扱い、外部に送信しない。ダッシュボードの申告もこれに合わせる
- **ストアに必要な画像**：アイコン 128×128、スクリーンショット 1280×800 か 640×400（1枚以上）、プロモーション用タイル 440×280

### Webアプリとつなぐ設定（v0.2.0 で行ったこと）

コードの外で、次の設定が必要。設定を変えたら、ここも直す。

1. Vercel の環境変数 `VITE_EXTENSION_ID` に、ストアの拡張機能ID（`bjimdfclemeokggnfkndoajkbdomofpf`）を入れて、デプロイし直す（Webアプリが話しかける拡張機能）
2. Supabase の Authentication → URL Configuration
   - Site URL / Redirect URLs に `https://chrome-tab-psi.vercel.app` を足す（Webアプリでのログイン）
   - Redirect URLs に `https://bjimdfclemeokggnfkndoajkbdomofpf.chromiumapp.org/` を足す（拡張機能でのログイン）
3. ストア版のビルドに本番のSupabaseの値を渡す（上の「新しい版を出す」の 2）
4. Webアプリの origin を変えたら、`PRODUCTION_WEB_APP_ORIGINS` も変えて、新しい版を出す
