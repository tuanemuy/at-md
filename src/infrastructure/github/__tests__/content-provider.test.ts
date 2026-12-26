// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { DefaultGitHubContentProvider } from "../content-provider";

afterEach(() => {
  vi.unstubAllGlobals();
});

// GitHubのドキュメントが、検証の実装を確かめるために公開している値
// https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries#testing-the-webhook-payload-validation
const secret = "It's a Secret to Everybody";
const payload = "Hello, World!";
const digest =
  "757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";

function createProvider(webhookSecret: string) {
  return new DefaultGitHubContentProvider({
    config: {
      appId: "1",
      privateKey: "unused",
      webhookUrl: "https://example.com/webhook",
      webhookSecret,
    },
  });
}

test("GitHubの公開している署名の場合に検証すると一致すること", async () => {
  const result = await createProvider(secret).validateWebhook(
    payload,
    `sha256=${digest}`,
  );

  expect(result._unsafeUnwrap()).toBe(true);
});

test.each([
  ["本文が違う", secret, "Hello, World?", `sha256=${digest}`],
  ["本文が空", secret, "", `sha256=${digest}`],
  ["シークレットが違う", "another secret", payload, `sha256=${digest}`],
  [
    "ダイジェストの1文字が違う",
    secret,
    payload,
    `sha256=${digest.slice(0, -1)}8`,
  ],
  [
    "ダイジェストが途中で切れている",
    secret,
    payload,
    `sha256=${digest.slice(0, 32)}`,
  ],
  ["ダイジェストが空", secret, payload, "sha256="],
  ["方式の接頭辞がない", secret, payload, digest],
  ["シークレットの値そのもの", secret, payload, secret],
])(
  "%s場合に検証すると一致しないこと",
  async (_, webhookSecret, body, signature) => {
    const result = await createProvider(webhookSecret).validateWebhook(
      body,
      signature,
    );

    expect(result._unsafeUnwrap()).toBe(false);
  },
);

test("シークレットが空の場合に検証するとエラーになること", async () => {
  const result = await createProvider("").validateWebhook(
    payload,
    `sha256=${digest}`,
  );

  expect(result.isErr()).toBe(true);
});

test.each([
  ["本文がある", { content: "IyBU", size: 3 }, "# T"],
  ["空のファイル", { content: "", size: 0 }, ""],
  ["大きすぎて本文が返らない", { content: "", size: 2_000_000 }, null],
])(
  "%s場合に本文を取得すると空のファイルと取得の失敗を区別すること",
  async (_, data, expected) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ type: "file", ...data })),
    );

    const result = await createProvider(secret).getContent(
      "made-up-token",
      "alice",
      "notes",
      "a.md",
    );

    expect(result.unwrapOr(null)).toBe(expected);
  },
);
