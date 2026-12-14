# Supabase

ローカルのSupabase CLI環境（`supabase init`済み）。アプリからの接続はまだ無い（Phase 4で実装予定）：

- Postgres schema: `presets` table + Row Level Security
- Auth: anonymous sign-in → upgrade to Google sign-in
- Edge Functions: LLM proxy

```bash
supabase start   # ローカルスタック起動（Docker）
supabase status  # URL / キーの確認
supabase stop    # 停止
```
