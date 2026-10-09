import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListPlus } from "lucide-react";
import { DishForm } from "@/components/dish-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/lib/auth/session";
import { listMethods } from "@/lib/dishes/queries";

export const metadata: Metadata = { title: "新增菜" };

export default function NewDishPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">新增菜</h1>
        <Link
          href="/import"
          className="flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm hover:bg-muted"
        >
          <ListPlus className="size-4" />
          大量匯入
        </Link>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <NewDishContent />
      </Suspense>
    </div>
  );
}

async function NewDishContent() {
  const { supabase, householdId } = await getSession();
  const methods = await listMethods(supabase, householdId);
  return <DishForm householdId={householdId} methodOptions={methods} />;
}
