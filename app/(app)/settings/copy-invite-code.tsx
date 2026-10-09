"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyInviteCode({ code }: { code: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("已複製邀請碼");
    } catch {
      toast.error("無法複製，請手動輸入");
    }
  }

  return (
    <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3">
      <span data-testid="invite-code" className="font-mono text-2xl tracking-[0.3em]">
        {code}
      </span>
      <Button variant="ghost" size="icon-lg" onClick={copy} aria-label="複製邀請碼">
        <Copy />
      </Button>
    </div>
  );
}
