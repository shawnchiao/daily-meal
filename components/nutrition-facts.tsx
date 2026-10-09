import type { Nutrition } from "@/lib/dishes/meta";

const ITEMS: { key: keyof Nutrition; label: string; unit: string }[] = [
  { key: "kcal", label: "熱量", unit: "kcal" },
  { key: "protein", label: "蛋白質", unit: "g" },
  { key: "carbs", label: "碳水", unit: "g" },
  { key: "fat", label: "脂肪", unit: "g" },
];

export function NutritionFacts({ nutrition }: { nutrition: Nutrition }) {
  return (
    <div className="space-y-1.5">
      <dl className="grid grid-cols-4 gap-2 text-center">
        {ITEMS.map(({ key, label, unit }) => (
          <div key={key} className="rounded-lg bg-muted px-1 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">
              {nutrition[key]}
              <span className="ml-0.5 text-xs text-muted-foreground">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">AI 估計，僅供參考</p>
    </div>
  );
}
