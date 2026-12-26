# 契約: 依存パッケージを脆弱性の修正版へ上げる

## 目的

Issue の表のパッケージを、脆弱性の修正版へ上げる。アプリのコードと振る舞いは変えない。

## 要求の項目と AC

| # | 要求の項目 | AC |
| --- | --- | --- |
| R1 | `next` を 15.5.31 以上にする | AC1 |
| R2 | `hono` を 4.13.28 以上にする | AC1 |
| R3 | `vite` を 6.4.6 以上にする | AC1 |
| R4〜R14 | `postcss`・`sharp`・`undici`・`ws`・`nanoid`・`source-map-js`・`cross-spawn`・`browserslist`・`semver`・`validator`・`esbuild`（`tsx` が持ち込む版）を上げる | AC1 |
| R15 | 直接依存は今のメジャーの中で上げる | AC1 |
| R16 | 推移的依存は、持ち込む側が宣言する範囲で上げる。`next` が固定する `postcss` は `overrides` で上げる | AC1、AC2 |
| R17 | アプリのコードを変えない | AC2 |
| R18 | `pnpm install --frozen-lockfile` が更新の前より悪くならない | AC3 |
| R19 | `pnpm build` が更新の前より悪くならない | AC3 |
| R20 | `pnpm typecheck` が更新の前より悪くならない | AC3 |
| R21 | `pnpm lint` が更新の前より悪くならない | AC4 |
| R22 | 画面の振る舞いが更新の前と同じ | AC5 |
| R23 | API の振る舞いが更新の前と同じ | AC6 |

画面は `src/app/(service)` の `page.tsx` 8 つ（`/`、ユーザー、ブック、ノート、サインイン、アカウント削除、プライバシーポリシー、利用規約）と 404、エラー画面（`src/app/global-error.tsx`）。API は `src/api/routes` の 4 経路（クライアントメタデータ、Bluesky のコールバック、GitHub のコールバック、GitHub の webhook）。画面が呼ぶ Server Action、サイトマップ、OG 画像、`/_next/image` は AC6 に含める。

| AC | 期待結果 | 観測方法 |
| --- | --- | --- |
| AC1 | lockfile の版が下の「版」の表のとおりで、Issue の表の「現在」の版が残らず、「解消に必要な版」を満たす。直接依存のメジャーが変わらない。`next` の `postcss` を除く表のパッケージは、持ち込む側の宣言の範囲に入る | コマンド出力 |
| AC2 | 差分が `package.json`・`pnpm-lock.yaml`・`.thread/` だけで、`package.json` で変わるのは `next`・`hono` の版と、`next` が持ち込む `postcss` の `overrides` だけ | コマンド出力 |
| AC3 | pnpm 10（`flake.nix` の開発シェルのメジャー）で、3 つのコマンドの終了コードが更新前と同じ 0。ビルドのルート一覧が同じ | コマンド出力 |
| AC4 | `pnpm lint` の終了コードと指摘が更新前と同じ | コマンド出力 |
| AC5 | 同じデータと操作で、画面のテキスト・見た目・エラー出力が更新前と同じ | `browser` |
| AC6 | 同じ要求に対するステータス・ヘッダー・Cookie・本文が更新前と同じ。例外は webhook の 1 つで、`Content-Type` にカンマを含む要求は、`hono` の修正版が本文の検証の前に退ける。ステータスは同じ 400 で、エラーの文言が変わる | コマンド出力（HTTP の比較） |

## 対象の画面幅

プロジェクトに定めがないため、375px と 1280px とする。

## 画面の文言

変更なし。

## 版

| パッケージ | 更新前 | 更新後 | 持ち込む側 |
| --- | --- | --- | --- |
| `next` | 15.5.29 | 15.5.31 | 直接依存 |
| `hono` | 4.13.18 | 4.13.28 | 直接依存 |
| `vite` | 6.4.3 | 6.4.6 | `vitest` ほか |
| `postcss` | 8.4.31、8.5.3、8.5.15 | 8.5.35 | `next`、`@tailwindcss/postcss`、`vite` |
| `sharp` | 0.34.5 | 0.35.6 | `next` |
| `undici` | 6.21.2、7.30.2 | 6.29.2、7.30.5 | `@atproto-labs/fetch-node`、`smee-client`、`cheerio`、`open-graph-scraper` |
| `ws` | 8.18.1 | 8.23.4 | `@libsql/isomorphic-ws`、`jsdom` |
| `nanoid` | 3.3.11、3.3.12 | 3.3.20 | `postcss` |
| `source-map-js` | 1.2.1 | 1.3.0 | `postcss` |
| `cross-spawn` | 7.0.6 | 7.1.2 | `dotenv-cli` |
| `browserslist` | 4.24.4 | 4.30.0 | `@babel/*` |
| `semver` | 6.3.1、7.7.3 | 6.3.2、7.8.6 | `@babel/*`、`sharp` |
| `validator` | 13.15.0 | 13.15.35 | `smee-client` |
| `esbuild` | 0.28.0 | 0.28.2 | `tsx` |

`next` は[公式のセキュリティリリース](https://nextjs.org/blog/december-2026-security-release)が 15.5 系の修正版を 15.5.31 とし、`hono` は [4.13.28 のリリース](https://github.com/honojs/hono/releases/tag/v4.13.28)がセキュリティ修正を含む。

## スコープ

- 触れるのは `package.json` と `pnpm-lock.yaml`、この記録だけ
- 表のパッケージが新しい版で求める依存は、lockfile で一緒に動く
- 直接依存のメジャー更新はしない

## 根拠

比較の「更新前」は 8e434f2。両方とも Node 22.24.0・pnpm 10.28.0 で、同じ初期データと、GitHub・Bluesky・OAuth サーバー・OG 取得先の代わりをするローカルの応答を使った。

| AC | 結果 |
| --- | --- |
| AC1 | 充足。`pnpm-lock.yaml` の版が上の表と一致。lockfile の作り方は `adr.md` |
| AC2 | 充足。`git diff --stat` と `package.json` の差分 |
| AC3 | 充足。3 つとも更新前後で終了コード 0。ルート一覧は同じ、ビルド後の CSS はバイト単位で同じ |
| AC4 | 充足。`flake.nix` の開発シェル（Node 22.14.0・pnpm 10.4.1・biome 1.9.4）で実行し、終了コード 0・指摘 0 件（227 ファイル）。更新前も同じ |
| AC5 | 充足。更新前の 1 回目と比べ、81 場面のうち 80 で、画面のテキスト・コンソール・ページのエラーが一致。残る 1 場面（サインアウトの直後）の差は、Next.js が画面の遷移を読み上げ用に伝える、目に見えない要素の有無だけ。画像は 67 場面がピクセル単位で一致し、残る 14 場面の差は現在時刻の表示と点滅するアイコン。更新前の 1 回目と 2 回目を比べても、テキストは 1 場面（同じ要素の有無）、画像は 15 場面（同じ種類の差、通知の表示位置、描画の丸め）で差が出る。エラー画面は、読み込みを 1 つ失敗させて 2 つの幅で開き、テキスト・画像・戻るリンクの動きが一致 |
| AC6 | 充足。132 要求のうち 129 の応答が、ビルドごとに変わる識別子と時刻を除いて一致。残る 3 つは AC6 の例外にあたる webhook。OG 画像と `/_next/image` の画像はバイト単位で一致 |

AC5 の 81 場面は、未ログインと所有者それぞれの 8 画面・404・検索 0 件・2 ページ目を 2 つの幅で開いたもの、テーマ切替と再読み込み、画面内の遷移、サインイン（空欄・失敗・成功）、リポジトリの検索と接続、ノートの同期、プロフィールの同期、Bluesky への投稿、ノート・ブック・アカウントの削除、サインアウト、各ダイアログ。エラー画面はこの 81 場面と別に見た。

### 変更が届く箇所

| 箇所 | 確かめ方 |
| --- | --- |
| `next` を使う全画面・Server Action・`/_next/image`・OG 画像・サイトマップ | AC3、AC5、AC6。`next dev --turbopack` は 5 画面と API 1 経路が更新前後とも 200 |
| `hono` を使う API とミドルウェア | AC6（webhook への 16 要求を含む） |
| `undici` 7 を使う OG の取得（`src/lib/open-graph.ts`） | AC5 の OG カード、AC6 の正常・リダイレクト・OG なし・私設アドレス・不正な URL・不明なホスト |
| `undici` 6 を使う Bluesky のサインイン | AC5、AC6 |
| `sharp` を使う画像の最適化 | AC6 |
| `ws` を使う `@libsql/isomorphic-ws` | ローカルの WebSocket サーバーとの往復が更新前後とも成功 |
| `postcss`・`nanoid`・`source-map-js`・`browserslist` を使うビルド | AC3 |
| `vite`・`jsdom` を使う `vitest` | 使い捨てのテスト 2 件が更新前後とも成功。リポジトリにテストはなく、`pnpm test` は更新前後とも「No test files found」で終了コード 1 |
| `esbuild`・`cross-spawn`・`dotenv-cli` を使う `drizzle-kit` | 空の DB への `migrate` と `generate` が更新前後とも同じ結果 |
| `validator` を使う `smee-client` | `smee --help` と不正な URL のエラーが更新前後で同じ |

振る舞いの追加・変更がないので、足したテストと変異の記録はない。

### 未観測

- 実際の GitHub・Bluesky・Turso との通信
