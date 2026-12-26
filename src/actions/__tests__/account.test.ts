// @vitest-environment node
import { errAsync, okAsync } from "neverthrow";
import { beforeEach, expect, test, vi } from "vitest";
import { getGitHubConnection, listGitHubInstallations } from "../account";

const accountService = vi.hoisted(() => ({
  validateSession: vi.fn(),
  getGitHubConnection: vi.fn(),
  listGitHubInstallations: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("../container", () => ({ container: { accountService } }));

const connection = { accessToken: "made-up-token" };
const installations = [{ id: 1 }];

beforeEach(() => {
  vi.resetAllMocks();
  accountService.validateSession.mockReturnValue(
    okAsync({ user: { id: "bob" } }),
  );
  accountService.getGitHubConnection.mockReturnValue(okAsync(connection));
  accountService.listGitHubInstallations.mockReturnValue(
    okAsync(installations),
  );
});

test("ログインしていない場合にGitHub連携の情報を取得すると何も返さないこと", async () => {
  accountService.validateSession.mockReturnValue(
    errAsync(new Error("No session")),
  );

  expect(await getGitHubConnection()).toEqual({
    success: false,
    connection: null,
  });
  expect(await listGitHubInstallations()).toEqual({
    success: false,
    installations: [],
  });
  expect(accountService.getGitHubConnection).not.toHaveBeenCalled();
  expect(accountService.listGitHubInstallations).not.toHaveBeenCalled();
});

test("ログインしている場合にGitHub連携の情報を取得すると自分の情報を返すこと", async () => {
  expect(await getGitHubConnection()).toEqual({ success: true, connection });
  expect(await listGitHubInstallations()).toEqual({
    success: true,
    installations,
  });
  expect(accountService.getGitHubConnection).toHaveBeenCalledExactlyOnceWith({
    userId: "bob",
  });
  expect(
    accountService.listGitHubInstallations,
  ).toHaveBeenCalledExactlyOnceWith({ userId: "bob" });
});
