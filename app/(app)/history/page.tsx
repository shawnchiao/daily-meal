import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/lib/auth/session";
import { listMeals } from "@/lib/meals/queries";
import { formatDate, today } from "@/lib/dates";
import { DeleteMealButton } from "./delete-meal-button";

export const metadata: Metadata = { title: "紀錄" };

export default function HistoryPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">紀錄</h1>
        <Link
          href="/log"
          className="flex h-9 items-center gap-1 rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground"
        >
          <Plus className="size-4" />
          記錄一餐
        </Link>
      </div>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <HistoryContent />
      </Suspense>
    </div>
  );
}

async function HistoryContent() {
  const { supabase, householdId } = await getSession();
  const meals = await listMeals(supabase, householdId);
  const todayDate = today();

  if (meals.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        還沒有紀錄。吃完晚餐後記一下，之後推薦會更準。
      </p>
    );
  }

  return (
    <ul className="divide-y rounded-xl border bg-card" aria-label="用餐紀錄">
      {meals.map((m) => (
        <li key={m.id} className="flex items-start gap-3 px-3 py-3">
          <Link href={`/log?date=${m.date}`} className="min-w-0 flex-1 space-y-0.5">
            <div className="text-sm text-muted-foreground">
              {formatDate(m.date)}
              {m.date === todayDate && "・今天"}
            </div>
            {m.kind === "eat_out" ? (
              <div>
                <span className="mr-1.5 rounded bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">外食</span>
                {m.eatOutNote}
              </div>
            ) : (
              <div className="line-clamp-2">{m.dishes.map((d) => d.name).join("、")}</div>
            )}
          </Link>
          <DeleteMealButton mealId={m.id} />
        </li>
      ))}
    </ul>
  );
}
