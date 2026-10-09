"use client";

import { cn } from "@/lib/utils";
import { PORTION_LABELS, nextPortion, type DishRoles, type Portion } from "@/lib/dishes/meta";

type Props = {
  value: DishRoles;
  onChange: (value: DishRoles) => void;
  /** 小尺寸，用在匯入確認清單 */
  compact?: boolean;
  label?: string;
};

const FLAGS = [
  { key: "is_staple", label: "可當主食" },
  { key: "is_soup", label: "湯" },
  { key: "is_quick", label: "快速補一道" },
] as const;

/** 蛋白質／蔬菜份量點一下循環切換，三個標記點一下開關 */
export function RoleEditor({ value, onChange, compact = false, label = "角色" }: Props) {
  const size = compact ? "h-8 px-2.5 text-xs" : "h-9 px-3.5 text-sm";
  const portionButton = (key: "protein" | "veg", name: string) => {
    const current = value[key] as Portion;
    return (
      <button
        type="button"
        aria-label={`${name} ${PORTION_LABELS[current]}`}
        onClick={() => onChange({ ...value, [key]: nextPortion(current) })}
        className={cn(
          "rounded-full border transition-colors",
          size,
          current === 0 && "border-border bg-background text-muted-foreground",
          current === 0.5 && "border-primary/60 bg-primary/15 text-foreground",
          current === 1 && "border-primary bg-primary text-primary-foreground",
        )}
      >
        {name} {PORTION_LABELS[current]}
      </button>
    );
  };

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {portionButton("protein", "蛋白質")}
      {portionButton("veg", "蔬菜")}
      {FLAGS.map(({ key, label: flagLabel }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value[key]}
          onClick={() => onChange({ ...value, [key]: !value[key] })}
          className={cn(
            "rounded-full border transition-colors",
            size,
            value[key] ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
          )}
        >
          {flagLabel}
        </button>
      ))}
    </div>
  );
}
