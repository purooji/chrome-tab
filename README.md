# Tab Tidy

タブが大量になる問題を解決するChrome拡張機能。タブプリセット（ボタンで登録済みタブを一括で開く）、重複・類似タブの検出と整理、類似タブの並び替えを提供する。

## ステータス

**Phase 1（開発環境構築）進行中。** 現時点ではpnpm workspaceのモノレポ構成とツール設定（WXT / Biome / TypeScript）のみを用意しており、機能の実装はこれから。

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

`pnpm dev` / `pnpm build` はWXTの仕様上 `apps/extension/entrypoints/` に実ファイルが無いと動かない。現時点（Phase 1）ではまだ機能実装前のため未配置で、Phase 1の実装が進み次第動くようになる。

### ローカルSupabase

```bash
make db-start   # ローカルスタックを起動（初回はDockerイメージ取得で数分かかる）
make db-status  # API URL / anon key などを再表示
make db-stop    # 使い終わったら停止

make db-reset   # マイグレーションを追加した後：ローカルDBを作り直して全部再適用（既存データは消える）
make db-up      # マイグレーションを追加した後：差分だけ適用（既存データは残る）
```

起動すると表示される `API URL` と `anon key` は `.env.example` の値と同じ（全環境共通の固定デモ値）。Studio（管理画面）は `http://127.0.0.1:54323` で確認できる。

## フェーズ計画

- **Phase 1（進行中）**：モノレポ・WXT・Tailwind・shadcn/ui・Vitest・Biome・CI・ローカルSupabaseの土台構築
- **Phase 2**：Dexie（ログ）、Fuse.js + cmdk（検索）、dnd-kit、react-virtual、Recharts（ダッシュボード）
- **Phase 3**：PostHog導入（匿名IDと機能利用イベントのみ送信。URLは送らない）
- **Phase 4**：Supabase導入（匿名ログイン→Googleログイン、presetsテーブル + RLS、LLMプロキシ用Edge Functions）

秘密情報は `.env` に置き、コミットしない（`.env.example` を参照）。
