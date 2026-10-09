"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RATING_EMOJI, RATING_LABELS } from "@/lib/dishes/meta";
import type { Meal } from "@/lib/meals/queries";
import { dismissRatingPrompt, rateMealDish, setMealDishNote } from "@/lib/meals/actions";
import { cn } from "@/lib/utils";

const CHOICES = ["love", "ok", "never"] as const;

export function RatingPrompt({ meal }: { meal: Meal }) {
  const [rated, setRated] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function rate(mealDishId: string, rating: string) {
    setRated((r) => ({ ...r, [mealDishId]: rating }));
    startTransition(async () => {
      const result = await rateMealDish({ mealDishId, rating });
      if (!result.ok) toast.error(result.error);
    });
  }

  function saveNote(mealDishId: string) {
    const note = notes[mealDishId];
    if (note === undefined) return;
    startTransition(async () => {
      const result = await setMealDishNote({ mealDishId, note });
      if (!result.ok) toast.error(result.error);
      else if (note.trim()) toast.success("已儲存備註");
    });
  }

  function dismiss() {
    startTransition(async () => {
      const result = await dismissRatingPrompt(meal.id);
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <section aria-label="昨天的晚餐評分" className="space-y-3 rounded-xl border border-primary/30 bg-accent/50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">昨天的晚餐好吃嗎？</h2>
          <p className="text-xs text-muted-foreground">點一下就好，推薦會越來越準</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="略過評分" onClick={dismiss} disabled={pending}>
          <X />
        </Button>
      </div>
      <ul className="space-y-3">
        {meal.dishes.map((d) => (
          <li key={d.id} className="space-y-1.5">
            <div className="font-medium">{d.name}</div>
            <div role="group" aria-label={`${d.name} 的評分`} className="grid grid-cols-3 gap-1.5">
              {CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={rated[d.id] === c}
                  onClick={() => rate(d.id, c)}
                  className={cn(
                    "h-9 rounded-lg border bg-background text-sm transition-colors",
                    rated[d.id] === c && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {RATING_EMOJI[c]} {RATING_LABELS[c]}
                </button>
              ))}
            </div>
            <Input
              aria-label={`${d.name} 的備註`}
              placeholder="備註（選填），例如：九層塔放多一點"
              value={notes[d.id] ?? d.note ?? ""}
              onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))}
              onBlur={() => saveNote(d.id)}
              className="h-9 bg-background"
              maxLength={200}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
