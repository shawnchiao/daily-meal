import type { Metadata } from "next";
import { LoginForms } from "./login-forms";

export const metadata: Metadata = { title: "登入" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-10">
      <div className="space-y-2 text-center">
        <div className="text-5xl" aria-hidden>
          🍲
        </div>
        <h1 className="text-2xl font-semibold">今晚吃什麼</h1>
        <p className="text-sm text-muted-foreground">記住做過的好菜，幾秒鐘決定晚餐</p>
      </div>
      <LoginForms />
    </main>
  );
}
