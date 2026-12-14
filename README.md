# Tab Tidy

タブが大量になる問題を解決するChrome拡張機能。タブプリセット（ボタンで登録済みタブを一括で開く）、重複・類似タブの検出と整理、類似タブの並び替えを提供する。

## ステータス

**Phase 1（開発環境構築）進行中。** 現時点ではpnpm workspaceのモノレポ構成とツール設定（WXT / Biome / TypeScript）のみを用意しており、機能の実装はこれから。

## 技術スタック

- 言語：TypeScript（strict）
- パッケージ管理：pnpm workspace（モノレポ）
- 拡張機能：WXT（Manifest V3）+ React
- UI：Tailwind CSS + shadcn/ui + lucide-react
- UI補助：cmdk、dnd-kit、@tanstack/react-virtual、react-hook-form
- 型・スキーマ：zod
- 検索：Fuse.js
- ローカル保存：chrome.storage（WXT storage）、IndexedDB + Dexie.js
- 可視化：Recharts
- バックエンド：Supabase（Postgres / Auth / RLS / Edge Functions）— ローカルはSupabase CLI（Docker）
- 分析：PostHog
- テスト：Vitest + Playwright
- Lint / Format：Biome
- CI：GitHub Actions

## セットアップ

### 前提

- Node.js 22以上（`.nvmrc`等は未整備。nvm / mise等お好みのバージョンマネージャで用意）
- pnpm（corepackで有効化：`corepack enable && corepack use pnpm@10`）
- Docker（Phase 4でSupabase CLIのローカル起動に使用。拡張機能自体の開発には不要）

### コマンド

```bash
pnpm install       # 依存関係のインストール
pnpm dev           # apps/extension を開発モードで起動（Chromeが立ち上がる）
pnpm build         # apps/extension を本番ビルド
pnpm lint          # Biomeでlintチェック
pnpm format        # Biomeで整形
pnpm test          # apps/extension のユニットテスト（Vitest）
```

## フェーズ計画

- **Phase 1（進行中）**：モノレポ・WXT・Tailwind・shadcn/ui・zodスキーマ・Vitest・Biome・CIの土台構築
- **Phase 2**：Dexie（ログ）、Fuse.js + cmdk（検索）、dnd-kit、react-virtual、Recharts（ダッシュボード）
- **Phase 3**：PostHog導入（匿名IDと機能利用イベントのみ送信。URLは送らない）
- **Phase 4**：Supabase導入（匿名ログイン→Googleログイン、presetsテーブル + RLS、LLMプロキシ用Edge Functions）

秘密情報は `.env` に置き、コミットしない（`.env.example` を参照）。
