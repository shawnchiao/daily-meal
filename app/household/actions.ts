"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AuthState } from "@/lib/auth/constants";

export async function createHousehold(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_household", { household_name: name || "我們家" });
  if (error && !error.message.includes("already_member")) {
    return { error: "建立家庭失敗，請稍後再試" };
  }
  redirect("/");
}

export async function joinHousehold(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { error: "請輸入邀請碼" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_household", { code });
  if (error) {
    if (error.message.includes("invalid_invite_code")) return { error: "邀請碼無效" };
    if (!error.message.includes("already_member")) return { error: "加入失敗，請稍後再試" };
  }
  redirect("/");
}
