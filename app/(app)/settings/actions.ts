"use server";

import { createClient } from "@/lib/supabase/server";
import { newPasswordError, type AuthState } from "@/lib/auth/constants";

export type PasswordState = (AuthState & { ok?: boolean }) | undefined;

export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const password = formData.get("password");
  if (typeof password !== "string") return { error: "請輸入新密碼" };
  const validationError = newPasswordError(password);
  if (validationError) return { error: validationError };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password, data: { password_chosen: true } });
  if (error) {
    if (error.code === "same_password") return { error: "新密碼與目前的密碼相同" };
    return { error: "修改失敗，請稍後再試" };
  }
  // updateUser 不會更新目前 JWT 中的 user_metadata。立即同步首頁的提醒狀態。
  await supabase.auth.refreshSession();
  return { ok: true };
}
