.PHONY: setup dev dev-web check lint typecheck test build \
	db-up db-reset db-status db-start db-stop

## 初回セットアップ（依存関係インストール + ローカルSupabase起動 + マイグレーション適用）
setup:
	pnpm install
	pnpm exec supabase start
	pnpm exec supabase db reset

## 拡張機能の開発サーバー
dev:
	pnpm dev

## Webサイトの開発サーバー
dev-web:
	pnpm dev:web

## lint + typecheck + test + build をまとめて実行（CIと同じ内容）
check: lint typecheck test build

lint:
	pnpm lint

typecheck:
	pnpm typecheck

test:
	pnpm test

build:
	pnpm build

## 既存のローカルDBに、新しく追加されたマイグレーションだけ適用する（データは消えない）
db-up:
	pnpm exec supabase migration up

## ローカルDBを作り直して全マイグレーションを再適用する（既存データは消える）
db-reset:
	pnpm exec supabase db reset

## ローカルSupabaseの状態（URL・キー等）を表示
db-status:
	pnpm exec supabase status

## ローカルSupabaseを起動
db-start:
	pnpm exec supabase start

## ローカルSupabaseを停止
db-stop:
	pnpm exec supabase stop
