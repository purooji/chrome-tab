# 利用ログ設計（たたき台）— Dexie（IndexedDB、ローカルのみ）

URL・タイトルなどの閲覧データはサーバーに送らない方針（`db-design.md`参照）のため、利用ログは拡張機能内のDexie（IndexedDB）にのみ保存する。Supabase（Postgres）側にはこのログ用のテーブルを作らない。

## 用途

- ダッシュボード（ドメイン別・時間帯別の利用状況の可視化）
- 長期間開いたままのタブのリマインド
- 利用ログからの提案（よく一緒に開くタブをプリセット化する提案）

## テーブル：`tabEvents`

実装：`apps/extension/utils/usage-log/`（#42）。1レコード = 1つのタブで1つのページ（`groupKey`）を開いていた期間。

| フィールド        | 型                         | 備考                                                                                           |
| ----------------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| `id`              | `number`（自動採番）       | Dexieの`++id`                                                                                  |
| `tabId`           | `number`                   | 開いている間の照合用。ブラウザ再起動で振り直されるため、閉じた後の集計には使わない             |
| `windowId`        | `number`                   |                                                                                                |
| `url`             | `string`                   | 正規化済みURL（`@tab-tidy/shared`の`normalizeUrl`）                                            |
| `domain`          | `string`                   | ホスト名                                                                                       |
| `groupKey`        | `string`                   | ホスト名＋パス先頭1階層（`@tab-tidy/shared`の`toGroupKey`。例：`github.com/purooji`）          |
| `title`           | `string`                   | タブのタイトル（変わったら更新）                                                               |
| `openedAt`        | `number`（epoch ms）       | タブを開いた時刻。`tab.lastAccessed`は使わず自前で記録                                         |
| `closedAt`        | `number \| null`           | タブを閉じた（または別の`groupKey`へ移動した）時刻。開いている間は`null`                       |
| `lastActivatedAt` | `number \| null`           | 最後にアクティブになった時刻。一度も表示されていなければ`null`（未使用タブの判定に使う）       |
| `sessionId`       | `string`                   | 「ひとまとまりに開かれたタブ群」をまとめるID（下記参照）                                       |
| `source`          | `"opened" \| "snapshot"`   | `snapshot`は起動・インストール時に既に開いていたタブの取り込み。提案の共起集計からは除外する想定 |

```ts
db.version(1).stores({
  tabEvents: "++id, tabId, url, domain, groupKey, openedAt, sessionId",
});
```

## 記録のルール

| イベント                                       | 処理                                                                                           |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `tabs.onCreated`（URLあり）/ `onUpdated`（URL変化） | 同じURL→何もしない。同じ`groupKey`内の移動→URLを更新。別の`groupKey`→前を閉じて新規。http/https以外→前を閉じる |
| `tabs.onUpdated`（タイトル変化）               | `title`を更新                                                                                  |
| `tabs.onActivated` / `windows.onFocusChanged`  | `lastActivatedAt`を更新                                                                        |
| `tabs.onRemoved`                               | `closedAt`を記録                                                                               |
| `tabs.onReplaced`                              | `tabId`を差し替え                                                                              |
| `runtime.onStartup`                            | 開いたままの記録をすべて閉じ（`closedAt = lastActivatedAt ?? openedAt`）、今のタブを`snapshot`で取り込む |
| `runtime.onInstalled`                          | 存在しないタブの記録だけ閉じ、未記録のタブを`snapshot`で取り込む                               |

イベントは同時に届くため、background内で直列に処理する。

## `sessionId`の考え方

「よく一緒に開くタブをプリセット化する提案」をするには、「どのタブとどのタブが同じタイミング（同じ作業）で開かれたか」を知る必要がある。**同じウィンドウで、直前にタブを開いてから5分以内**に開かれたタブに同じ`sessionId`を振る（`session.ts`の`resolveSession`）。ウィンドウごとの直近セッションは、Service Workerが停止しても消えないよう`storage.session`に保存する。

## プライバシー・運用

- このテーブルのデータは**ローカル端末外に一切送信しない**（サーバーにもPostHogにも送らない）
- 容量が増え続けないよう、`alarms`（1日1回）で90日より前に開かれた閉じ済みレコードを自動削除する
- ユーザーが拡張機能をアンインストールすればDexieのデータも消える

## 未決定・要相談

1. 保持期間を設定画面で変更できるようにするか（現状は90日固定）
2. 提案ロジック（co-occurrenceの集計方法）は`08-usage-log-and-suggestions`で詳細化する
