import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ImagePoller } from "@/components/image-poller";
import { getSession } from "@/lib/auth/session";
import { listDishes, listMethods } from "@/lib/dishes/queries";
import { today } from "@/lib/dates";
import { DishList } from "./dish-list";

export const metadata: Metadata = { title: "菜單" };

export default function DishesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">菜單</h1>
      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
            ))}
          </div>
        }
      >
        <DishesContent />
      </Suspense>
    </div>
  );
}

async function DishesContent() {
  const { supabase, householdId } = await getSession();
  const [dishes, methods] = await Promise.all([
    listDishes(supabase, householdId),
    listMethods(supabase, householdId),
  ]);
  const pendingIds = dishes.filter((d) => d.imageState === "pending").map((d) => d.id);
  return (
    <>
      <DishList dishes={dishes} methods={methods} today={today()} />
      <ImagePoller pendingIds={pendingIds} />
    </>
  );
}
