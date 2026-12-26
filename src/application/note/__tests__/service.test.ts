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
const listPaths = vi.fn();
const updateBook = vi.fn();
const createOrUpdateNote = vi.fn();
const findNoteById = vi.fn();
const deleteNote = vi.fn();

const service = new NoteService({
  deps: {
    githubConnectionRepository: {
      findByUserId,
    } as unknown as GitHubConnectionRepository,
    githubContentProvider: {
      getContent,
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
  listPaths.mockReturnValue(okAsync(["a.md"]));
  updateBook.mockReturnValue(okAsync({}));
  createOrUpdateNote.mockReturnValue(okAsync({ id: "note" }));
  findNoteById.mockReturnValue(okAsync({ id: "note", userId: "alice" }));
  deleteNote.mockReturnValue(okAsync(undefined));
});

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
