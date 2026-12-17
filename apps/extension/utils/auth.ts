import { requireSupabase } from "./supabase";

export async function signOut() {
  await requireSupabase().auth.signOut();
}
