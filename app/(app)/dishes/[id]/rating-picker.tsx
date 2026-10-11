"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { RATING_LABELS, type Rating } from "@/lib/dishes/meta";
import { cn } from "@/lib/utils";
import { setDishRating } from "../actions";

const OPTIONS: Rating[] = ["love", "ok", "never"];

/** 三選一的評分；再點一次已選的回到未評分 */
export function RatingPicker({ dishId, rating }: { dishId: string; rating: Rating }) {
  const [optimistic, setOptimistic] = useOptimistic(rating);
  const [, startTransition] = useTransition();

  function choose(r: Rating) {
    const next = optimistic === r ? "unrated" : r;
    startTransition(async () => {
      setOptimistic(next);
      const result = await setDishRating(dishId, next);
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <div role="radiogroup" aria-label="評分" className="grid grid-cols-3 rounded-xl bg-secondary p-0.5">
      {OPTIONS.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={optimistic === r}
          onClick={() => choose(r)}
          className={cn(
            "h-11 rounded-[10px] text-sm transition-colors",
            optimistic === r ? "bg-card font-semibold text-primary shadow-xs" : "text-muted-foreground",
          )}
        >
          {RATING_LABELS[r]}
        </button>
      ))}
    </div>
  );
}
