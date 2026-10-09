"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DishImage } from "@/components/dish-image";
import { ChipSelect } from "@/components/chip-select";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  RATINGS,
  RATING_EMOJI,
  RATING_LABELS,
  type Rating,
} from "@/lib/dishes/meta";
import type { Dish } from "@/lib/dishes/queries";
import { lastEatenLabel } from "@/lib/dates";
import { filterDishes } from "@/lib/dishes/filter";

type Props = { dishes: Dish[]; methods: string[]; today: string };

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function DishList({ dishes, methods, today }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState("");
  const [rating, setRating] = useState("");

  const filtered = useMemo(
    () => filterDishes(dishes, { query, category, method, rating }),
    [dishes, query, category, method, rating],
  );

  if (dishes.length === 0) {
    return (
      <div className="space-y-3 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        <p>還沒有任何菜。</p>
        <p>
          <Link href="/import" className="font-medium text-primary underline-offset-4 hover:underline">
            一次貼上多道菜
          </Link>
          ，或
          <Link href="/new" className="font-medium text-primary underline-offset-4 hover:underline">
            新增一道
          </Link>
          。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="搜尋菜名或食材"
          placeholder="搜尋菜名或食材"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-10 pl-9"
        />
      </div>

      <div className="-mx-4 overflow-x-auto px-4 pb-1">
        <div className="w-max">
          <ChipSelect
            label="分類篩選"
            options={[
              { value: "all", label: "全部" },
              ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
            ]}
            value={[category]}
            onChange={([v]) => setCategory(v)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select aria-label="烹飪方式篩選" className={selectClass} value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="">所有烹飪方式</option>
          {methods.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select aria-label="評分篩選" className={selectClass} value={rating} onChange={(e) => setRating(e.target.value)}>
          <option value="">所有評分</option>
          {RATINGS.map((r) => (
            <option key={r} value={r}>
              {RATING_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        共 {filtered.length} 道
      </p>

      <ul className="grid grid-cols-2 gap-3" aria-label="菜單列表">
        {filtered.map((d) => (
          <li key={d.id}>
            <Link href={`/dishes/${d.id}`} className="block overflow-hidden rounded-xl border bg-card">
              <DishImage name={d.name} category={d.category} imageUrl={d.imageUrl} imageState={d.imageState} />
              <div className="space-y-0.5 p-2.5">
                <div className="flex items-start justify-between gap-1">
                  <h2 className="line-clamp-1 font-medium">{d.name}</h2>
                  <span title={RATING_LABELS[d.rating as Rating]} aria-label={RATING_LABELS[d.rating as Rating]}>
                    {RATING_EMOJI[d.rating as Rating]}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{lastEatenLabel(d.lastEaten, today)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {filtered.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">沒有符合的菜</p>}
    </div>
  );
}
