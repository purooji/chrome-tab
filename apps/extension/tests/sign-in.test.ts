import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleSignIn } from "../entrypoints/background";
import { type SignInApi, SignInCancelledError, signInWithGoogle } from "../utils/sign-in";

const REDIRECT_URL = "https://ext-id.chromiumapp.org/";
const AUTH_URL = "https://supabase.example/auth/v1/authorize?provider=google";

function createApi() {
  return {
    identity: {
      getRedirectURL: vi.fn(() => REDIRECT_URL),
      launchWebAuthFlow: vi.fn(
        async (_details: { url: string; interactive?: boolean }): Promise<string | undefined> =>
          `${REDIRECT_URL}?code=abc123`,
      ),
    },
    auth: {
      signInWithOAuth: vi.fn(async () => ({
        data: { provider: "google", url: AUTH_URL as string | null },
        error: null as Error | null,
      })),
      exchangeCodeForSession: vi.fn(async (_code: string) => ({
        data: {},
        error: null as Error | null,
      })),
    },
  };
}

const asApi = (api: ReturnType<typeof createApi>) => api as unknown as SignInApi;

describe("signInWithGoogle", () => {
  it("認証URLを取得して認証ウィンドウを開き、返ってきたコードでセッションを作る", async () => {
    const api = createApi();

    await signInWithGoogle(asApi(api));

    expect(api.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: REDIRECT_URL, skipBrowserRedirect: true },
    });
    expect(api.identity.launchWebAuthFlow).toHaveBeenCalledWith({
      url: AUTH_URL,
      interactive: true,
    });
    expect(api.auth.exchangeCodeForSession).toHaveBeenCalledWith("abc123");
  });

  it("認証URLを取得できなければ認証ウィンドウを開かずに失敗する", async () => {
    const api = createApi();
    api.auth.signInWithOAuth.mockResolvedValueOnce({
      data: { provider: "google", url: null },
      error: new Error("oauth"),
    });

    await expect(signInWithGoogle(asApi(api))).rejects.toThrow("oauth");
    expect(api.identity.launchWebAuthFlow).not.toHaveBeenCalled();
  });

  it("ユーザーが認証ウィンドウを閉じたらキャンセルとして扱う", async () => {
    const api = createApi();
    api.identity.launchWebAuthFlow.mockRejectedValueOnce(
      new Error("The user did not approve access."),
    );

    await expect(signInWithGoogle(asApi(api))).rejects.toBeInstanceOf(SignInCancelledError);
    expect(api.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("認証ウィンドウから応答URLが返らなければキャンセルとして扱う", async () => {
    const api = createApi();
    api.identity.launchWebAuthFlow.mockResolvedValueOnce(undefined);

    await expect(signInWithGoogle(asApi(api))).rejects.toBeInstanceOf(SignInCancelledError);
  });

  it("キャンセル以外の認証ウィンドウのエラーはそのまま伝える", async () => {
    const api = createApi();
    api.identity.launchWebAuthFlow.mockRejectedValueOnce(
      new Error("Authorization page could not be loaded."),
    );

    const promise = signInWithGoogle(asApi(api));
    await expect(promise).rejects.toThrow("Authorization page could not be loaded.");
    await expect(promise).rejects.not.toBeInstanceOf(SignInCancelledError);
  });

  it("応答URLにコードが無ければ失敗する（キャンセル扱いにしない）", async () => {
    const api = createApi();
    api.identity.launchWebAuthFlow.mockResolvedValueOnce(`${REDIRECT_URL}?error=access_denied`);

    const promise = signInWithGoogle(asApi(api));
    await expect(promise).rejects.toThrow();
    await expect(promise).rejects.not.toBeInstanceOf(SignInCancelledError);
    expect(api.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("セッションの作成に失敗したらエラーを伝える", async () => {
    const api = createApi();
    api.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: {},
      error: new Error("exchange"),
    });

    await expect(signInWithGoogle(asApi(api))).rejects.toThrow("exchange");
  });
});

describe("handleSignIn", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("形式が不正なメッセージは認証を始めずに失敗を返す", async () => {
    const api = createApi();

    expect(await handleSignIn({ type: "sign-in-x" }, async () => asApi(api))).toEqual({
      ok: false,
      reason: "failed",
      error: expect.any(String),
    });
    expect(api.auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("ログインに成功したら ok を返す", async () => {
    const api = createApi();

    expect(await handleSignIn({ type: "sign-in" }, async () => asApi(api))).toEqual({ ok: true });
  });

  it("キャンセルされたら cancelled を返す", async () => {
    const api = createApi();
    api.identity.launchWebAuthFlow.mockRejectedValueOnce(
      new Error("The user did not approve access."),
    );

    expect(await handleSignIn({ type: "sign-in" }, async () => asApi(api))).toEqual({
      ok: false,
      reason: "cancelled",
      error: "ログインがキャンセルされました。",
    });
  });

  it("その他のエラーでは failed を返す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = createApi();
    api.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: {},
      error: new Error("exchange"),
    });

    expect(await handleSignIn({ type: "sign-in" }, async () => asApi(api))).toEqual({
      ok: false,
      reason: "failed",
      error: expect.any(String),
    });
  });

  it("進行中に再度呼ばれても認証ウィンドウは1つだけ開き、同じ結果を返す", async () => {
    const api = createApi();
    const loadApi = async () => asApi(api);

    const [first, second] = await Promise.all([
      handleSignIn({ type: "sign-in" }, loadApi),
      handleSignIn({ type: "sign-in" }, loadApi),
    ]);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(api.identity.launchWebAuthFlow).toHaveBeenCalledTimes(1);
  });

  it("完了後（キャンセル後も含む）は再びログインを始められる", async () => {
    const api = createApi();
    api.identity.launchWebAuthFlow.mockRejectedValueOnce(
      new Error("The user did not approve access."),
    );
    const loadApi = async () => asApi(api);

    expect((await handleSignIn({ type: "sign-in" }, loadApi)).ok).toBe(false);
    expect(await handleSignIn({ type: "sign-in" }, loadApi)).toEqual({ ok: true });
    expect(api.identity.launchWebAuthFlow).toHaveBeenCalledTimes(2);
  });
});
