import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;
const USER_A_EMAIL = process.env.TEST_USER_A_EMAIL;
const USER_A_PASSWORD = process.env.TEST_USER_A_PASSWORD;
const USER_B_EMAIL = process.env.TEST_USER_B_EMAIL;
const USER_B_PASSWORD = process.env.TEST_USER_B_PASSWORD;

const hasLiveRlsEnv = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    USER_A_EMAIL &&
    USER_A_PASSWORD &&
    USER_B_EMAIL &&
    USER_B_PASSWORD
);

describe.skipIf(!hasLiveRlsEnv)("Supabase RLS Data Isolation (Integration)", () => {
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;
  let userAId = "";
  let userBId = "";
  let createdAppId = "";

  beforeAll(async () => {
    clientA = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!);
    clientB = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!);

    const authA = await clientA.auth.signInWithPassword({
      email: USER_A_EMAIL!,
      password: USER_A_PASSWORD!,
    });
    if (authA.error || !authA.data.user) {
      throw new Error(`Failed to sign in User A: ${authA.error?.message}`);
    }
    userAId = authA.data.user.id;

    const authB = await clientB.auth.signInWithPassword({
      email: USER_B_EMAIL!,
      password: USER_B_PASSWORD!,
    });
    if (authB.error || !authB.data.user) {
      throw new Error(`Failed to sign in User B: ${authB.error?.message}`);
    }
    userBId = authB.data.user.id;
  });

  afterAll(async () => {
    if (createdAppId && clientA) {
      await clientA.from("applications").delete().eq("id", createdAppId);
    }
    await clientA?.auth.signOut();
    await clientB?.auth.signOut();
  });

  it("prevents User B from reading, updating, or deleting User A's applications", async () => {
    const { data: inserted, error: insertErr } = await clientA
      .from("applications")
      .insert({
        user_id: userAId,
        company: "RLS Isolation Test Corp",
        role: "Security QA",
        status: "applied",
      })
      .select()
      .single();

    expect(insertErr).toBeNull();
    expect(inserted).toBeTruthy();
    createdAppId = inserted!.id;

    // User B cannot read User A's application
    const { data: readByB } = await clientB
      .from("applications")
      .select("*")
      .eq("id", createdAppId);
    expect(readByB).toEqual([]);

    // User B cannot update User A's application
    const { data: updatedByB } = await clientB
      .from("applications")
      .update({ company: "Tampered" })
      .eq("id", createdAppId)
      .select();
    expect(updatedByB).toEqual([]);

    // User B cannot delete User A's application
    const { data: deletedByB } = await clientB
      .from("applications")
      .delete()
      .eq("id", createdAppId)
      .select();
    expect(deletedByB).toEqual([]);

    // User B cannot insert an application impersonating User A
    const { error: spoofErr } = await clientB.from("applications").insert({
      user_id: userAId,
      company: "Spoofed Corp",
      role: "Attacker",
      status: "applied",
    });
    expect(spoofErr).not.toBeNull();
  });

  it("prevents User B from reading or modifying User A's profile", async () => {
    const { data: profileReadByB } = await clientB
      .from("profiles")
      .select("*")
      .eq("user_id", userAId);
    expect(profileReadByB).toEqual([]);

    const { data: profileUpdateByB } = await clientB
      .from("profiles")
      .update({ full_name: "Tampered Name" })
      .eq("user_id", userAId)
      .select();
    expect(profileUpdateByB).toEqual([]);

    // Ensure User B's own userId is distinct
    expect(userBId).not.toBe(userAId);
  });
});
