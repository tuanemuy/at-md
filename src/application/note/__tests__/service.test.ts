// @vitest-environment node
import type { GitHubConnectionRepository } from "@/domain/account/repositories/github-connection-repository";
import type { GitHubContentProvider } from "@/domain/note/adapters/github-content-provider";
import type { BookRepository } from "@/domain/note/repositories/book-repository";
import type { NoteRepository } from "@/domain/note/repositories/note-repository";
import type { TagRepository } from "@/domain/note/repositories/tag-repository";
import {
  ApplicationServiceError,
  RepositoryError,
  RepositoryErrorCode,
} from "@/domain/types/error";
import { logger } from "@/lib/logger";
import { errAsync, okAsync } from "neverthrow";
import { beforeEach, expect, test, vi } from "vitest";
import { NoteService } from "../service";

const findByUserId = vi.fn();
const getContent = vi.fn();
const getContentByInstallation = vi.fn();
const listPaths = vi.fn();
const updateBook = vi.fn();
const createOrUpdateNote = vi.fn();
const findNoteById = vi.fn();
const deleteNote = vi.fn();
const deleteNoteByPath = vi.fn();

const service = new NoteService({
  deps: {
    githubConnectionRepository: {
      findByUserId,
    } as unknown as GitHubConnectionRepository,
    githubContentProvider: {
      getContent,
      getContentByInstallation,
      listPaths,
    } as unknown as GitHubContentProvider,
    bookRepository: {
      findByOwnerAndRepo: () =>
        okAsync({
          id: "book",
          userId: "alice",
          details: { name: "Alice", description: "" },
        }),
      update: updateBook,
    } as unknown as BookRepository,
    noteRepository: {
      createOrUpdate: createOrUpdateNote,
      findById: findNoteById,
      delete: deleteNote,
      deleteByPath: deleteNoteByPath,
    } as unknown as NoteRepository,
    tagRepository: {
      deleteUnused: () => okAsync(undefined),
    } as unknown as TagRepository,
  },
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(logger, "error").mockReturnValue();
  findByUserId.mockReturnValue(okAsync({ accessToken: "made-up-token" }));
  getContent.mockReturnValue(okAsync("---\naccess: public\n---\n# Title"));
  getContentByInstallation.mockReturnValue(
    okAsync("---\naccess: public\n---\n# Title"),
  );
  listPaths.mockReturnValue(okAsync(["a.md"]));
  updateBook.mockReturnValue(okAsync({}));
  createOrUpdateNote.mockReturnValue(okAsync({ id: "note" }));
  findNoteById.mockReturnValue(okAsync({ id: "note", userId: "alice" }));
  deleteNote.mockReturnValue(okAsync(undefined));
  deleteNoteByPath.mockReturnValue(okAsync(undefined));
});

function push(paths: {
  added?: string[];
  removed?: string[];
  modified?: string[];
}) {
  return service.pushNotes({
    owner: "alice",
    repo: "notes",
    installationId: 1,
    commits: [
      {
        id: "1",
        message: "",
        timestamp: "2026-01-01T00:00:00Z",
        url: "https://example.com/commit/1",
        added: [],
        removed: [],
        modified: [],
        ...paths,
      },
    ],
  });
}

test("他のユーザーのブックの場合にノートを同期するとGitHubにもデータにも触れず記録を残してエラーになること", async () => {
  const result = await service.syncNotes({
    userId: "bob",
    owner: "alice",
    repo: "notes",
  });

  expect(result._unsafeUnwrapErr()).toBeInstanceOf(ApplicationServiceError);
  expect(getContent).not.toHaveBeenCalled();
  expect(listPaths).not.toHaveBeenCalled();
  expect(updateBook).not.toHaveBeenCalled();
  expect(createOrUpdateNote).not.toHaveBeenCalled();
  expect(logger.error).toHaveBeenCalledOnce();
});

test("自分のブックの場合にノートを同期するとノートを保存すること", async () => {
  const result = await service.syncNotes({
    userId: "alice",
    owner: "alice",
    repo: "notes",
  });

  expect(result._unsafeUnwrap()).toEqual({ synced: 1 });
  expect(createOrUpdateNote).toHaveBeenCalledOnce();
});

test("自分のノートの場合に削除するとそのノートを削除すること", async () => {
  const result = await service.deleteNote({ userId: "alice", noteId: "note" });

  expect(result.isOk()).toBe(true);
  expect(deleteNote).toHaveBeenCalledExactlyOnceWith("note");
});

test("すでにないノートの場合に削除すると何も削除せず成功すること", async () => {
  findNoteById.mockReturnValue(
    errAsync(new RepositoryError(RepositoryErrorCode.NOT_FOUND, "Not found")),
  );

  const result = await service.deleteNote({ userId: "alice", noteId: "note" });

  expect(result.isOk()).toBe(true);
  expect(deleteNote).not.toHaveBeenCalled();
});

test("他のユーザーのノートの場合に削除すると何も削除せず記録を残してエラーになること", async () => {
  const result = await service.deleteNote({ userId: "bob", noteId: "note" });

  expect(result._unsafeUnwrapErr()).toBeInstanceOf(ApplicationServiceError);
  expect(deleteNote).not.toHaveBeenCalled();
  expect(logger.error).toHaveBeenCalledOnce();
});

test("ノートの取得に失敗した場合に削除すると何も削除せずエラーになること", async () => {
  findNoteById.mockReturnValue(
    errAsync(new RepositoryError(RepositoryErrorCode.DATA_ERROR, "Failed")),
  );

  const result = await service.deleteNote({ userId: "alice", noteId: "note" });

  expect(result._unsafeUnwrapErr()).toBeInstanceOf(ApplicationServiceError);
  expect(deleteNote).not.toHaveBeenCalled();
});

test("フォルダー内のノートの場合に保存すると最初の区切りだけを変えたパスにすること", async () => {
  await push({ added: ["docs/guide/a.md"] });

  expect(createOrUpdateNote).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ path: "docs--guide/a.md" }),
  );
});

test("ノートを消したpushの場合に反映すると保存時と同じパスのノートを削除すること", async () => {
  const result = await push({
    removed: ["a.md", "docs/a.md", "docs/guide/a.md", "README.md", "a.png"],
  });

  expect(result.isOk()).toBe(true);
  expect(deleteNoteByPath).toHaveBeenCalledExactlyOnceWith("book", [
    "a.md",
    "docs--a.md",
    "docs--guide/a.md",
  ]);
});

test("改名の前後でノートのパスが同じ場合に反映するとノートが残ること", async () => {
  await push({ removed: ["docs/a.md"], added: ["docs--a.md"] });

  expect(deleteNoteByPath).toHaveBeenCalledWith("book", ["docs--a.md"]);
  expect(createOrUpdateNote).toHaveBeenCalledOnce();
  expect(deleteNoteByPath.mock.invocationCallOrder[0]).toBeLessThan(
    createOrUpdateNote.mock.invocationCallOrder[0],
  );
});

test.each([
  ["非公開", "---\naccess: private\n---\n# Title"],
  ["限定公開", "---\naccess: limited\n---\n# Title"],
  ["公開の指定がない", "# Title"],
  ["空", ""],
])(
  "ノートの内容が%sの場合にpushや同期で反映するとサイトのノートを削除すること",
  async (_, content) => {
    getContentByInstallation.mockReturnValue(okAsync(content));
    getContent.mockReturnValue(okAsync(content));
    listPaths.mockReturnValue(okAsync(["docs/a.md"]));

    await push({ modified: ["docs/a.md"] });
    await service.syncNotes({ userId: "alice", owner: "alice", repo: "notes" });

    expect(deleteNoteByPath.mock.calls).toEqual([
      ["book", ["docs--a.md"]],
      ["book", ["docs--a.md"]],
    ]);
    expect(createOrUpdateNote).not.toHaveBeenCalled();
  },
);

test("本文の取得に失敗した場合にpushや同期で反映するとノートを保存も削除もしないこと", async () => {
  getContentByInstallation.mockReturnValue(errAsync(new Error("Failed")));
  getContent.mockReturnValue(errAsync(new Error("Failed")));

  await push({ modified: ["a.md"] });
  await service.syncNotes({ userId: "alice", owner: "alice", repo: "notes" });

  expect(deleteNoteByPath).not.toHaveBeenCalled();
  expect(createOrUpdateNote).not.toHaveBeenCalled();
});

test("ノートの削除に失敗した場合に反映すると記録を残すこと", async () => {
  deleteNoteByPath.mockReturnValue(
    errAsync(new RepositoryError(RepositoryErrorCode.DATA_ERROR, "Failed")),
  );

  await push({ removed: ["a.md"] });

  expect(logger.error).toHaveBeenCalledOnce();
});
