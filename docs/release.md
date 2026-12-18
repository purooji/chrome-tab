# リリース手順

## 拡張機能（Chromeウェブストア）

### 版の種類

| コマンド（`apps/extension`）               | 用途               | 拡張機能ID                         | Webと連携する機能 |
| ------------------------------------------ | ------------------ | ---------------------------------- | ----------------- |
| `pnpm dev` / `pnpm build`                  | 開発・手元での確認 | 固定（開発用の `key`）             | 出す              |
| `pnpm zip:store`（`wxt zip --mode store`） | ストアに出す       | ストアが決める（`key` を入れない） | 出さない（下記）  |

ストア向けの版は `.output/chrome-mv3-store/` にビルドされ、`.output/tab-tidyextension-<version>-chrome-store.zip` ができる。

### いまの方針（v0.1.x）：Webアプリを公開するまでは、拡張機能の中で完結する機能だけを出す

Webアプリがまだ公開されていないため、ストア向けの版では次のようにしている（`utils/release.ts`、`wxt.config.ts`）。

- 出す：整理する（似たタブの並べ替え）・重複を削除・未使用を削除・タブの検索・サイドパネル・利用ログの記録（端末内のみ）
  - タブの検索は、タイトル・URL・サービス名で探せる。`tabGroups` の権限が無いので、タブグループの名前では探せない
- 隠す：ログイン・プリセット一覧・「開いているタブを詳しく見る」（Webの設定ページを開く）
- Supabaseにはつながない。権限は `tabs`・`storage`・`alarms`・`sidePanel` だけ（`identity`・`tabGroups` はWebと連携する機能でだけ使うので要求しない）
- `externally_connectable` は `{ "ids": [] }`（Webアプリからのメッセージを受け付けない）

### 新しい版を出す

1. `apps/extension/package.json` の `version` を上げる（ストアは前の版より大きい番号しか受け付けない）
2. `pnpm --filter ./apps/extension zip:store`
3. zip を展開して `manifest.json` を確認する（`version`、`key` が無いこと、`permissions`）。展開したフォルダを「パッケージ化されていない拡張機能を読み込む」で入れて、ひと通り動かす
4. [デベロッパーダッシュボード](https://chrome.google.com/webstore/devconsole) の「パッケージ」から zip をアップロードし、審査に出す（審査は数時間〜数日）
5. 公開されると、インストール済みのユーザーには数時間以内に自動で更新が届く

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

- **データの使用**：ユーザーデータを収集しない（タブの情報と利用ログは端末内でのみ扱い、外部に送信しない）
- **ストアに必要な画像**：アイコン 128×128、スクリーンショット 1280×800 か 640×400（1枚以上）、プロモーション用タイル 440×280

### Webアプリを公開したら（v0.2.0 以降）

1. `utils/web-app-origins.ts` の `PRODUCTION_WEB_APP_ORIGINS` に本番の origin（例：`https://tab-tidy.vercel.app`）を入れる
2. `utils/release.ts` の `WEB_FEATURES_ENABLED` と `wxt.config.ts` の `webFeatures` を true にする
3. 本番のSupabaseの値をビルドに渡す（リポジトリ直下の `.env.store.local` に `VITE_SUPABASE_URL`・`VITE_SUPABASE_ANON_KEY`。コミットしない）
4. Supabaseの Authentication → URL Configuration の Redirect URLs に `https://<ストアの拡張機能ID>.chromiumapp.org/` を足す
5. Vercelの `VITE_EXTENSION_ID` にストアの拡張機能IDを入れる
6. プライバシーポリシーを更新する（ログイン・プリセットで送る情報を書く）
7. 権限が増える（`identity`・`tabGroups`）ので、上の「権限を足すときの注意」を確認してから出す
