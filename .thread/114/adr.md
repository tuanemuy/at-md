# 設計判断

## ADR-001: `next` が固定する `postcss` を `overrides` で上げる

### Context

`next` 15.5.31 は `postcss` を `8.4.31` に固定している。lockfile の更新では上がらず、修正版を含む 8.5 系にするには指定を上書きするか、`next` のメジャーを上げるしかない。

### Decision

`package.json` の `pnpm.overrides` に `"next>postcss": "^8.5.23"` を足す。対象は `next` が持ち込む `postcss` だけにする。

- `next` のメジャーを上げる案は、直接依存を今のメジャーの中で上げる方針から外れる
- すべての `postcss` を対象にする案は、範囲内で上がるほかのパッケージまで固定の対象にする

### Consequences

- `next` は検証していない組み合わせの `postcss` で動く。メジャーは同じ 8 で、ビルド後の CSS は更新前とバイト単位で同じ
- `next` が `postcss` の指定を 8.5.23 以上に上げたら、この指定は要らなくなる
- `package.json` の `pnpm` フィールドを読むのは pnpm 10 まで。`flake.nix` の開発シェルは 10.4.1。pnpm 11 以降に移るときは、`pnpm-workspace.yaml` へ移す（同じフィールドの `onlyBuiltDependencies` も同じ）

## ADR-002: `vite` を直接依存に足さない

### Context

`vite` は `vitest` などの peer dependency として pnpm が自動で入れている。`pnpm update --depth Infinity vite` では、自動で入った peer の版は上がらない。

### Decision

`package.json` には足さず、lockfile の版だけを 6.4.6 にする。devDependencies に一時的に足して版を上げ、外してから `pnpm install --lockfile-only` で lockfile を作り直した。この手順は `rollup` と `picomatch` も範囲内の最新へ動かす。`vite` 6.4.6 は今の版のままで足りるので、一時的な `overrides` で元の版に戻し、`overrides` を外して lockfile を作り直した。

この環境で pnpm が lockfile を作り直すと、レジストリの応答の形によって `libc` と `deprecated` の欄が落ちる。`libc` が落ちると、使わない musl 用のバイナリも入る。`libc` は `pnpm install --lockfile-only --fix-lockfile --config.minimum-release-age=1440` で戻し、`deprecated` は更新前の lockfile の値を戻した。

- devDependencies に足す案は、コードが直接使わないパッケージを依存に加えることになる

### Consequences

- `vite` の版は lockfile だけが持つ
