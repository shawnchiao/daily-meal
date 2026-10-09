import Link from "next/link";
import { Settings } from "lucide-react";
import { BottomNav } from "@/components/bottom-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex h-12 max-w-lg items-center justify-between px-4">
          <Link href="/" className="font-semibold">
            🍲 今晚吃什麼
          </Link>
          <Link
            href="/settings"
            aria-label="設定"
            className="-mr-2 flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <Settings className="size-5" />
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-28">{children}</main>
      <BottomNav />
    </div>
  );
}
