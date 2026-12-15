import Link from "next/link";
import { Suspense } from "react";
import { Settings } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { RatingPrompt } from "@/components/rating-prompt";
import { ImagePoller } from "@/components/image-poller";
import { getSession } from "@/lib/auth/session";
import { listDishes } from "@/lib/dishes/queries";
import { getMealByDate, getPendingRatingMeal } from "@/lib/meals/queries";
import { formatDate, today } from "@/lib/dates";
import { suggestTonight } from "@/lib/suggest/suggest";
import { Tonight, type TonightDish } from "./tonight";

export default function TonightPage() {
  return (
    <div className="space-y-3">
      <div className="-mr-2 flex items-center justify-between">
        <Suspense fallback={<span />}>
          <TodayLabel />
        </Suspense>
        <Link
          href="/settings"
          aria-label="設定"
          className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <Settings className="size-5" />
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="space-y-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        }
      >
        <TonightContent />
      </Suspense>
    </div>
  );
}

async function TodayLabel() {
  await getSession();
  return <span className="text-sm text-muted-foreground">{formatDate(today())}</span>;
}

async function TonightContent() {
  const { supabase, householdId, showPasswordReminder } = await getSession();
  const todayDate = today();
  const [dishes, todayMeal, pendingRating] = await Promise.all([
    listDishes(supabase, householdId),
    getMealByDate(supabase, householdId, todayDate),
    getPendingRatingMeal(supabase, householdId, todayDate),
  ]);

  const tonightDishes: TonightDish[] = dishes.map((d) => ({
    id: d.id,
    name: d.name,
    protein: d.protein,
    veg: d.veg,
    is_staple: d.is_staple,
    is_soup: d.is_soup,
    is_quick: d.is_quick,
    methods: d.methods,
    rating: d.rating,
    lastEaten: d.lastEaten,
    imageUrl: d.imageUrl,
    imageState: d.imageState,
  }));
  const initialCombos = suggestTonight(tonightDishes, todayDate);
  const pendingIds = dishes.filter((d) => d.imageState === "pending").map((d) => d.id);

  return (
    <>
      {showPasswordReminder && (
        <aside className="rounded-xl bg-muted px-4 py-3 text-sm">
          還在使用舊版預設密碼嗎？請
          <Link className="font-medium underline underline-offset-4" href="/settings#password">到設定修改密碼</Link>。
          家人可以用邀請碼加入，不需要共用密碼。
        </aside>
      )}
      {pendingRating && <RatingPrompt meal={pendingRating} />}
      {dishes.length === 0 ? (
        <section className="space-y-4 rounded-2xl border border-dashed p-6 text-center">
          <div className="text-4xl" aria-hidden>
            🍳
          </div>
          <h1 className="text-xl font-semibold">先把做過的菜放進來吧</h1>
          <p className="text-sm text-muted-foreground">
            一次貼上你們做過的菜名，AI 會幫忙補齊分類、做法與食材，之後就能每天推薦晚餐。
          </p>
          <Link
            href="/import"
            className="inline-flex h-11 items-center rounded-lg bg-primary px-5 font-medium text-primary-foreground"
          >
            大量匯入
          </Link>
        </section>
      ) : (
        <Tonight
          today={todayDate}
          dishes={tonightDishes}
          initialCombos={initialCombos}
          todayMeal={todayMeal}
        />
      )}
      <ImagePoller pendingIds={pendingIds} />
    </>
  );
}
