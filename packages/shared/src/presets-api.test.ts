import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createPreset,
  deletePreset,
  listPresets,
  reorderPresets,
  StalePresetOrderError,
  updatePreset,
} from "./presets-api";

// ローカルSupabaseの固定デモ値（全環境共通、.env.exampleと同じ）
const URL = "http://127.0.0.1:54321";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const admin = createClient(URL, SERVICE_ROLE_KEY);

async function createTestUser(email: string): Promise<{ client: SupabaseClient; userId: string }> {
  const password = "test-password-123!";
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) {
    throw error ?? new Error("テストユーザーの作成に失敗しました");
  }

  const client = createClient(URL, ANON_KEY);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) {
    throw signInError;
  }

  return { client, userId: data.user.id };
}

describe("presetsのCRUD関数", () => {
  let userId: string;
  let client: SupabaseClient;

  beforeAll(async () => {
    try {
      await admin.auth.admin.listUsers({ perPage: 1 });
    } catch (error) {
      throw new Error(
        "ローカルSupabaseに接続できません。`supabase start`（または`make db-start`）を実行してから再度テストしてください。",
        { cause: error },
      );
    }

    const user = await createTestUser(`presets-api-test-${Date.now()}@example.com`);
    client = user.client;
    userId = user.userId;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("名前が空だと拒否される", async () => {
    await expect(
      createPreset(client, { name: "", urls: ["https://example.com"] }),
    ).rejects.toThrow();
  });

  it("urlsが0件だと拒否される", async () => {
    await expect(createPreset(client, { name: "授業用", urls: [] })).rejects.toThrow();
  });

  it("urlsに不正な値が入っていると拒否される", async () => {
    await expect(createPreset(client, { name: "授業用", urls: ["not-a-url"] })).rejects.toThrow();
  });

  it("urlsにhttp/https以外のスキームが入っていると拒否される", async () => {
    await expect(
      createPreset(client, { name: "授業用", urls: ["javascript:alert(1)"] }),
    ).rejects.toThrow();
    await expect(
      createPreset(client, { name: "授業用", urls: ["data:text/html,<script>alert(1)</script>"] }),
    ).rejects.toThrow();
    await expect(
      createPreset(client, { name: "授業用", urls: ["chrome://settings"] }),
    ).rejects.toThrow();
  });

  it("作成・一覧取得・更新・削除がひと通りできる", async () => {
    const created = await createPreset(client, {
      name: "授業用",
      urls: ["https://example.com/a", "https://example.com/b"],
    });
    expect(created.name).toBe("授業用");
    expect(created.urls).toEqual(["https://example.com/a", "https://example.com/b"]);

    const listed = await listPresets(client);
    expect(listed.map((p) => p.id)).toContain(created.id);

    const updated = await updatePreset(client, created.id, {
      name: "授業用（更新）",
      urls: ["https://example.com/c"],
    });
    expect(updated.name).toBe("授業用（更新）");
    expect(updated.urls).toEqual(["https://example.com/c"]);

    await deletePreset(client, created.id);

    const afterDelete = await listPresets(client);
    expect(afterDelete.map((p) => p.id)).not.toContain(created.id);
  });

  it("存在しないidの更新・削除は拒否される", async () => {
    const missingId = "00000000-0000-0000-0000-000000000000";

    await expect(
      updatePreset(client, missingId, { name: "存在しない", urls: ["https://example.com"] }),
    ).rejects.toThrow();
    await expect(deletePreset(client, missingId)).rejects.toThrow();
  });
});

describe("presetsの並び順（sort_order）", () => {
  let userId: string;
  let client: SupabaseClient;

  beforeAll(async () => {
    const user = await createTestUser(`presets-order-test-${Date.now()}@example.com`);
    client = user.client;
    userId = user.userId;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  // 並び順を確かめるため、各テストはプリセットを消して空の状態から始める
  async function clearPresets() {
    await admin.from("presets").delete().eq("user_id", userId);
  }

  async function createNamed(...names: string[]) {
    const created = [];
    for (const name of names) {
      created.push(await createPreset(client, { name, urls: ["https://example.com"] }));
    }
    return created;
  }

  const names = async () => (await listPresets(client)).map((p) => p.name);

  it("作ったプリセットは末尾に並ぶ（そのユーザーの最大値 + 1）", async () => {
    await clearPresets();
    const [a, b, c] = await createNamed("A", "B", "C");

    expect([a?.sort_order, b?.sort_order, c?.sort_order]).toEqual([0, 1, 2]);
    expect(await names()).toEqual(["A", "B", "C"]);
  });

  it("reorderPresets で並べた順に一覧が返る", async () => {
    await clearPresets();
    const [a, b, c] = await createNamed("A", "B", "C");

    await reorderPresets(client, [c?.id ?? "", a?.id ?? "", b?.id ?? ""]);

    const listed = await listPresets(client);
    expect(listed.map((p) => p.name)).toEqual(["C", "A", "B"]);
    expect(listed.map((p) => p.sort_order)).toEqual([0, 1, 2]);
  });

  it("削除して隙間ができても順番は保たれ、新しいプリセットは末尾に並ぶ", async () => {
    await clearPresets();
    const [, b] = await createNamed("A", "B", "C");
    await deletePreset(client, b?.id ?? "");

    const [d] = await createNamed("D");

    expect(d?.sort_order).toBe(3);
    expect(await names()).toEqual(["A", "C", "D"]);
  });

  it("sort_order が同じなら作成の古い順に並ぶ", async () => {
    await clearPresets();
    const created = await createNamed("A", "B", "C");
    // 別の端末で同時に作った場合などを想定して、全部同じ値にする
    await admin
      .from("presets")
      .update({ sort_order: 0 })
      .in(
        "id",
        created.map((p) => p.id),
      );

    expect(await names()).toEqual(["A", "B", "C"]);
  });

  it("同じIDが2回含まれる並び・不正なIDは、送る前に拒否する", async () => {
    await clearPresets();
    const [a, b] = await createNamed("A", "B");

    await expect(reorderPresets(client, [a?.id ?? "", b?.id ?? "", a?.id ?? ""])).rejects.toThrow(
      "2回",
    );
    await expect(reorderPresets(client, ["not-a-uuid"])).rejects.toThrow();
    expect(await names()).toEqual(["A", "B"]);
  });

  it("DBの関数も、同じIDが2回含まれる並びを拒否し、何も変えない", async () => {
    await clearPresets();
    const [a, b] = await createNamed("A", "B");

    const { error } = await client.rpc("reorder_presets", {
      ordered_ids: [b?.id, a?.id, b?.id],
    });

    expect(error?.message).toContain("duplicates");
    expect(await names()).toEqual(["A", "B"]);
  });

  it("一部のプリセットだけの並びは拒否し、何も変えない", async () => {
    await clearPresets();
    const [, , c, d] = await createNamed("A", "B", "C", "D");

    await expect(reorderPresets(client, [d?.id ?? "", c?.id ?? ""])).rejects.toBeInstanceOf(
      StalePresetOrderError,
    );
    expect(await names()).toEqual(["A", "B", "C", "D"]);
  });

  it("古い一覧（削除済み・知らないプリセットを含む）での並べ替えは拒否し、何も変えない", async () => {
    await clearPresets();
    const [a, b] = await createNamed("A", "B");
    const stale = [b?.id ?? "", a?.id ?? ""];

    // 別の端末で追加された
    const [c] = await createNamed("C");
    await expect(reorderPresets(client, stale)).rejects.toBeInstanceOf(StalePresetOrderError);

    // 別の端末で削除された
    await deletePreset(client, a?.id ?? "");
    await expect(
      reorderPresets(client, [c?.id ?? "", b?.id ?? "", a?.id ?? ""]),
    ).rejects.toBeInstanceOf(StalePresetOrderError);

    expect(await names()).toEqual(["B", "C"]);
  });

  it("並べ替えでは、順番が変わった行だけを更新する（他の行の updated_at は変わらない）", async () => {
    await clearPresets();
    const [a, b, c] = await createNamed("A", "B", "C");

    // A と B だけを入れ替える。C は 2 のまま
    await reorderPresets(client, [b?.id ?? "", a?.id ?? "", c?.id ?? ""]);

    const after = new Map((await listPresets(client)).map((p) => [p.name, p.updated_at]));
    expect(after.get("C")).toBe(c?.updated_at);
    expect(after.get("A")).not.toBe(a?.updated_at);
    expect(after.get("B")).not.toBe(b?.updated_at);
  });

  it("sort_order も created_at も同じなら id 順に並ぶ", async () => {
    await clearPresets();
    const created = await createNamed("A", "B", "C");
    const sameTime = "2026-01-01T00:00:00+00:00";
    await admin
      .from("presets")
      .update({ sort_order: 0, created_at: sameTime })
      .in(
        "id",
        created.map((p) => p.id),
      );

    const expected = [...created].sort((x, y) => (x.id < y.id ? -1 : 1)).map((p) => p.name);
    expect(await names()).toEqual(expected);
  });

  it("プリセットが0件なら、空の並びで呼んでもエラーにならない", async () => {
    await clearPresets();
    await expect(reorderPresets(client, [])).resolves.toBeUndefined();
  });

  it("sort_order は直接書き換えられない（作成・更新どちらも拒否）", async () => {
    await clearPresets();
    const [a] = await createNamed("A");

    const { error: updateError } = await client
      .from("presets")
      .update({ sort_order: 2147483647 })
      .eq("id", a?.id ?? "");
    expect(updateError?.code).toBe("42501");

    const { error: insertError } = await client
      .from("presets")
      .insert({ name: "B", urls: ["https://example.com"], sort_order: 2147483647 });
    expect(insertError?.code).toBe("42501");

    // 書き換えられていないので、続けて作成できる
    const [b] = await createNamed("B");
    expect([a?.sort_order, b?.sort_order]).toEqual([0, 1]);
  });

  it("sort_order に負の値は入らない", async () => {
    await clearPresets();
    const [a] = await createNamed("A");
    const { error } = await admin
      .from("presets")
      .update({ sort_order: -1 })
      .eq("id", a?.id ?? "");
    expect(error?.code).toBe("23514");
  });
});
