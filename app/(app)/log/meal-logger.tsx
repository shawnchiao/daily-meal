"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORIES, CATEGORY_LABELS, isCategory } from "@/lib/dishes/meta";
import type { Meal } from "@/lib/meals/queries";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { logEatOut, saveMeal } from "@/lib/meals/actions";

type DishOption = { id: string; name: string; category: string };

type Props = { date: string; today: string; dishes: DishOption[]; meal: Meal | null };

export function MealLogger({ date, today, dishes, meal }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(
    meal?.kind === "cooked" ? meal.dishes.map((d) => d.dishId).filter((id): id is string => Boolean(id)) : [],
  );
  const [query, setQuery] = useState("");
  const [eatOutNote, setEatOutNote] = useState(meal?.eatOutNote ?? "");
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const q = query.trim();
    const visible = dishes.filter((d) => !q || d.name.includes(q) || selected.includes(d.id));
    return CATEGORIES.map((c) => ({
      category: c,
      dishes: visible.filter((d) => (isCategory(d.category) ? d.category : "other") === c),
    })).filter((g) => g.dishes.length);
  }, [dishes, query, selected]);

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  function changeDate(value: string) {
    if (value) router.replace(`/log?date=${value}`);
  }

  function save() {
    startTransition(async () => {
      const result = await saveMeal({ date, dishIds: selected });
      if (!result.ok) return void toast.error(result.error);
      toast.success("已記錄");
      router.push("/history");
    });
  }

  function eatOut() {
    startTransition(async () => {
      const result = await logEatOut({ date, note: eatOutNote });
      if (!result.ok) return void toast.error(result.error);
      toast.success("已記錄外食");
      router.push("/history");
    });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{meal ? "修改紀錄" : "記錄一餐"}</h1>
        <p className="text-sm text-muted-foreground">
          {formatDate(date)}
          {date === today && "（今天）"}
          {meal && "已有紀錄，修改後儲存會覆蓋"}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="meal-date">日期</Label>
        <Input
          id="meal-date"
          type="date"
          value={date}
          max={today}
          onChange={(e) => changeDate(e.target.value)}
          className="h-10"
        />
      </div>

      <section className="space-y-3 rounded-xl border p-3">
        <h2 className="flex items-center gap-1.5 font-medium">
          <Store className="size-4" />
          外食
        </h2>
        <div className="flex gap-2">
          <Input
            aria-label="外食說明"
            placeholder="選填，例如：巷口牛肉麵"
            value={eatOutNote}
            onChange={(e) => setEatOutNote(e.target.value)}
            maxLength={100}
          />
          <Button variant="outline" onClick={eatOut} disabled={pending}>
            記為外食
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">吃了哪些菜</h2>
        {dishes.length === 0 ? (
          <p className="text-sm text-muted-foreground">菜單還是空的，先去新增幾道菜吧。</p>
        ) : (
          <>
            <Input
              type="search"
              aria-label="搜尋菜名"
              placeholder="搜尋菜名"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {groups.map((g) => (
              <div key={g.category} className="space-y-2">
                <h3 className="text-xs font-medium text-muted-foreground">{CATEGORY_LABELS[g.category]}</h3>
                <div role="group" aria-label={CATEGORY_LABELS[g.category]} className="flex flex-wrap gap-2">
                  {g.dishes.map((d) => {
                    const on = selected.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(d.id)}
                        className={cn(
                          "flex h-9 items-center gap-1 rounded-full border px-3.5 text-sm transition-colors",
                          on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                        )}
                      >
                        {on && <Check className="size-3.5" />}
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </section>

      <div className="sticky bottom-20 z-10 -mx-4 bg-gradient-to-t from-background via-background to-transparent px-4 pt-4 pb-2">
        <Button className="h-12 w-full text-base" onClick={save} disabled={pending || selected.length === 0}>
          {pending ? "儲存中…" : `儲存（${selected.length} 道）`}
        </Button>
      </div>
    </div>
  );
}
