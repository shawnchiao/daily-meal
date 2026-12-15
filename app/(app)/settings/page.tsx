import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/lib/auth/session";
import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyInviteCode } from "./copy-invite-code";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "設定" };

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">設定</h1>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const { supabase, email, householdId } = await getSession();
  const { data: household } = await supabase
    .from("households")
    .select("name, invite_code")
    .eq("id", householdId)
    .single();
  const { count } = await supabase
    .from("household_members")
    .select("user_id", { count: "exact", head: true })
    .eq("household_id", householdId);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{household?.name ?? "我們家"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">目前有 {count ?? 1} 位成員。把邀請碼給家人，讓他註冊後輸入即可加入。</p>
          <CopyInviteCode code={household?.invite_code ?? ""} />
        </CardContent>
      </Card>

      <Card id="password">
        <CardHeader>
          <CardTitle>修改密碼</CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>

      <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
        <span className="truncate">{email}</span>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            登出
          </Button>
        </form>
      </div>
    </div>
  );
}
