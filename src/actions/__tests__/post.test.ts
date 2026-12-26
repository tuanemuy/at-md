// @vitest-environment node
import { logger } from "@/lib/logger";
import { errAsync, okAsync } from "neverthrow";
import { beforeEach, expect, test, vi } from "vitest";
import { postNote } from "../post";

const { validateSession, getBook, postNoteService } = vi.hoisted(() => ({
  validateSession: vi.fn(),
  getBook: vi.fn(),
  postNoteService: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("../container", () => ({
  container: {
    accountService: { validateSession },
    noteService: { getBook },
    postService: { postNote: postNoteService },
  },
}));

const post = { id: "post" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(logger, "error").mockReturnValue();
  validateSession.mockReturnValue(
    okAsync({ user: { id: "bob", did: "did:plc:bob" } }),
  );
  getBook.mockReturnValue(okAsync({ id: "book", userId: "bob" }));
  postNoteService.mockReturnValue(okAsync(post));
});

test("自分のブックの場合にノートを投稿すると自分のアカウントで投稿すること", async () => {
  const result = await postNote("book", "a.md", "text");

  expect(result).toEqual(post);
  expect(getBook).toHaveBeenCalledExactlyOnceWith({ bookId: "book" });
  expect(postNoteService).toHaveBeenCalledExactlyOnceWith({
    userId: "bob",
    bookId: "book",
    notePath: "a.md",
    did: "did:plc:bob",
    text: "text",
  });
});

test.each([
  ["他のユーザーのブックの", okAsync({ id: "book", userId: "alice" })],
  ["ブックが見つからない", errAsync(new Error("Book not found"))],
])(
  "%s場合にノートを投稿すると投稿せず失敗を記録して返すこと",
  async (_, book) => {
    getBook.mockReturnValue(book);

    const result = await postNote("book", "a.md", "text");

    expect(result).toBeNull();
    expect(postNoteService).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledOnce();
  },
);

test("ログインしていない場合にノートを投稿すると投稿せず失敗を返すこと", async () => {
  validateSession.mockReturnValue(errAsync(new Error("No session")));

  const result = await postNote("book", "a.md", "text");

  expect(result).toBeNull();
  expect(postNoteService).not.toHaveBeenCalled();
});
