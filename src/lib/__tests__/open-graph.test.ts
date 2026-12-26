// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import ogs from "open-graph-scraper";
import { beforeEach, expect, test, vi } from "vitest";
import { getLinkPreviews } from "../open-graph";

const cached = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (url: string) => Promise<unknown>) => (url: string) => {
    const result = fn(url);
    // キャッシュされるのは、例外にならなかった結果だけ
    result.then(cached, () => {});
    return result;
  },
}));
vi.mock("open-graph-scraper", { spy: true });

const image = [{ url: "https://example.com/image.png" }];

beforeEach(() => {
  cached.mockReset();
  vi.mocked(ogs)
    .mockReset()
    .mockResolvedValue({
      result: { ogTitle: "Title", ogDescription: "Description", ogImage: image },
    } as Awaited<ReturnType<typeof ogs>>);
});

test.each([
  ["段落", '<p><a href="https://example.com/">x</a></p>'],
  ["改行を挟む", '<p>\n<a href="https://example.com/">x</a>\n</p>'],
  ["箇条書き", '<ul>\n<li><a href="https://example.com/">x</a></li>\n</ul>'],
  [
    "ほかの属性やタグを含む",
    '<p><a target="_blank" href="https://example.com/" title="null"><code>x</code></a></p>',
  ],
])(
  "%sの中にリンクだけがある場合に取得するとプレビューを返すこと",
  async (_, html) => {
    expect(await getLinkPreviews(html)).toEqual(
      new Map([
        [
          "https://example.com/",
          {
            title: "Title",
            description: "Description",
            imageUrl: "https://example.com/image.png",
          },
        ],
      ]),
    );
  },
);

test.each([
  ["リンクがない", "<p>https://example.com/</p>"],
  ["前に文字がある", '<p>See <a href="https://example.com/">x</a></p>'],
  ["後に文字がある", '<p><a href="https://example.com/">x</a>.</p>'],
  ["相対パス", '<p><a href="/alice/notes">x</a></p>'],
  ["httpとhttps以外", '<p><a href="ftp://example.com/">x</a></p>'],
  ["リンク先がない", "<p><a>x</a></p>"],
])("%s場合に取得するとリンク先に接続しないこと", async (_, html) => {
  expect(await getLinkPreviews(html)).toEqual(new Map());
  expect(ogs).not.toHaveBeenCalled();
});

test("URLに文字参照を含む場合に取得すると元の文字に戻したURLで取得すること", async () => {
  const previews = await getLinkPreviews(
    '<p><a href="https://example.com/?a=1&amp;b=&quot;2&quot;">x</a></p>',
  );

  expect([...previews.keys()]).toEqual(['https://example.com/?a=1&b="2"']);
});

test("同じリンクが複数ある場合に取得すると1回だけ接続すること", async () => {
  await getLinkPreviews(
    '<p><a href="https://example.com/">x</a></p>'.repeat(3),
  );

  expect(ogs).toHaveBeenCalledOnce();
});

test("リンクが多すぎる場合に取得すると先頭の50件だけに接続すること", async () => {
  const html = Array.from(
    { length: 51 },
    (_, i) => `<p><a href="https://example.com/${i}">x</a></p>`,
  ).join("\n");

  expect((await getLinkPreviews(html)).size).toBe(50);
  expect(ogs).toHaveBeenCalledTimes(50);
});

test("一部のリンク先で画像がないか取得に失敗した場合に取得すると残りのプレビューを返すこと", async () => {
  vi.mocked(ogs)
    .mockResolvedValueOnce({ result: { ogTitle: "Title" } } as Awaited<
      ReturnType<typeof ogs>
    >)
    .mockRejectedValueOnce({ error: true });

  const previews = await getLinkPreviews(
    ["no-image", "failed", "ok"]
      .map((path) => `<p><a href="https://example.com/${path}">x</a></p>`)
      .join(""),
  );

  expect([...previews.keys()]).toEqual(["https://example.com/ok"]);
});

test("取得に失敗した場合に取得すると失敗をキャッシュしないこと", async () => {
  vi.mocked(ogs).mockRejectedValueOnce({ error: true });

  await getLinkPreviews('<p><a href="https://example.com/">x</a></p>');

  expect(cached).not.toHaveBeenCalled();
});

test("リンク先が応答しない場合に取得すると5秒で打ち切ること", async () => {
  vi.useFakeTimers();
  vi.mocked(ogs).mockReturnValueOnce(new Promise(() => {}));

  const previews = getLinkPreviews(
    '<p><a href="https://example.com/">x</a></p>',
  );
  await vi.advanceTimersByTimeAsync(5000);
  vi.useRealTimers();

  expect(await previews).toEqual(new Map());
});

test("リンク先が公開されていないアドレスの場合に取得すると接続しないこと", async () => {
  // モックをやめ、本物のopen-graph-scraperを使う
  vi.mocked(ogs).mockReset();
  const onRequest = vi.fn();
  const server = createServer((_, response) => {
    onRequest();
    response
      .setHeader("Content-Type", "text/html")
      .end(
        '<meta property="og:title" content="x"><meta property="og:image" content="https://example.com/x.png">',
      );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  const previews = await getLinkPreviews(
    `<p><a href="http://127.0.0.1:${port}/">x</a></p>`,
  );
  await new Promise((resolve) => server.close(resolve));

  await expect(vi.mocked(ogs).mock.results[0].value).rejects.toMatchObject({
    result: { error: expect.stringContaining("non-public IP") },
  });
  expect(previews).toEqual(new Map());
  expect(onRequest).not.toHaveBeenCalled();
});
