"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { ChipSelect } from "@/components/chip-select";
import { RATINGS, RATING_LABELS, type Rating } from "@/lib/dishes/meta";
import { setDishRating } from "../actions";

export function RatingPicker({ dishId, rating }: { dishId: string; rating: Rating }) {
  const [optimistic, setOptimistic] = useOptimistic(rating);
  const [, startTransition] = useTransition();

  return (
    <ChipSelect
      label="評分"
      options={RATINGS.map((r) => ({ value: r, label: RATING_LABELS[r] }))}
      value={[optimistic]}
      onChange={([v]) =>
        startTransition(async () => {
          setOptimistic(v as Rating);
          const result = await setDishRating(dishId, v as Rating);
          if (!result.ok) toast.error(result.error);
        })
      }
    />
  );
}
