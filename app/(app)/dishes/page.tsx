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
      <h1 className="text-xl font-semibold">菜單</h1>
      <Suspense fallback={<Skeleton className="h-9 w-40 rounded-full" />}>
        <MenuTabs searchParams={searchParams} />
      </Suspense>
      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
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
  const tab = (active: boolean) =>
    cn(
      "flex h-8 min-w-14 items-center justify-center rounded-full px-4 text-sm transition-colors",
      active ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground",
    );
  return (
    <nav aria-label="菜單分頁" className="inline-flex rounded-full border bg-card p-0.5">
      <Link href="/dishes" aria-current={sauces ? undefined : "page"} className={tab(!sauces)}>
        菜
      </Link>
      <Link href="/dishes?tab=sauces" aria-current={sauces ? "page" : undefined} className={tab(sauces)}>
        醬料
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
  const { groups, sauces, candidates } = await listSauceLibrary(supabase, householdId);
  return <SauceLibrary groups={groups} sauces={sauces} candidates={candidates} />;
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
