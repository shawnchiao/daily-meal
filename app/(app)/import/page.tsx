import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { ImportFlow } from "./import-flow";

export const metadata: Metadata = { title: "大量匯入" };

export default function ImportPage() {
  return (
    <div className="space-y-4">
      <Link href="/new" className="-ml-1 inline-flex items-center text-sm text-muted-foreground">
        <ChevronLeft className="size-4" />
        新增菜
      </Link>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">大量匯入</h1>
        <p className="text-sm text-muted-foreground">
          一次貼上很多道菜名（換行、頓號或逗號分隔，每次最多 50 道），AI 會幫你補齊分類、做法與食材。
        </p>
      </div>
      <ImportFlow />
    </div>
  );
}
