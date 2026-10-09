import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * 繞過 RLS 的 client，只用於背景生圖寫入 Storage 與更新圖片狀態。
 * 呼叫前必須已用使用者 session 確認該菜屬於使用者的家庭。
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
