"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DishImage } from "@/components/dish-image";
import { RATINGS, RATING_LABELS, type Rating } from "@/lib/dishes/meta";
import type { Dish } from "@/lib/dishes/queries";
import { lastEatenLabel } from "@/lib/dates";
import { ROLE_FILTERS, filterDishes } from "@/lib/dishes/filter";
import { cn } from "@/lib/utils";

type Props = { dishes: Dish[]; methods: string[]; today: string };

/** 角色 chip 要擠在同一排，「快速補一道」縮成「補」 */
const ROLE_SHORT: Partial<Record<string, string>> = { quick: "補" };

/** 評分以文字標示在圖片左上角；未評分不顯示 */
const RATING_BADGE: Partial<Record<Rating, string>> = {
  love: "font-semibold text-secondary-foreground",
  ok: "text-muted-foreground",
  never: "text-muted-foreground",
};

/** 做法、評分的下拉，長得像 chip；有選值時變成強調色 */
function PillSelect({
  label,
  placeholder,
  value,
  onChange,
  options,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-9 appearance-none rounded-full border pr-7 pl-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          value ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-card",
        )}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2" />
    </div>
  );
}

export function DishList({ dishes, methods, today }: Props) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [method, setMethod] = useState("");
  const [rating, setRating] = useState("");

  const filtered = useMemo(
    () => filterDishes(dishes, { query, role, method, rating }),
    [dishes, query, role, method, rating],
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
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="搜尋菜名、食材或調料"
          placeholder="搜尋菜名、食材或調料"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 pl-9 text-base"
        />
      </div>

      <div role="group" aria-label="角色篩選" className="flex gap-1.5">
        {ROLE_FILTERS.map((r) => {
          const selected = role === r.value;
          const short = ROLE_SHORT[r.value];
          return (
            <button
              key={r.value}
              type="button"
              aria-pressed={selected}
              aria-label={short ? r.label : undefined}
              title={short ? r.label : undefined}
              onClick={() => setRole(r.value)}
              className={cn(
                "h-10 shrink-0 rounded-full border px-2.5 text-sm transition-colors",
                selected
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted",
              )}
            >
              {short ?? r.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5">
        <PillSelect
          label="烹飪方式篩選"
          placeholder="做法：全部"
          value={method}
          onChange={setMethod}
          options={methods.map((m) => ({ value: m, label: m }))}
        />
        <PillSelect
          label="評分篩選"
          placeholder="評分：全部"
          value={rating}
          onChange={setRating}
          options={RATINGS.map((r) => ({ value: r, label: RATING_LABELS[r] }))}
        />
        <span className="ml-auto text-sm text-muted-foreground" aria-live="polite">
          共 {filtered.length} 道
        </span>
      </div>

      <ul className="grid grid-cols-2 gap-2.5" aria-label="菜單列表">
        {filtered.map((d) => {
          const badge = RATING_BADGE[d.rating as Rating];
          return (
            <li key={d.id}>
              <Link href={`/dishes/${d.id}`} className="block overflow-hidden rounded-2xl border bg-card">
                <div className="relative">
                  <DishImage
                    name={d.name}
                    roles={d}
                    imageUrl={d.imageUrl}
                    imageState={d.imageState}
                    className="aspect-[4/3]"
                  />
                  {badge && (
                    <span className={cn("absolute top-2 left-2 rounded-full bg-card px-2 py-0.5 text-xs", badge)}>
                      {RATING_LABELS[d.rating as Rating]}
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 px-2.5 pt-2 pb-2.5">
                  <h2 className="truncate font-semibold">{d.name}</h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {[lastEatenLabel(d.lastEaten, today), d.methods[0]].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {filtered.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">沒有符合的菜</p>}
    </div>
  );
}
