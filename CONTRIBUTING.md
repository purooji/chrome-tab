# 開発ルール

## ブランチ名

`<type>/issue-<Issue番号>-<内容>`

例：`feat/issue-5-preset`、`docs/issue-14-db-schema`、`chore/issue-12-pr-review-setup`

## コミットメッセージ

[Conventional Commits](https://www.conventionalcommits.org/)に従う：`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `test:`, `refactor:`

## PR

- `main`へはPR経由でマージする
- レビュー承認が最低1件必要
- CI（lint / typecheck / test / build）がすべて成功していること
- PRテンプレート（`.github/PULL_REQUEST_TEMPLATE.md`）に沿って記載する

## 秘密情報

APIキーなどの秘密情報はコミットしない。`.env.example`のみ置く。
