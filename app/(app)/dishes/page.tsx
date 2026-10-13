import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { ImagePoller } from "@/components/image-poller";
import { getSession } from "@/lib/auth/session";
import { listDishes, listMethods } from "@/lib/dishes/queries";
import { listSauceLibrary } from "@/lib/sauces/library";
import { today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { DishList } from "./dish-list";
import { SauceLibrary } from "./sauce-library";

export const metadata: Metadata = { title: "菜單" };

export default function DishesPage({ searchParams }: PageProps<"/dishes">) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">菜單</h1>
        <Suspense fallback={<Skeleton className="h-10 w-36 rounded-full" />}>
          <MenuTabs searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense
        fallback={
          <div className="space-y-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-[76px] rounded-xl" />
            ))}
          </div>
        }
      >
        <MenuContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function isSauceTab(searchParams: SearchParams) {
  return (await searchParams).tab === "sauces";
}

/** 菜／醬料 切換，以 ?tab=sauces 表示醬料分頁 */
async function MenuTabs({ searchParams }: { searchParams: SearchParams }) {
  const sauces = await isSauceTab(searchParams);
  const { supabase, householdId } = await getSession();
  const [{ count: dishCount }, { count: sauceCount }] = await Promise.all([
    supabase.from("dishes").select("id", { count: "exact", head: true }).eq("household_id", householdId).is("deleted_at", null),
    supabase.from("sauces").select("id", { count: "exact", head: true }).eq("household_id", householdId),
  ]);
  const tab = (active: boolean) =>
    cn(
      "flex h-10 items-center gap-1 rounded-full px-4 text-sm transition-colors",
      active ? "bg-card font-semibold text-foreground shadow-xs" : "text-muted-foreground",
    );
  return (
    <nav aria-label="菜單分頁" className="flex rounded-full bg-secondary p-0.5">
      <Link href="/dishes" aria-current={sauces ? undefined : "page"} className={tab(!sauces)}>
        菜<span className="text-muted-foreground">{dishCount ?? 0}</span>
      </Link>
      <Link href="/dishes?tab=sauces" aria-current={sauces ? "page" : undefined} className={tab(sauces)}>
        醬料<span className="text-muted-foreground">{sauceCount ?? 0}</span>
      </Link>
    </nav>
  );
}

async function MenuContent({ searchParams }: { searchParams: SearchParams }) {
  if (await isSauceTab(searchParams)) return <SaucesContent />;
  return <DishesContent />;
}

async function SaucesContent() {
  const { supabase, householdId } = await getSession();
  const { library, sauces, candidates } = await listSauceLibrary(supabase, householdId);
  return <SauceLibrary library={library} sauces={sauces} candidates={candidates} />;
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
