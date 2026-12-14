# 開発ルール

## ブランチ運用

デフォルトブランチは`develop`。

- 普段の開発：featureブランチを`develop`から切り、`develop`へPRする
- リリース：ある程度`develop`がたまったら、`develop`→`main`へリリースPRを出す

## ブランチ名

`<type>/issue-<Issue番号>-<内容>`

例：`feat/issue-5-preset`、`docs/issue-14-db-schema`、`chore/issue-12-pr-review-setup`

## コミットメッセージ

[Conventional Commits](https://www.conventionalcommits.org/)に従う：`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `test:`, `refactor:`

## PR

- `develop`・`main`どちらへもPR経由でマージする（直push禁止）
- レビュー承認が最低1件必要
- CI（lint / typecheck / test / build）がすべて成功していること。`main`へのPRも現時点では同じ内容（CD相当の処理はPhase4以降で追加予定）
- PRテンプレート（`.github/PULL_REQUEST_TEMPLATE.md`）に沿って記載する

## 秘密情報

APIキーなどの秘密情報はコミットしない。`.env.example`のみ置く。
