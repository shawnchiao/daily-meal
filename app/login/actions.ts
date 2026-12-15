"use server";

import { redirect } from "next/navigation";
import { newPasswordError, type AuthState } from "@/lib/auth/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function readCredentials(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = formData.get("password");
  return { email, password: typeof password === "string" ? password : "" };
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
  const { email, password } = readCredentials(formData);
  if (!email) return { error: "請輸入 email" };
  const validationError = newPasswordError(password);
  if (validationError) return { error: validationError };

  // 用 service role 直接建立已驗證的帳號，不依賴 Supabase 的 email 驗證設定與寄信額度
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { password_chosen: true },
  });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists" || /already/i.test(error.message)) {
      return { error: "該 email 已註冊，請直接登入" };
    }
    if (error.code === "validation_failed" || /email/i.test(error.message)) {
      return { error: "email 格式不正確" };
    }
    return { error: "註冊失敗，請稍後再試" };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) return { error: "註冊成功，但無法自動登入，請改用登入" };
  redirect("/household");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
