# DB設計（たたき台）

対象：Supabase（Postgres）。ユーザーがWebサイトでログインし、プリセットを登録・編集する。拡張機能はそれを取得してタブを開く。

## スコープ

MVPで必要なのは「ユーザーごとのプリセット管理」のみ。`presets`の1テーブルで足りる（後述）。LLM提案用のテーブルはPhase4以降で別途検討する（このドキュメントの対象外）。

利用ログ（URL・タイトルなどの閲覧データ）はサーバーに送らない設計方針のため、Supabase側のテーブルは作らない。ローカルのDexie（IndexedDB）での設計は [`local-log-design.md`](./local-log-design.md) を参照。

## テーブル

### `auth.users`（Supabase組み込み）

Supabase Authが管理する。追加の`profiles`テーブルは今のところ作らない（表示名やアバター等、追加で必要になった時点で検討）。

### `presets`

| カラム       | 型            | 制約                            | 備考                       |
| ------------ | ------------- | ------------------------------- | -------------------------- |
| `id`         | `uuid`        | PK, default `gen_random_uuid()` |                            |
| `user_id`    | `uuid`        | FK → `auth.users.id`, NOT NULL  |                            |
| `name`       | `text`        | NOT NULL                        | 例：「授業用」             |
| `urls`       | `jsonb`       | NOT NULL, default `'[]'`        | 文字列配列。順序を保持する |
| `sort_order` | `integer`     | NOT NULL                        | 表示順。下記「表示順」参照 |
| `created_at` | `timestamptz` | NOT NULL, default `now()`       |                            |
| `updated_at` | `timestamptz` | NOT NULL, default `now()`       | 更新時にトリガーで更新     |

インデックス：`(user_id, sort_order, created_at)`（一覧の取得用。`user_id`だけの検索にも使える）

`urls`を`jsonb`配列にする理由：MVPでは「URLのリストを順番通りに開く」以外の要件が無いため、別テーブルに正規化するより単純な配列で十分。将来的に「URLごとのメモ」等が必要になったら正規化を検討する。

### 表示順（`sort_order`、#56）

ユーザーがWebの並び順画面で決めた順番。Webの一覧（`listPresets`）と拡張機能のポップアップ（`fetchPresets`）は同じ順で表示する。

- **並べ方**：`sort_order`の小さい順、同じ値なら`created_at`の古い順（同じ値になっても表示順が揺れないように）
- **作成時**：`sort_order`を指定しなければ、トリガー（`set_preset_sort_order`）がそのユーザーの最大値 + 1 を入れ、末尾に並ぶ
- **並べ替え**：Postgres関数`reorder_presets(ordered_ids uuid[])`を`rpc`で呼ぶ（`packages/shared`の`reorderPresets`）。渡したIDの順に`0, 1, 2, ...`を振る
  - 1回のリクエスト（1トランザクション）でまとめて更新するので、途中で失敗して順番が壊れることはない
  - `security invoker`なのでRLSが効き、本人以外のIDが含まれていても更新されない。同じIDが2回含まれていればエラー
  - 実行できるのはログイン中のユーザー（`authenticated`）だけ
- **番号の隙間**：削除などで隙間ができても詰め直さない（大小関係だけに意味がある）
- **同時に並べ替えた場合**：後から保存したほうが勝つ
- **upsertにしなかった理由**：複数行のupsertでは`name`・`urls`も一緒に送る必要があり、別の画面で同時に編集した内容を上書きしたり、削除済みの行を作り直したりする危険があるため
- 既存の行には、マイグレーションでユーザーごと・`created_at`の古い順に`0, 1, 2, ...`を振った
- 並べ替えでも`updated_at`は更新される（更新トリガーは列を区別しない）

## RLS（Row Level Security）

`presets`テーブルで有効化し、以下のポリシーを設定する。

- SELECT: `auth.uid() = user_id`
- INSERT: `auth.uid() = user_id`
- UPDATE: `auth.uid() = user_id`
- DELETE: `auth.uid() = user_id`

本人以外のpresetsは一切見えない・操作できないようにする。

## `packages/shared`の型との対応

既存の`Preset`（Phase1で定義予定だったzodスキーマ、`{ id, name, urls[] }`）に`user_id`・`sort_order`・`created_at`・`updated_at`を足した形がDBの行になる（`presetRowSchema`）。拡張機能側で扱う型と、DBの行の型を分ける（DB行→アプリ用`Preset`への変換関数を用意する）。

## 決定事項

プリセットの保存先はSupabaseのDBを唯一の正とする（案A）。`storage.sync`へのローカルキャッシュは持たず、拡張機能は常にオンラインでDBから取得する。MVPではシンプルさを優先し、同期タイミングや競合解決（Webとローカルで別々に編集した場合の扱い）という複雑さを避けるための判断で、オフライン対応が必要になったら改めて検討する。

拡張機能からDBへのアクセスは、直接Supabaseクライアントで`presets`テーブルを読む。RLSで保護されるため、Edge Function等の専用APIは挟まない。認証トークンをどう拡張機能に渡すかは`13-website-auth`側の課題として引き続き詰める。

マイグレーションは`supabase migration new`で作成し、`supabase/migrations/`にコミットする運用とする。ファイル自体はローカル・本番で共通だが、適用方法が異なる。ローカルは`supabase start`や`supabase db reset`で自動適用されログインは不要。本番は`supabase login`でログインしたうえで`supabase link --project-ref <ref>`してから`supabase db push`で反映する。

## 次のアクション

マイグレーションSQL（`create_presets_table`）を作成する（`14-db-schema-design`で実施）。
