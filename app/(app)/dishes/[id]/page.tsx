import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DishImage } from "@/components/dish-image";
import { ImagePoller } from "@/components/image-poller";
import { NutritionFacts } from "@/components/nutrition-facts";
import { getSession } from "@/lib/auth/session";
import { getDish, getDishHistory } from "@/lib/dishes/queries";
import { getDishSauces } from "@/lib/sauces/queries";
import { PORTION_LABELS, RATING_LABELS, isStapleBase, type Nutrition, type Portion, type Rating } from "@/lib/dishes/meta";
import { formatDate, lastEatenLabel, today } from "@/lib/dates";
import { DishActions } from "./dish-actions";
import { RatingPicker } from "./rating-picker";
import { SeasoningsSection } from "./seasonings-section";

export const metadata: Metadata = { title: "菜" };

export default function DishPage({ params }: PageProps<"/dishes/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
      <DishContent params={params} />
    </Suspense>
  );
}

async function DishContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, householdId } = await getSession();
  const dish = await getDish(supabase, id);
  if (!dish) notFound();
  const [history, { links, sauces }] = await Promise.all([
    getDishHistory(supabase, id),
    getDishSauces(supabase, householdId, id),
  ]);
  const todayDate = today();
  const noRoles = dish.protein === 0 && dish.veg === 0 && !dish.is_staple && !dish.is_soup && !dish.is_quick;

  return (
    <article className="space-y-5">
      <div className="-mx-2 -mt-2 flex items-center justify-between">
        <Link href="/dishes" className="flex h-11 items-center px-2 text-muted-foreground">
          <ChevronLeft className="size-5" />
          菜單
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href={`/dishes/${dish.id}/edit`}
            className="flex h-10 items-center gap-1 rounded-full border px-4 text-sm font-medium hover:bg-muted"
          >
            <Pencil className="size-3.5" />
            編輯
          </Link>
          <DishActions
            dishId={dish.id}
            householdId={householdId}
            canRegenerate={dish.image_source !== "photo"}
            imageState={dish.imageState}
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <DishImage
          name={dish.name}
          roles={dish}
          imageUrl={dish.imageUrl}
          imageState={dish.imageState}
          className="size-24 shrink-0 rounded-2xl"
        />
        <ImagePoller pendingIds={dish.imageState === "pending" ? [dish.id] : []} />
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-bold">{dish.name}</h1>
          <p className="text-sm text-muted-foreground">{lastEatenLabel(dish.lastEaten, todayDate)}</p>
          <section aria-label="角色" className="flex flex-wrap gap-1.5">
              {dish.protein > 0 && <Badge variant="secondary">蛋白質 {PORTION_LABELS[dish.protein as Portion]}</Badge>}
              {dish.veg > 0 && <Badge variant="secondary">蔬菜 {PORTION_LABELS[dish.veg as Portion]}</Badge>}
              {isStapleBase(dish) ? (
                <Badge variant="secondary">主食基底</Badge>
              ) : (
                dish.is_staple && <Badge variant="secondary">可當主食</Badge>
              )}
              {dish.is_soup && <Badge variant="secondary">湯</Badge>}
              {dish.is_quick && <Badge variant="secondary">快速補一道</Badge>}
              {noRoles && <span className="text-sm text-muted-foreground">角色還沒設定，可以到編輯頁按「AI 重新判斷」</span>}
          </section>
          {dish.methods.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {dish.methods.map((m) => (
                <Badge key={m} variant="outline">
                  {m}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      <RatingPicker dishId={dish.id} rating={dish.rating as Rating} />

      <div className="space-y-4 rounded-2xl border bg-card p-4">
        <ItemSection label="食材" required={dish.ingredients} optional={dish.optional_ingredients} />
        <SeasoningsSection
          dishId={dish.id}
          seasonings={dish.seasonings}
          optionalSeasonings={dish.optional_seasonings}
          links={links}
          sauces={sauces}
        />
      </div>

      {dish.nutrition && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">營養（每人份）</h2>
          <NutritionFacts nutrition={dish.nutrition as Nutrition} />
        </section>
      )}

      <section className="space-y-2" aria-label="吃過的紀錄">
        <h2 className="text-sm font-semibold text-muted-foreground">吃過的紀錄</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">還沒吃過</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {history.map((h) => (
              <li key={h.date} className="space-y-0.5 px-3 py-2.5 text-sm">
                <div className="flex justify-between">
                  <span>{formatDate(h.date)}</span>
                  {h.rating && <span className="text-muted-foreground">{RATING_LABELS[h.rating as Rating]}</span>}
                </div>
                {h.note && <p className="text-muted-foreground">📝 {h.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

/** 食材或調料：先列必備，再以淡色列可加；兩者皆空時不顯示 */
function ItemSection({ label, required, optional }: { label: string; required: string[]; optional: string[] }) {
  if (required.length === 0 && optional.length === 0) return null;
  return (
    <section className="space-y-1" aria-label={label}>
      <h2 className="text-sm font-semibold text-muted-foreground">{label}</h2>
      {required.length > 0 && <p>{required.join("、")}</p>}
      {optional.length > 0 && <p className="text-muted-foreground">可加：{optional.join("、")}</p>}
    </section>
  );
}
