"use server";

import { redirect } from "next/navigation";
import { DEFAULT_PASSWORD, type AuthState } from "@/lib/auth/constants";
import { createClient } from "@/lib/supabase/server";

function readCredentials(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  return { email, password };
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) return { error: "請輸入 email 與密碼" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "email 或密碼錯誤" };
  redirect("/");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password: entered } = readCredentials(formData);
  const password = entered || DEFAULT_PASSWORD;
  if (!email) return { error: "請輸入 email" };
  if (password.length < 6) return { error: "密碼至少需要 6 個字元" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.code === "user_already_exists" || /already registered/i.test(error.message)) {
      return { error: "該 email 已註冊，請直接登入" };
    }
    if (error.code === "validation_failed" || /email/i.test(error.message)) {
      return { error: "email 格式不正確" };
    }
    return { error: "註冊失敗，請稍後再試" };
  }
  // 關閉 email 驗證時 signUp 會直接回傳 session
  if (!data.session) return { error: "註冊成功，但無法自動登入，請改用登入" };
  redirect("/household");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
