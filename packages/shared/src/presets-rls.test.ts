import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// ローカルSupabaseの固定デモ値（全環境共通、.env.exampleと同じ）
const URL = "http://127.0.0.1:54321";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const admin = createClient(URL, SERVICE_ROLE_KEY);

type TestUser = { client: SupabaseClient; userId: string };

async function createTestUser(email: string): Promise<TestUser> {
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

describe("presetsテーブルのRLS分離", () => {
  let userA: TestUser;
  let userB: TestUser;
  let presetAId: string;
  let presetBId: string;

  beforeAll(async () => {
    try {
      await admin.auth.admin.listUsers({ perPage: 1 });
    } catch (error) {
      throw new Error(
        "ローカルSupabaseに接続できません。`supabase start`（または`make db-start`）を実行してから再度テストしてください。",
        { cause: error },
      );
    }

    const suffix = Date.now();
    userA = await createTestUser(`rls-test-a-${suffix}@example.com`);
    userB = await createTestUser(`rls-test-b-${suffix}@example.com`);

    const { data: presetA, error: errorA } = await userA.client
      .from("presets")
      .insert({ name: "A preset", urls: ["https://example.com/a"] })
      .select("id")
      .single();
    if (errorA || !presetA) {
      throw errorA ?? new Error("Aのpreset作成に失敗しました");
    }
    presetAId = presetA.id;

    const { data: presetB, error: errorB } = await userB.client
      .from("presets")
      .insert({ name: "B preset", urls: ["https://example.com/b"] })
      .select("id")
      .single();
    if (errorB || !presetB) {
      throw errorB ?? new Error("Bのpreset作成に失敗しました");
    }
    presetBId = presetB.id;
  });

  afterAll(async () => {
    // auth.usersをdeleteするとpresetsはFK(on delete cascade)で一緒に消える
    if (userA) await admin.auth.admin.deleteUser(userA.userId);
    if (userB) await admin.auth.admin.deleteUser(userB.userId);
  });

  it("selectは自分のpresetsしか返さない", async () => {
    const { data, error } = await userA.client.from("presets").select("id");
    expect(error).toBeNull();
    expect(data?.map((row) => row.id)).toEqual([presetAId]);
  });

  it("他人のpresetはupdateできない（0件、内容も変わらない）", async () => {
    const { data } = await userA.client
      .from("presets")
      .update({ name: "hacked" })
      .eq("id", presetBId)
      .select();
    expect(data).toEqual([]);

    const { data: unchanged } = await userB.client
      .from("presets")
      .select("name")
      .eq("id", presetBId)
      .single();
    expect(unchanged?.name).toBe("B preset");
  });

  it("他人のpresetはdeleteできない（0件、削除されずに残る）", async () => {
    const { data } = await userA.client.from("presets").delete().eq("id", presetBId).select();
    expect(data).toEqual([]);

    const { data: stillThere } = await userB.client
      .from("presets")
      .select("id")
      .eq("id", presetBId)
      .maybeSingle();
    expect(stillThere?.id).toBe(presetBId);
  });

  it("他人のpresetは並べ替えられない（reorder_presetsで指定するとエラーで、変わらない）", async () => {
    const { data: before } = await admin
      .from("presets")
      .select("sort_order")
      .eq("id", presetBId)
      .single();

    const { error } = await userA.client.rpc("reorder_presets", {
      ordered_ids: [presetBId, presetAId],
    });
    expect(error?.hint).toBe("stale");

    const { data: after } = await admin
      .from("presets")
      .select("sort_order")
      .eq("id", presetBId)
      .single();
    expect(after?.sort_order).toBe(before?.sort_order);
  });

  it("ログインしていないと reorder_presets を呼べない", async () => {
    const anon = createClient(URL, ANON_KEY);
    const { error } = await anon.rpc("reorder_presets", { ordered_ids: [presetAId] });
    expect(error).not.toBeNull();
  });

  it("他人のuser_idを指定したinsertは拒否される", async () => {
    const { data, error } = await userA.client
      .from("presets")
      .insert({ name: "spoofed", urls: [], user_id: userB.userId })
      .select();
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });
});
