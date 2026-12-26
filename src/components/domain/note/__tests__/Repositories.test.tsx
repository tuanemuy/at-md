import { addBook, searchRepositories } from "@/actions/note";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Repositories } from "../Repositories";

vi.mock("@/actions/note", () => ({
  addBook: vi.fn(async () => true),
  searchRepositories: vi.fn(async () => ({
    repositories: [
      { owner: "alice", name: "notes", fullName: "alice/notes" },
      { owner: "alice", name: "used", fullName: "alice/used" },
    ],
    count: 2,
  })),
}));

afterEach(cleanup);

test("リポジトリの一覧を表示した場合に未連携のリポジトリを連携するとそのリポジトリでブックを追加すること", async () => {
  render(
    <Repositories
      owners={[{ type: "user", name: "alice" }]}
      usedRepositories={["alice/used"]}
    />,
  );

  const [connect, used] = await screen.findAllByRole<HTMLButtonElement>(
    "button",
    { name: /^Connect/ },
  );
  fireEvent.click(connect);
  await vi.waitFor(() => expect(addBook).toHaveBeenCalled());

  expect(searchRepositories).toHaveBeenCalledWith(
    "",
    { type: "user", name: "alice" },
    { order: "desc", orderBy: "updated", limit: 5, page: 1 },
  );
  expect(used.disabled).toBe(true);
  expect(vi.mocked(addBook).mock.calls).toEqual([
    [{ owner: "alice", repo: "notes" }],
  ]);
});
