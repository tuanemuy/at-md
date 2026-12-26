// @vitest-environment node
import { createHmac } from "node:crypto";
import { NoteService } from "@/application/note/service";
import { DefaultGitHubContentProvider } from "@/infrastructure/github/content-provider";
import { logger } from "@/lib/logger";
import { Hono } from "hono";
import { okAsync } from "neverthrow";
import { afterEach, expect, test, vi } from "vitest";
import type { Container, HonoEnv } from "../../app";
import { handleHTTPException } from "../../error";
import { bookRoutes } from "../book";

afterEach(() => {
  vi.restoreAllMocks();
});

const secret = "webhook-secret";
const push = {
  ref: "refs/heads/main",
  repository: {
    owner: { login: "alice" },
    name: "notes",
    default_branch: "main",
  },
  installation: { id: 1 },
  commits: [
    {
      id: "1",
      message: "日本語のコミット",
      timestamp: "2026-01-01T00:00:00Z",
      url: "https://example.com/commit/1",
      added: ["added.md"],
      removed: ["removed.md"],
      modified: ["modified.md"],
    },
  ],
};

function sign(body: string, key = secret) {
  return `sha256=${createHmac("sha256", key).update(body).digest("hex")}`;
}

function setup(webhookSecret = secret) {
  const noteService = new NoteService({
    deps: {
      githubContentProvider: new DefaultGitHubContentProvider({
        config: {
          appId: "1",
          privateKey: "unused",
          webhookUrl: "https://example.com/webhook",
          webhookSecret,
        },
      }),
    } as unknown as ConstructorParameters<typeof NoteService>[0]["deps"],
  });
  const pushNotes = vi
    .spyOn(noteService, "pushNotes")
    .mockReturnValue(okAsync({ synced: 1, added: [] }));

  const app = new Hono<HonoEnv>();
  app.onError(handleHTTPException);
  app.use(async (c, next) => {
    c.set("container", { noteService } as unknown as Container);
    await next();
  });
  app.route("/book", bookRoutes);

  const post = (body: string, headers: Record<string, string>) =>
    app.request("/book/github/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-GitHub-Event": "push",
        ...headers,
      },
      body,
    });

  return { post, pushNotes };
}

test("正しい署名の場合にpushを受け取るとノートに反映すること", async () => {
  const { post, pushNotes } = setup();
  // GitHubの本文は、JSON.stringifyの出力と空白やエスケープが一致するとは限らない
  const body = JSON.stringify(push, null, 2);

  const response = await post(body, { "X-Hub-Signature-256": sign(body) });

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ synced: 1, added: [] });
  expect(pushNotes).toHaveBeenCalledExactlyOnceWith({
    owner: "alice",
    repo: "notes",
    installationId: 1,
    commits: push.commits,
  });
});

test.each([
  ["ほかのブランチ", "refs/heads/draft"],
  ["タグ", "refs/tags/main"],
])(
  "%sの場合にpushを受け取ると200を返しノートに反映しないこと",
  async (_, ref) => {
    const { post, pushNotes } = setup();
    const body = JSON.stringify({ ...push, ref });

    const response = await post(body, { "X-Hub-Signature-256": sign(body) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ synced: 0, added: [] });
    expect(pushNotes).not.toHaveBeenCalled();
  },
);

const body = JSON.stringify(push);

test.each<[string, Record<string, string>]>([
  ["署名がない", {}],
  ["署名が空", { "X-Hub-Signature-256": "" }],
  ["署名がでたらめ", { "X-Hub-Signature-256": "sha256=invalid" }],
  [
    "別のシークレットで署名した",
    { "X-Hub-Signature-256": sign(body, "another-secret") },
  ],
  [
    "別の本文に対する署名",
    { "X-Hub-Signature-256": sign(JSON.stringify({ ...push, commits: [] })) },
  ],
])(
  "%s場合にpushを受け取ると401を返しノートに反映しないこと",
  async (_, headers) => {
    const { post, pushNotes } = setup();

    const response = await post(body, headers);

    expect(response.status).toBe(401);
    expect(pushNotes).not.toHaveBeenCalled();
  },
);

test("署名が一致しない場合にpushを受け取ると配信IDを記録すること", async () => {
  const warn = vi.spyOn(logger, "warn").mockReturnValue();
  const { post } = setup();

  await post(body, {
    "X-GitHub-Delivery": "delivery-id",
    "X-Hub-Signature-256": "sha256=invalid",
  });

  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.any(String), {
    delivery: "delivery-id",
  });
});

test("本文が空の場合に受け取ると401を返しノートに反映しないこと", async () => {
  const { post, pushNotes } = setup();

  const response = await post("", { "X-Hub-Signature-256": sign(body) });

  expect(response.status).toBe(401);
  expect(pushNotes).not.toHaveBeenCalled();
});

test("シークレットが空の場合にpushを受け取ると500を返し原因を記録してノートに反映しないこと", async () => {
  const error = vi.spyOn(logger, "error").mockReturnValue();
  const { post, pushNotes } = setup("");

  const response = await post(body, {
    "X-Hub-Signature-256": "sha256=invalid",
  });

  expect(response.status).toBe(500);
  expect(error).toHaveBeenCalledExactlyOnceWith(
    expect.any(String),
    expect.objectContaining({
      cause: expect.objectContaining({ cause: expect.any(Error) }),
    }),
  );
  expect(pushNotes).not.toHaveBeenCalled();
});

test("正しい署名でも本文が不正な場合にpushを受け取ると400を返しノートに反映しないこと", async () => {
  const { post, pushNotes } = setup();
  const invalid = JSON.stringify({ ...push, installation: undefined });

  const response = await post(invalid, {
    "X-Hub-Signature-256": sign(invalid),
  });

  expect(response.status).toBe(400);
  expect(pushNotes).not.toHaveBeenCalled();
});

test("正しい署名でもpush以外のイベントの場合に受け取ると400を返しノートに反映しないこと", async () => {
  const { post, pushNotes } = setup();

  const response = await post(body, {
    "X-GitHub-Event": "ping",
    "X-Hub-Signature-256": sign(body),
  });

  expect(response.status).toBe(400);
  expect(pushNotes).not.toHaveBeenCalled();
});
