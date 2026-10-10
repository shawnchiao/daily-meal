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
    <div className="space-y-4">
      <Link href="/dishes" className="-ml-1 inline-flex items-center text-sm text-muted-foreground">
        <ChevronLeft className="size-4" />
        菜單
      </Link>
      <Suspense fallback={<Skeleton className="aspect-square w-full rounded-xl" />}>
        <DishContent params={params} />
      </Suspense>
    </div>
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

  return (
    <article className="space-y-5">
      <DishImage
        name={dish.name}
        roles={dish}
        imageUrl={dish.imageUrl}
        imageState={dish.imageState}
        className="rounded-xl"
      />
      <ImagePoller pendingIds={dish.imageState === "pending" ? [dish.id] : []} />

      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold">{dish.name}</h1>
          <Link
            href={`/dishes/${dish.id}/edit`}
            className="flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-sm hover:bg-muted"
          >
            <Pencil className="size-3.5" />
            編輯
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{lastEatenLabel(dish.lastEaten, todayDate)}</span>
        </div>
      </div>

      <section className="space-y-2" aria-label="角色">
        <h2 className="text-sm font-medium text-muted-foreground">角色</h2>
        <ul className="flex flex-wrap gap-1.5">
          {dish.protein > 0 && (
            <li>
              <Badge variant="secondary">蛋白質 {PORTION_LABELS[dish.protein as Portion]}</Badge>
            </li>
          )}
          {dish.veg > 0 && (
            <li>
              <Badge variant="secondary">蔬菜 {PORTION_LABELS[dish.veg as Portion]}</Badge>
            </li>
          )}
          {isStapleBase(dish) ? (
            <li>
              <Badge variant="secondary">主食基底</Badge>
            </li>
          ) : (
            dish.is_staple && (
              <li>
                <Badge variant="secondary">可當主食</Badge>
              </li>
            )
          )}
          {dish.is_soup && (
            <li>
              <Badge variant="secondary">湯</Badge>
            </li>
          )}
          {dish.is_quick && (
            <li>
              <Badge variant="secondary">快速補一道</Badge>
            </li>
          )}
          {dish.protein === 0 && dish.veg === 0 && !dish.is_staple && !dish.is_soup && !dish.is_quick && (
            <li className="text-sm text-muted-foreground">還沒設定，可以到編輯頁按「AI 重新判斷」</li>
          )}
        </ul>
      </section>

      <section className="space-y-2" aria-label="評分">
        <h2 className="text-sm font-medium text-muted-foreground">評分</h2>
        <RatingPicker dishId={dish.id} rating={dish.rating as Rating} />
      </section>

      {dish.methods.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">烹飪方式</h2>
          <ul className="flex flex-wrap gap-1.5">
            {dish.methods.map((m) => (
              <li key={m}>
                <Badge variant="outline">{m}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ItemSection label="食材" required={dish.ingredients} optional={dish.optional_ingredients} />
      <SeasoningsSection
        dishId={dish.id}
        seasonings={dish.seasonings}
        optionalSeasonings={dish.optional_seasonings}
        links={links}
        sauces={sauces}
      />

      {dish.nutrition && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">營養（每人份）</h2>
          <NutritionFacts nutrition={dish.nutrition as Nutrition} />
        </section>
      )}

      <section className="space-y-2" aria-label="吃過的紀錄">
        <h2 className="text-sm font-medium text-muted-foreground">吃過的紀錄</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">還沒吃過</p>
        ) : (
          <ul className="divide-y rounded-xl border">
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

      <DishActions
        dishId={dish.id}
        householdId={householdId}
        canRegenerate={dish.image_source !== "photo"}
        imageState={dish.imageState}
      />
    </article>
  );
}

/** 食材或調料：先列必備，再以淡色列可加；兩者皆空時不顯示 */
function ItemSection({ label, required, optional }: { label: string; required: string[]; optional: string[] }) {
  if (required.length === 0 && optional.length === 0) return null;
  return (
    <section className="space-y-1" aria-label={label}>
      <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
      {required.length > 0 && <p>{required.join("、")}</p>}
      {optional.length > 0 && <p className="text-muted-foreground">可加：{optional.join("、")}</p>}
    </section>
  );
}
