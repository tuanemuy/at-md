// @vitest-environment node
import { errAsync, okAsync } from "neverthrow";
import { beforeEach, expect, test, vi } from "vitest";
import { addBook, deleteNote, searchRepositories, syncNotes } from "../note";

const { validateSession, noteService, redirect } = vi.hoisted(() => ({
  validateSession: vi.fn(),
  redirect: vi.fn(),
  noteService: {
    searchRepositories: vi.fn(),
    addBook: vi.fn(),
    syncNotes: vi.fn(),
    deleteNote: vi.fn(),
  },
}));

vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/server", () => ({
  after: (callback: () => Promise<void>) => callback(),
}));
vi.mock("../container", () => ({
  container: { accountService: { validateSession }, noteService },
}));

const owner = { type: "user", name: "alice" } as const;
const pagination = {
  order: "asc",
  orderBy: "updated",
  limit: 5,
  page: 1,
} as const;
const found = { repositories: [{ owner: "bob", name: "notes" }], count: 1 };

beforeEach(() => {
  vi.resetAllMocks();
  validateSession.mockReturnValue(okAsync({ user: { id: "bob" } }));
  noteService.searchRepositories.mockReturnValue(okAsync(found));
  noteService.addBook.mockReturnValue(okAsync({}));
  noteService.syncNotes.mockReturnValue(okAsync({ synced: 1 }));
  noteService.deleteNote.mockReturnValue(okAsync(undefined));
});

test("ログインしていない場合にリポジトリを検索すると何も取得せず空の結果を返すこと", async () => {
  validateSession.mockReturnValue(errAsync(new Error("No session")));

  const result = await searchRepositories("", owner, pagination);

  expect(result).toEqual({ repositories: [], count: 0 });
  expect(noteService.searchRepositories).not.toHaveBeenCalled();
});

test("ログインしている場合にリポジトリを検索すると自分のGitHub連携で取得すること", async () => {
  const result = await searchRepositories("no", owner, pagination);

  expect(result).toEqual(found);
  expect(noteService.searchRepositories).toHaveBeenCalledExactlyOnceWith({
    userId: "bob",
    query: "no",
    owner,
    pagination,
  });
});

test("ログインしていない場合にブックを追加すると何も追加せず失敗を返すこと", async () => {
  validateSession.mockReturnValue(errAsync(new Error("No session")));

  const result = await addBook({ owner: "alice", repo: "notes" });

  expect(result).toBe(false);
  expect(noteService.addBook).not.toHaveBeenCalled();
});

test("他のユーザーのIDを渡した場合にブックを追加すると自分のブックとして追加すること", async () => {
  // クライアントから届く値は型のとおりとは限らない
  const input = { userId: "alice", owner: "bob", repo: "notes" };

  const result = await addBook(input);

  expect(result).toBe(true);
  expect(noteService.addBook).toHaveBeenCalledExactlyOnceWith({
    userId: "bob",
    owner: "bob",
    repo: "notes",
  });
});

test("ブックの追加が失敗した場合に追加すると失敗を返すこと", async () => {
  noteService.addBook.mockReturnValue(errAsync(new Error("Already exists")));

  const result = await addBook({ owner: "alice", repo: "notes" });

  expect(result).toBe(false);
});

test("ログインしていない場合にノートを同期すると何も同期せず失敗を返すこと", async () => {
  validateSession.mockReturnValue(errAsync(new Error("No session")));

  const result = await syncNotes("alice", "notes");

  expect(result).toBe(false);
  expect(noteService.syncNotes).not.toHaveBeenCalled();
});

test("ログインしている場合にノートを同期すると自分のIDを添えて同期すること", async () => {
  const result = await syncNotes("alice", "notes");

  expect(result).toBe(true);
  expect(noteService.syncNotes).toHaveBeenCalledExactlyOnceWith({
    userId: "bob",
    owner: "alice",
    repo: "notes",
  });
});

test("ログインしていない場合にノートを削除すると何も削除せず移動もせず失敗を返すこと", async () => {
  validateSession.mockReturnValue(errAsync(new Error("No session")));

  const result = await deleteNote("note", "/bob.test");

  expect(result).toBe(false);
  expect(noteService.deleteNote).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

test("ログインしている場合にノートを削除すると自分のIDを添えて削除し移動すること", async () => {
  const result = await deleteNote("note", "/bob.test");

  expect(result).toBe(true);
  expect(noteService.deleteNote).toHaveBeenCalledExactlyOnceWith({
    userId: "bob",
    noteId: "note",
  });
  expect(redirect).toHaveBeenCalledExactlyOnceWith("/bob.test");
});

test("ノートの削除が拒否された場合に削除すると移動せず失敗を返すこと", async () => {
  noteService.deleteNote.mockReturnValue(errAsync(new Error("Not the owner")));

  const result = await deleteNote("note", "/bob.test");

  expect(result).toBe(false);
  expect(redirect).not.toHaveBeenCalled();
});
