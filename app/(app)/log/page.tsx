import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/lib/auth/session";
import { listDishes } from "@/lib/dishes/queries";
import { primaryGroup } from "@/lib/dishes/meta";
import { getMealByDate } from "@/lib/meals/queries";
import { today } from "@/lib/dates";
import { MealLogger } from "./meal-logger";

export const metadata: Metadata = { title: "記錄一餐" };

export default function LogPage({ searchParams }: PageProps<"/log">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <LogContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LogContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, householdId } = await getSession();
  const params = await searchParams;
  const todayDate = today();
  const requested = typeof params.date === "string" ? params.date : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested <= todayDate ? requested : todayDate;

  const [dishes, meal] = await Promise.all([
    listDishes(supabase, householdId),
    getMealByDate(supabase, householdId, date),
  ]);

  return (
    <MealLogger
      key={date}
      date={date}
      today={todayDate}
      dishes={dishes.map((d) => ({ id: d.id, name: d.name, group: primaryGroup(d) }))}
      meal={meal}
    />
  );
}
