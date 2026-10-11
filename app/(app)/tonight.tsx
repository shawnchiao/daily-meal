"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw, Shuffle, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DishImage } from "@/components/dish-image";
import type { ImageState } from "@/lib/dishes/queries";
import type { Meal } from "@/lib/meals/queries";
import { cn } from "@/lib/utils";
import {
  DEFAULT_DISH_COUNT,
  DISH_COUNTS,
  baseOptions,
  missingNutrients,
  pickInCombo,
  pickerOptions,
  replaceInCombo,
  setBase,
  suggestCombos,
  type BaseChoice,
  type Combo,
  type SuggestDish,
} from "@/lib/suggest/suggest";
import { saveMeal } from "@/lib/meals/actions";
import { BasePicker, DishPicker, dishSubtitle } from "./dish-picker";

export type TonightDish = SuggestDish & { imageUrl: string | null; imageState: ImageState };

type Props = {
  today: string;
  dishes: TonightDish[];
  initialCombos: Combo<TonightDish>[];
  todayMeal: Meal | null;
};

const comboKey = (c: Combo) => c.dishes.map((d) => d.id).sort().join("|");

const NUTRIENT_LABELS = { protein: "蛋白質", veg: "蔬菜" } as const;

function portionText(n: number) {
  if (n === 0) return "沒有";
  const whole = Math.floor(n);
  const half = n - whole >= 0.5;
  if (whole === 0) return "只有半份";
  return `只有 ${whole}${half ? ".5" : ""} 份`;
}

function shortfallText(c: Combo) {
  return (["protein", "veg"] as const)
    .filter((k) => c.shortfall[k] > 0)
    .map((k) => `${NUTRIENT_LABELS[k]}${portionText(c.totals[k])}`)
    .join("、");
}


export function Tonight({ today, dishes, initialCombos, todayMeal }: Props) {
  const router = useRouter();
  const [count, setCount] = useState<number>(DEFAULT_DISH_COUNT);
  const [combos, setCombos] = useState(initialCombos);
  const [browsing, setBrowsing] = useState(false);
  const [pending, startTransition] = useTransition();
  // 換菜選單：哪一組的第幾道；主食選單：哪一組
  const [picking, setPicking] = useState<{ combo: number; dish: number } | null>(null);
  const [pickingBase, setPickingBase] = useState<number | null>(null);
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const missing = missingNutrients(dishes, count);

  function changeCount(next: number) {
    setCount(next);
    setCombos(suggestCombos(dishes, today, Math.random, next));
  }

  function reroll(index: number) {
    const current = new Set(combos.map(comboKey));
    for (let attempt = 0; attempt < 10; attempt++) {
      const [next] = suggestCombos(dishes, today, Math.random, count, 1);
      if (next && !current.has(comboKey(next))) {
        setCombos((cs) => cs.map((c, i) => (i === index ? next : c)));
        return;
      }
    }
    toast.info("沒有其他組合了，多加幾道菜會更有變化");
  }

  const updateCombo = (index: number, next: Combo<TonightDish>) => setCombos((cs) => cs.map((c, i) => (i === index ? next : c)));

  /** 隨機換一道；沒有可換的菜時選單保持開著讓使用者手動選 */
  function swapRandom(index: number, dishIndex: number) {
    const next = replaceInCombo(combos[index], dishIndex, dishes, today, Math.random);
    if (!next) return void toast.info("沒有其他菜可以換了");
    updateCombo(index, next);
    setPicking(null);
  }

  function pick(index: number, dishIndex: number, dish: TonightDish) {
    updateCombo(index, pickInCombo(combos[index], dishIndex, dish, dishes, Math.random));
    setPicking(null);
  }

  function chooseBase(index: number, choice: BaseChoice) {
    updateCombo(index, setBase(combos[index], choice, dishes, Math.random));
    setPickingBase(null);
  }

  const pickerCombo = picking ? combos[picking.combo] : null;
  const picker = picking && pickerCombo ? pickerOptions(pickerCombo, picking.dish, dishes, today) : null;
  const baseCombo = pickingBase !== null ? combos[pickingBase] : null;

  function choose(combo: Combo) {
    const ids = [...combo.dishes.map((d) => d.id), ...(combo.base ? [combo.base.id] : [])];
    startTransition(async () => {
      const result = await saveMeal({ date: today, dishIds: ids });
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
                    roles={d ?? { protein: 0, veg: 0, is_staple: false, is_soup: false, is_quick: false }}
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

      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">今晚要</span>
        <div role="radiogroup" aria-label="道數" className="flex rounded-full border bg-card p-0.5">
          {DISH_COUNTS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={count === c}
              onClick={() => changeCount(c)}
              className={cn(
                "h-8 min-w-11 rounded-full px-3 text-sm transition-colors",
                count === c ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {c} 道
            </button>
          ))}
        </div>
      </div>

      {missing.length > 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">
            菜單裡還沒有任何提供{missing.map((m) => NUTRIENT_LABELS[m]).join("和")}的菜，加一道才能搭配出 {count} 道的晚餐。
          </p>
          <div className="flex justify-center gap-2">
            <Link
              href="/import"
              className="flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              大量匯入
            </Link>
            <Link href="/new" className="flex h-10 items-center rounded-lg border px-4 text-sm">
              新增一道
            </Link>
          </div>
        </div>
      ) : (
        <ol className="space-y-3">
          {combos.map((combo, index) => (
            <li
              key={`${count}-${index}`}
              aria-label={`推薦 ${index + 1}`}
              className="overflow-hidden rounded-2xl border bg-card shadow-xs"
            >
              <ul className="divide-y">
                {combo.dishes.map((dish, dishIndex) => (
                  <li key={dish.id} className="flex items-center gap-3 p-2.5">
                    <DishImage
                      name={dish.name}
                      roles={dish}
                      imageUrl={dish.imageUrl}
                      imageState={dish.imageState}
                      className="size-14 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{dish.name}</div>
                      <div className="text-xs text-muted-foreground">{dishSubtitle(dish, today)}</div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`換掉 ${dish.name}`}
                      onClick={() => setPicking({ combo: index, dish: dishIndex })}
                      disabled={pending}
                    >
                      <RefreshCw className="text-muted-foreground" />
                    </Button>
                  </li>
                ))}
                {combo.base && (
                  <li aria-label="自動加入的主食" className="bg-muted/30">
                    <button
                      type="button"
                      aria-label={`更換主食 ${combo.base.name}`}
                      onClick={() => setPickingBase(index)}
                      disabled={pending}
                      className="flex w-full items-center gap-3 px-2.5 py-1.5 text-left"
                    >
                      <DishImage
                        name={combo.base.name}
                        roles={combo.base}
                        imageUrl={combo.base.imageUrl}
                        imageState={combo.base.imageState}
                        className="size-9 shrink-0 rounded-md"
                      />
                      <span className="text-sm">{combo.base.name}</span>
                      <span className="text-xs text-muted-foreground">{combo.baseChoice === "auto" ? "自動加入" : "已選擇"}</span>
                    </button>
                  </li>
                )}
                {!combo.base && combo.baseChoice === "none" && (
                  <li aria-label="自動加入的主食" className="bg-muted/30">
                    <button
                      type="button"
                      aria-label="更換主食 不加主食"
                      onClick={() => setPickingBase(index)}
                      disabled={pending}
                      className="flex w-full items-center gap-3 px-2.5 py-2 text-left text-sm text-muted-foreground"
                    >
                      不加主食
                    </button>
                  </li>
                )}
              </ul>
              {!combo.passes && (
                <p className="flex items-center gap-1.5 bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:bg-sky-950/40 dark:text-sky-300">
                  <AlertTriangle className="size-3.5" />
                  {shortfallText(combo)}
                </p>
              )}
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
      )}

      {picking && pickerCombo && picker && (
        <DishPicker
          open
          onOpenChange={(open) => !open && setPicking(null)}
          dishName={pickerCombo.dishes[picking.dish].name}
          defaultGroup={picker.defaultGroup}
          groups={picker.groups}
          today={today}
          onRandom={() => swapRandom(picking.combo, picking.dish)}
          onPick={(dish) => pick(picking.combo, picking.dish, dish)}
        />
      )}
      {pickingBase !== null && baseCombo && (
        <BasePicker
          open
          onOpenChange={(open) => !open && setPickingBase(null)}
          options={baseOptions(dishes)}
          current={baseCombo.baseChoice}
          currentBaseId={baseCombo.base?.id ?? null}
          today={today}
          onPick={(choice) => chooseBase(pickingBase, choice)}
        />
      )}
    </section>
  );
}
