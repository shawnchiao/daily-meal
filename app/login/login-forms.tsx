"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/constants";
import { signIn, signUp } from "./actions";

export function LoginForms() {
  const [signInState, signInAction, signingIn] = useActionState(signIn, undefined);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, undefined);

  return (
    <Tabs defaultValue="signin" className="w-full">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="signin">登入</TabsTrigger>
        <TabsTrigger value="signup">註冊</TabsTrigger>
      </TabsList>

      <TabsContent value="signin">
        <form action={signInAction} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="signin-email">Email</Label>
            <Input id="signin-email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="signin-password">密碼</Label>
            <Input
              id="signin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          {signInState?.error && (
            <p role="alert" className="text-sm text-destructive">
              {signInState.error}
            </p>
          )}
          <Button type="submit" className="h-11 w-full" disabled={signingIn}>
            {signingIn ? "登入中…" : "登入"}
          </Button>
        </form>
      </TabsContent>

      <TabsContent value="signup">
        <form action={signUpAction} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="signup-email">Email</Label>
            <Input id="signup-email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="signup-password">密碼</Label>
            <Input
              id="signup-password"
              name="password"
              type="password"
              autoComplete="new-password"
              aria-describedby="signup-password-hint"
              required
              minLength={MIN_PASSWORD_LENGTH}
            />
            <p id="signup-password-hint" className="text-xs text-muted-foreground">
              請設定至少 {MIN_PASSWORD_LENGTH} 個字元的密碼。與家人共用菜單只需分享邀請碼。
            </p>
          </div>
          {signUpState?.error && (
            <p role="alert" className="text-sm text-destructive">
              {signUpState.error}
            </p>
          )}
          <Button type="submit" className="h-11 w-full" disabled={signingUp}>
            {signingUp ? "註冊中…" : "註冊"}
          </Button>
        </form>
      </TabsContent>
    </Tabs>
  );
}
