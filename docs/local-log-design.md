# 利用ログ設計（たたき台）— Dexie（IndexedDB、ローカルのみ）

URL・タイトルなどの閲覧データはサーバーに送らない方針（`db-design.md`参照）のため、利用ログは拡張機能内のDexie（IndexedDB）にのみ保存する。Supabase（Postgres）側にはこのログ用のテーブルを作らない。

## 用途

- ダッシュボード（ドメイン別・時間帯別の利用状況の可視化）
- 長期間開いたままのタブのリマインド
- 利用ログからの提案（よく一緒に開くタブをプリセット化する提案）

## テーブル：`tabEvents`

| フィールド | 型 | 備考 |
|---|---|---|
| `id` | `number`（自動採番） | Dexieの`++id`
| `url` | `string` | 正規化済みURL（`utils/url.ts`の`normalizeUrl`を再利用） |
| `domain` | `string` | ホスト名 |
| `groupKey` | `string` | ドメイン＋パス先頭（類似タブ判定と同じロジックを再利用） |
| `title` | `string` | タブのタイトル |
| `openedAt` | `number`（epoch ms） | タブを開いた時刻。`tab.lastAccessed`は使わず自前で記録 |
| `closedAt` | `number \| null` | タブを閉じた時刻。開いている間は`null` |
| `sessionId` | `string` | 「ひとまとまりに開かれたタブ群」をまとめるID（提案機能で使う。下記参照） |

Dexieのインデックス定義イメージ：

```ts
db.version(1).stores({
  tabEvents: "++id, url, domain, groupKey, openedAt, sessionId",
});
```

## `sessionId`の考え方

「よく一緒に開くタブをプリセット化する提案」をするには、「どのタブとどのタブが同じタイミング（同じ作業）で開かれたか」を知る必要がある。短時間（例：5分以内）に開かれたタブ群に同じ`sessionId`を振ることで、後から「このsessionIdでよく一緒に出てくるURL群」を集計できるようにする。

## プライバシー・運用

- このテーブルのデータは**ローカル端末外に一切送信しない**（サーバーにもPostHogにも送らない）
- 容量が増え続けないよう、`alarms`で定期的に古いレコード（例：90日以上前）を自動削除する
- ユーザーが拡張機能をアンインストールすればDexieのデータも消える

## 未決定・要相談

1. 「ひとまとまりのタブ群」をどう判定するか（時間しきい値、同じウィンドウか、など）
2. 保持期間（90日固定か、設定画面で変更できるようにするか）
3. 提案ロジック（co-occurrenceの集計方法）は`08-usage-log-and-suggestions`で詳細化する
