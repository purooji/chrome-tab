# Protab

タブが大量になる問題を解決するChrome拡張機能。タブプリセット（ボタンで登録済みタブを一括で開く）、重複・類似タブの検出と整理、類似タブの並び替えを提供する。

## できること

### 拡張機能（`apps/extension`）

- **ポップアップ**
  - 整理する：似たタブ（同じサイト）を隣に並べる。一般設定でオンにすると、同じサイトのタブをタブグループにまとめる
  - 重複を削除・未使用を削除：閉じる候補を確認画面に出し、チェックを外したタブは残す。閉じたあとは「元に戻す」で開き直せる
  - タブの検索：開いているタブを、タイトル・URL・サービス名（「スライド」「スプシ」など）・タブグループの名前で探して切り替える。表記のゆれ（全角・半角、ひらがな・カタカナなど）は同じとみなす
  - プリセット：登録したタブをまとめて開く（ログインが必要）
- **サイドパネル**：今のウィンドウのタブを一覧で確認し、重複タブを閉じる
- 「見ていないタブ」は、一般設定の時間（はじめは1分）以上画面に表示したタブだけを「見た」とみなして判定する

### Webの設定ページ（`apps/web`）

- プリセット：作る・編集する・並べ替える・利用ログからのおすすめ
- タブの整理：このウィンドウの開いているタブを見て、重複タブ・見ていないタブを閉じる、似たタブを並べる。いつも守るサイトを登録すると、そのサイトのタブはどこからも閉じない
- 一般設定：見ていないタブとみなす日数、「見た」とみなす表示時間、同じサイトをグループにまとめるか

Webの設定ページは、拡張機能と `externally_connectable` のメッセージでやりとりする。Chromeウェブストアに出す版（`pnpm zip:store`）は、公開したWebアプリ（https://chrome-tab-psi.vercel.app ）とつながる（`docs/release.md`）。

## 技術スタック

- 言語：TypeScript（strict）
- パッケージ管理：pnpm workspace（モノレポ）
- 拡張機能：WXT（Manifest V3）+ React
- UI：Tailwind CSS + shadcn/ui + lucide-react
- ローカル保存：chrome.storage（WXT storage）、IndexedDB + Dexie.js
- バックエンド：Supabase（Postgres / Auth / RLS / Edge Functions）— ローカルはSupabase CLI（Docker）
- テスト：Vitest + Playwright
- Lint / Format：Biome
- CI：GitHub Actions

## セットアップ

### 前提

- Node.js 22以上（`.nvmrc`等は未整備。nvm / mise等お好みのバージョンマネージャで用意）
- pnpm（corepackで有効化：`corepack enable && corepack use pnpm@10`）
- Docker（Phase 4でSupabase CLIのローカル起動に使用。拡張機能自体の開発には不要）
- Supabase CLI は個別インストール不要（`pnpm install`で`devDependencies`から取得。バージョンは`package.json`で固定、全員・CIで共通）

### 初回セットアップ

```bash
cp .env.example .env   # リポジトリルートに1つだけ置く（apps/web・apps/extensionもここを見に行く）
make setup              # 依存関係インストール + ローカルSupabase起動 + マイグレーション適用
```

### コマンド（`make`でもpnpm/supabaseを直接呼んでもどちらでも可）

```bash
make dev / pnpm dev           # apps/extension を開発モードで起動（Chromeが立ち上がる）
make dev-web / pnpm dev:web   # apps/web を開発モードで起動
make check                    # lint + typecheck + test + build をまとめて実行（CIと同じ内容）
make lint / pnpm lint         # Biomeでlintチェック
make test / pnpm test         # ユニットテスト（Vitest）
make build / pnpm build       # 本番ビルド
```

### ローカルSupabase

```bash
make db-start   # ローカルスタックを起動（初回はDockerイメージ取得で数分かかる）
make db-status  # API URL / anon key などを再表示
make db-stop    # 使い終わったら停止

make db-reset   # マイグレーションを追加した後：ローカルDBを作り直して全部再適用（既存データは消える）
make db-up      # マイグレーションを追加した後：差分だけ適用（既存データは残る）
```

起動すると表示される `API URL` と `anon key` は `.env.example` の値と同じ（全環境共通の固定デモ値）。Studio（管理画面）は `http://127.0.0.1:54323` で確認できる。

## 今後の予定

- ログ可視化ダッシュボード（#9）
- プリセットの共有・LLMによる提案（#10）
- 初期プリセット（曜日や時間に合わせて、開くプリセットをおすすめする）
- 操作していない間（席を外している間）を、表示時間に数えないようにする
- Chromeウェブストアでの公開（#54）・Webアプリのデプロイ（#55）

秘密情報は `.env` に置き、コミットしない（`.env.example` を参照）。
