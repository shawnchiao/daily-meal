"use server";

import { createClient } from "@/lib/supabase/server";
import type { AuthState } from "@/lib/auth/constants";

export type PasswordState = (AuthState & { ok?: boolean }) | undefined;

export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 6) return { error: "密碼至少需要 6 個字元" };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "新密碼與目前的密碼相同" };
    return { error: "修改失敗，請稍後再試" };
  }
  return { ok: true };
}
