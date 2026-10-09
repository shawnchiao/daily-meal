import type { Metadata } from "next";
import { HouseholdForms } from "./household-forms";
import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "建立或加入家庭" };

export default function HouseholdPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-10">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold">歡迎！</h1>
        <p className="text-sm text-muted-foreground">
          第一個人建立家庭，另一個人用邀請碼加入，就能共用菜單與紀錄。
        </p>
      </div>
      <HouseholdForms />
      <form action={signOut} className="text-center">
        <Button type="submit" variant="link" className="text-muted-foreground">
          登出
        </Button>
      </form>
    </main>
  );
}
