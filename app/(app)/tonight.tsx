"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeftRight, ChevronLeft, ChevronRight, Shuffle, Store } from "lucide-react";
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

const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

/** 卡片上方的份量摘要 */
function totalsText(c: Combo) {
  return `蛋白質 ${fmt(c.totals.protein)} 份 · 蔬菜 ${fmt(c.totals.veg)} 份`;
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
  // 一次顯示一組：橫向滑動或用上一組／下一組切換
  const trackRef = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  function goTo(i: number) {
    const el = trackRef.current;
    if (!el) return;
    el.scrollTo({ left: i * (el.scrollWidth / Math.max(combos.length, 1)) });
    setActive(i);
  }
  function onTrackScroll() {
    const el = trackRef.current;
    if (!el || combos.length === 0) return;
    setActive(Math.min(combos.length - 1, Math.round(el.scrollLeft / (el.scrollWidth / combos.length))));
  }
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const missing = missingNutrients(dishes, count);

  function changeCount(next: number) {
    setCount(next);
    setCombos(suggestCombos(dishes, today, Math.random, next));
    setActive(0);
    trackRef.current?.scrollTo({ left: 0 });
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">今晚吃什麼</h1>
        {todayMeal && (
          <Button variant="ghost" size="sm" onClick={() => setBrowsing(false)}>
            回到今天
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">幾道菜</span>
        <div role="radiogroup" aria-label="道數" className="flex rounded-full bg-secondary p-0.5">
          {DISH_COUNTS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={count === c}
              onClick={() => changeCount(c)}
              className={cn(
                "h-9 min-w-12 rounded-full px-3 text-sm transition-colors",
                count === c ? "bg-card font-semibold text-foreground shadow-xs" : "text-muted-foreground",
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
              className="flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              大量匯入
            </Link>
            <Link href="/new" className="flex h-11 items-center rounded-lg border px-4 text-sm">
              新增一道
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {combos.length > 1 && (
            <div className="-mr-2 flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground" aria-live="polite">
                推薦 {active + 1} / {combos.length}
              </span>
              <div className="flex">
                <Button variant="ghost" size="icon-lg" className="size-11" aria-label="上一組" onClick={() => goTo(active - 1)} disabled={active === 0}>
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  className="size-11"
                  aria-label="下一組"
                  onClick={() => goTo(active + 1)}
                  disabled={active === combos.length - 1}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
          )}
          <ol
            ref={trackRef}
            onScroll={onTrackScroll}
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
          >
            {combos.map((combo, index) => (
              <li
                key={`${count}-${index}`}
                aria-label={`推薦 ${index + 1}`}
                className="w-full shrink-0 snap-center overflow-hidden rounded-2xl border bg-card"
              >
                <div className="px-4 pt-3 pb-1 text-sm text-muted-foreground">{totalsText(combo)}</div>
                <ul>
                  {combo.dishes.map((dish, dishIndex) => (
                    <li key={dish.id} className="flex items-center gap-3 border-b border-border/60 py-2.5 pr-3 pl-4 last:border-b-0">
                      <DishImage
                        name={dish.name}
                        roles={dish}
                        imageUrl={dish.imageUrl}
                        imageState={dish.imageState}
                        className="size-14 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-base font-semibold">{dish.name}</div>
                        <div className="text-sm text-muted-foreground">{dishSubtitle(dish, today)}</div>
                      </div>
                      <Button
                        variant="outline"
                        className="h-11 rounded-full px-4"
                        aria-label={`換掉 ${dish.name}`}
                        onClick={() => setPicking({ combo: index, dish: dishIndex })}
                        disabled={pending}
                      >
                        <ArrowLeftRight />換
                      </Button>
                    </li>
                  ))}
                </ul>
                {(combo.base || combo.baseChoice === "none") && (
                  <div aria-label="自動加入的主食" role="group" className="border-t border-dashed bg-background">
                    <button
                      type="button"
                      aria-label={`更換主食 ${combo.base?.name ?? "不加主食"}`}
                      onClick={() => setPickingBase(index)}
                      disabled={pending}
                      className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left"
                    >
                      <span className="text-sm text-muted-foreground">主食</span>
                      <span className="font-medium">{combo.base?.name ?? "不加主食"}</span>
                      <span className="ml-auto text-sm font-medium text-primary">更換</span>
                    </button>
                  </div>
                )}
                {(!combo.passes || combo.conflict) && (
                  <div className="space-y-1 border-t px-4 py-2 text-sm text-muted-foreground">
                    {!combo.passes && (
                      <p className="flex items-center gap-1.5">
                        <AlertTriangle className="size-4 shrink-0" />
                        {shortfallText(combo)}
                      </p>
                    )}
                    {combo.conflict && (
                      <p className="flex items-center gap-1.5">
                        <AlertTriangle className="size-4 shrink-0" />
                        {combo.conflict.equipment}要輪流用
                      </p>
                    )}
                  </div>
                )}
                <div className="flex flex-col gap-1 border-t p-3">
                  <Button className="h-12 text-base font-semibold" onClick={() => choose(combo)} disabled={pending}>
                    就吃這組
                  </Button>
                  <Button variant="ghost" className="h-11" onClick={() => reroll(index)} disabled={pending}>
                    整組換一個
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          {combos.length > 1 && (
            <div className="flex justify-center gap-1.5" aria-hidden>
              {combos.map((_, i) => (
                <span
                  key={i}
                  className={cn("h-1.5 rounded-full transition-all", i === active ? "w-5 bg-foreground" : "w-1.5 bg-border")}
                />
              ))}
            </div>
          )}
        </div>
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
