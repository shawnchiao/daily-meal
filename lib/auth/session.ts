import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** 取得目前使用者與其家庭；未登入或沒有家庭時導向對應頁面 */
export const getSession = cache(async () => {
  // 每個請求都要讀 session，明確標示為 request-time
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: membership } = await supabase
    .from("household_members")
    .select("household_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!membership) redirect("/household");

  return {
    supabase,
    userId,
    email: (data.claims.email as string | undefined) ?? "",
    householdId: membership.household_id,
    // 只用來顯示舊版帳號提醒，不作為權限或密碼強度的判斷。
    showPasswordReminder: data.claims.user_metadata?.password_chosen !== true,
  };
});
