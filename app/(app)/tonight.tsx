"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw, Shuffle, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DishImage } from "@/components/dish-image";
import { CATEGORY_LABELS, type Category } from "@/lib/dishes/meta";
import type { ImageState } from "@/lib/dishes/queries";
import type { Meal } from "@/lib/meals/queries";
import { lastEatenLabel } from "@/lib/dates";
import { replaceInCombo, suggestCombos, type Combo, type Slot, type SuggestDish } from "@/lib/suggest/suggest";
import { saveMeal } from "@/lib/meals/actions";

export type TonightDish = SuggestDish & { imageUrl: string | null; imageState: ImageState };

type Props = {
  today: string;
  dishes: TonightDish[];
  initialCombos: Combo<TonightDish>[];
  missing: Slot[];
  todayMeal: Meal | null;
};

const comboKey = (c: Combo) => c.dishes.map((d) => d.dish.id).sort().join("|");

export function Tonight({ today, dishes, initialCombos, missing, todayMeal }: Props) {
  const router = useRouter();
  const [combos, setCombos] = useState(initialCombos);
  const [browsing, setBrowsing] = useState(false);
  const [pending, startTransition] = useTransition();
  const byId = new Map(dishes.map((d) => [d.id, d]));

  function reroll(index: number) {
    const current = new Set(combos.map(comboKey));
    for (let attempt = 0; attempt < 10; attempt++) {
      const [next] = suggestCombos(dishes, today, Math.random, 1);
      if (next && !current.has(comboKey(next))) {
        setCombos((cs) => cs.map((c, i) => (i === index ? next : c)));
        return;
      }
    }
    toast.info("沒有其他組合了，多加幾道菜會更有變化");
  }

  function swap(index: number, slot: Slot) {
    const next = replaceInCombo(combos[index], slot, dishes, today, Math.random);
    if (!next) return void toast.info(`沒有其他${CATEGORY_LABELS[slot]}可以換了`);
    setCombos((cs) => cs.map((c, i) => (i === index ? next : c)));
  }

  function choose(combo: Combo) {
    startTransition(async () => {
      const result = await saveMeal({ date: today, dishIds: combo.dishes.map((d) => d.dish.id) });
      if (!result.ok) return void toast.error(result.error);
      toast.success("就決定是你了！");
      setBrowsing(false);
      router.refresh();
    });
  }

  // 今天已經決定好（或已記錄外食）時，先顯示今天的內容
  if (todayMeal && !browsing) {
    return (
      <section aria-label="今天的晚餐" className="space-y-4">
        <h1 className="text-xl font-semibold">{todayMeal.kind === "eat_out" ? "今天外食" : "今晚要煮"}</h1>
        {todayMeal.kind === "eat_out" ? (
          <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
            <Store className="size-6 text-muted-foreground" />
            <span>{todayMeal.eatOutNote || "外食"}</span>
          </div>
        ) : (
          <ul className="space-y-2">
            {todayMeal.dishes.map((md) => {
              const d = md.dishId ? byId.get(md.dishId) : undefined;
              return (
                <li key={md.id} className="flex items-center gap-3 rounded-xl border bg-card p-2">
                  <DishImage
                    name={md.name}
                    category={d?.category ?? "other"}
                    imageUrl={d?.imageUrl ?? null}
                    imageState={d?.imageState ?? "none"}
                    className="size-16 shrink-0 rounded-lg"
                  />
                  {md.dishId ? (
                    <Link href={`/dishes/${md.dishId}`} className="font-medium">
                      {md.name}
                    </Link>
                  ) : (
                    <span className="font-medium">{md.name}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/log"
            className="flex h-10 items-center justify-center rounded-lg border text-sm hover:bg-muted"
          >
            修改紀錄
          </Link>
          <Button variant="outline" className="h-10" onClick={() => setBrowsing(true)}>
            <Shuffle />
            再看看推薦
          </Button>
        </div>
      </section>
    );
  }

  if (missing.length > 0) {
    const names = missing.map((s) => CATEGORY_LABELS[s]).join("和");
    return (
      <section className="space-y-3 rounded-2xl border border-dashed p-6 text-center">
        <h1 className="text-xl font-semibold">今晚吃什麼</h1>
        <p className="text-sm text-muted-foreground">
          還需要至少一道可以推薦的{names}，才能幫你搭配晚餐。
        </p>
        <div className="flex justify-center gap-2">
          <Link href="/import" className="flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            大量匯入
          </Link>
          <Link href="/new" className="flex h-10 items-center rounded-lg border px-4 text-sm">
            新增一道
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4" aria-label="推薦">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold">今晚吃什麼</h1>
          <p className="text-sm text-muted-foreground">好吃又好一陣子沒吃的搭配</p>
        </div>
        {todayMeal && (
          <Button variant="ghost" size="sm" onClick={() => setBrowsing(false)}>
            回到今天
          </Button>
        )}
      </div>

      <ol className="space-y-3">
        {combos.map((combo, index) => (
          <li
            key={index}
            aria-label={`推薦 ${index + 1}`}
            className="overflow-hidden rounded-2xl border bg-card shadow-xs"
          >
            <ul className="divide-y">
              {combo.dishes.map(({ slot, dish }) => (
                <li key={slot} className="flex items-center gap-3 p-2.5">
                  <DishImage
                    name={dish.name}
                    category={dish.category}
                    imageUrl={dish.imageUrl}
                    imageState={dish.imageState}
                    className="size-14 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{dish.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {CATEGORY_LABELS[dish.category as Category]}・{lastEatenLabel(dish.lastEaten, today)}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`換掉 ${dish.name}`}
                    onClick={() => swap(index, slot)}
                    disabled={pending}
                  >
                    <RefreshCw className="text-muted-foreground" />
                  </Button>
                </li>
              ))}
            </ul>
            {combo.conflict && (
              <p className="flex items-center gap-1.5 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                <AlertTriangle className="size-3.5" />
                {combo.conflict.equipment}要輪流用
              </p>
            )}
            <div className="grid grid-cols-[auto_1fr] gap-2 border-t bg-muted/40 p-2.5">
              <Button variant="outline" className="h-10" onClick={() => reroll(index)} disabled={pending}>
                <Shuffle />
                換一組
              </Button>
              <Button className="h-10" onClick={() => choose(combo)} disabled={pending}>
                就這個
              </Button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
