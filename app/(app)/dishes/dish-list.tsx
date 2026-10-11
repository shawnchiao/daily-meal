"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { DishImage } from "@/components/dish-image";
import { ChipSelect } from "@/components/chip-select";
import { RATINGS, RATING_LABELS, type Rating } from "@/lib/dishes/meta";
import type { Dish } from "@/lib/dishes/queries";
import { lastEatenLabel } from "@/lib/dates";
import { ROLE_FILTERS, filterDishes } from "@/lib/dishes/filter";
import { cn } from "@/lib/utils";

type Props = { dishes: Dish[]; methods: string[]; today: string };

const selectClass =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** 評分以文字標示；未評分不顯示 */
const RATING_BADGE: Partial<Record<Rating, string>> = {
  love: "bg-secondary text-secondary-foreground",
  ok: "bg-muted text-muted-foreground",
  never: "bg-muted text-muted-foreground",
};

export function DishList({ dishes, methods, today }: Props) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [method, setMethod] = useState("");
  const [rating, setRating] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filtered = useMemo(
    () => filterDishes(dishes, { query, role, method, rating }),
    [dishes, query, role, method, rating],
  );

  // 套用中的篩選：顯示成可移除的 chip
  const active = [
    role !== "all" && { key: "role", label: ROLE_FILTERS.find((r) => r.value === role)?.label ?? role, clear: () => setRole("all") },
    method && { key: "method", label: method, clear: () => setMethod("") },
    rating && { key: "rating", label: RATING_LABELS[rating as Rating], clear: () => setRating("") },
  ].filter((x): x is { key: string; label: string; clear: () => void } => Boolean(x));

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
      <div className="flex gap-2">
        <div className="relative flex-1">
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
        <Button
          variant="outline"
          className="h-11 px-3"
          aria-label={active.length ? `篩選，已套用 ${active.length} 個` : "篩選"}
          onClick={() => setFiltersOpen(true)}
        >
          <SlidersHorizontal />
          篩選
          {active.length > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {active.length}
            </span>
          )}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {active.map((f) => (
          <span key={f.key} className="flex h-8 items-center rounded-full bg-secondary pl-3 text-sm font-medium text-secondary-foreground">
            {f.label}
            <button
              type="button"
              aria-label={`移除篩選 ${f.label}`}
              onClick={f.clear}
              className="flex size-8 items-center justify-center rounded-full"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <span className="text-sm text-muted-foreground" aria-live="polite">
          共 {filtered.length} 道
        </span>
      </div>

      <ul className="divide-y overflow-hidden rounded-2xl border bg-card" aria-label="菜單列表">
        {filtered.map((d) => {
          const badge = RATING_BADGE[d.rating as Rating];
          return (
            <li key={d.id}>
              <Link href={`/dishes/${d.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/40">
                <DishImage
                  name={d.name}
                  roles={d}
                  imageUrl={d.imageUrl}
                  imageState={d.imageState}
                  className="size-14 shrink-0 rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold">{d.name}</h2>
                  <p className="truncate text-sm text-muted-foreground">
                    {[lastEatenLabel(d.lastEaten, today), d.methods[0]].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {badge && (
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", badge)}>
                    {RATING_LABELS[d.rating as Rating]}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {filtered.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">沒有符合的菜</p>}

      <Drawer open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>篩選</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-4 overflow-y-auto px-4 pb-6">
            <div className="space-y-2">
              <span className="text-sm font-medium text-muted-foreground">角色</span>
              <ChipSelect
                label="角色篩選"
                options={ROLE_FILTERS.map((r) => ({ value: r.value, label: r.label }))}
                value={[role]}
                onChange={([v]) => setRole(v)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="method-filter" className="text-muted-foreground">
                烹飪方式
              </Label>
              <select
                id="method-filter"
                aria-label="烹飪方式篩選"
                className={selectClass}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option value="">全部</option>
                {methods.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="rating-filter" className="text-muted-foreground">
                評分
              </Label>
              <select
                id="rating-filter"
                aria-label="評分篩選"
                className={selectClass}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
              >
                <option value="">全部</option>
                {RATINGS.map((r) => (
                  <option key={r} value={r}>
                    {RATING_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-2 pt-2">
              <Button
                variant="ghost"
                className="h-11"
                onClick={() => {
                  setRole("all");
                  setMethod("");
                  setRating("");
                }}
              >
                清除
              </Button>
              <Button className="h-11" onClick={() => setFiltersOpen(false)}>
                顯示 {filtered.length} 道
              </Button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
