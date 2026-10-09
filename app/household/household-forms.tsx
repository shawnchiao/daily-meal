"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { createHousehold, joinHousehold } from "./actions";

export function HouseholdForms() {
  const [createState, createAction, creating] = useActionState(createHousehold, undefined);
  const [joinState, joinAction, joining] = useActionState(joinHousehold, undefined);

  return (
    <div className="space-y-8">
      <form action={createAction} className="space-y-3">
        <h2 className="font-medium">建立新家庭</h2>
        <div className="space-y-2">
          <Label htmlFor="household-name">家庭名稱</Label>
          <Input id="household-name" name="name" placeholder="我們家" />
        </div>
        {createState?.error && (
          <p role="alert" className="text-sm text-destructive">
            {createState.error}
          </p>
        )}
        <Button type="submit" className="h-11 w-full" disabled={creating}>
          {creating ? "建立中…" : "建立家庭"}
        </Button>
      </form>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" />
        或
        <Separator className="flex-1" />
      </div>

      <form action={joinAction} className="space-y-3">
        <h2 className="font-medium">用邀請碼加入</h2>
        <div className="space-y-2">
          <Label htmlFor="invite-code">邀請碼</Label>
          <Input
            id="invite-code"
            name="code"
            placeholder="例如 K7M2QX"
            autoCapitalize="characters"
            autoComplete="off"
            className="uppercase tracking-widest"
          />
        </div>
        {joinState?.error && (
          <p role="alert" className="text-sm text-destructive">
            {joinState.error}
          </p>
        )}
        <Button type="submit" variant="outline" className="h-11 w-full" disabled={joining}>
          {joining ? "加入中…" : "加入家庭"}
        </Button>
      </form>
    </div>
  );
}
