# 座席管理システム (フリーアドレス)

TypeScript + React (Vite) + Express + SQLite (`node:sqlite`, Node 22+) の MVP です。

## 使い方

```sh
npm install
npm run dev      # API: http://localhost:3001 / 画面: http://localhost:5173
npm test         # APIのテスト
```

- 日付と名前を入力し、座席マップの空席をクリックすると予約、自分の予約をクリックするとキャンセルできます。
- 「管理者メニュー」から座席の追加・削除ができます(`x-admin-token`、環境変数 `ADMIN_TOKEN`、既定値 `admin`)。
- 制約: 1つの席は1日1人、1人は1日1席まで。
- DBファイルは `DB_PATH`(既定 `seats.db`)。

## 現状の制限 (MVP)
ログインはなく、名前の自己申告で予約します。なりすまし防止が必要なら認証を追加してください。
