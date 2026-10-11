"use client";

import { useState } from "react";
import { Check, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DishImage } from "@/components/dish-image";
import { GROUP_LABELS, PORTION_LABELS, primaryGroup, type Group, type Portion } from "@/lib/dishes/meta";
import { lastEatenLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { BaseChoice, PickerGroup, SuggestDish } from "@/lib/suggest/suggest";
import type { TonightDish } from "./tonight";

/** 卡片與選單共用的說明：份量・上次吃 */
export function dishSubtitle(d: SuggestDish, today: string) {
  const parts: string[] = [];
  if (d.protein > 0) parts.push(`蛋白質${PORTION_LABELS[d.protein as Portion]}`);
  if (d.veg > 0) parts.push(`蔬菜${PORTION_LABELS[d.veg as Portion]}`);
  if (parts.length === 0) parts.push(GROUP_LABELS[primaryGroup(d)]);
  return `${parts.join("・")}・${lastEatenLabel(d.lastEaten, today)}`;
}

function DishRow({ dish, subtitle, onClick, selected }: { dish: TonightDish; subtitle: string; onClick: () => void; selected?: boolean }) {
  return (
    <button
      type="button"
      aria-label={dish.name}
      aria-pressed={selected}
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"
    >
      <DishImage name={dish.name} roles={dish} imageUrl={dish.imageUrl} imageState={dish.imageState} className="size-12 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{dish.name}</div>
        <div className="text-xs text-muted-foreground">{subtitle}</div>
      </div>
      {selected && <Check className="size-4 shrink-0" />}
    </button>
  );
}

type DishPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dishName: string;
  defaultGroup: Group;
  groups: PickerGroup<TonightDish>[];
  today: string;
  onRandom: () => void;
  onPick: (dish: TonightDish) => void;
};

/** 換菜選單：隨機換一道，或依組別手動選；違反推薦規則的菜以附註說明 */
export function DishPicker({ open, onOpenChange, dishName, defaultGroup, groups, today, onRandom, onPick }: DishPickerProps) {
  const [tab, setTab] = useState<Group>(defaultGroup);
  const [prevDefault, setPrevDefault] = useState(defaultGroup);
  // 換另一道菜時回到它所屬的組別
  if (prevDefault !== defaultGroup) {
    setPrevDefault(defaultGroup);
    setTab(defaultGroup);
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>換掉「{dishName}」</DrawerTitle>
        </DrawerHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-6">
          <Button variant="outline" className="h-11 w-full" onClick={onRandom}>
            <Shuffle />
            隨機換一道
          </Button>
          <Tabs value={tab} onValueChange={(v) => setTab(v as Group)}>
            <TabsList className="w-full">
              {groups.map((g) => (
                <TabsTrigger key={g.group} value={g.group}>
                  {GROUP_LABELS[g.group]}
                </TabsTrigger>
              ))}
            </TabsList>
            {groups.map((g) => (
              <TabsContent key={g.group} value={g.group} className="pt-2">
                {g.items.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">這一組沒有其他菜</p>
                ) : (
                  <ul>
                    {g.items.map(({ dish, notes }) => (
                      <li key={dish.id}>
                        <DishRow dish={dish} subtitle={[dishSubtitle(dish, today), ...notes].join("・")} onClick={() => onPick(dish)} />
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

type BasePickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: TonightDish[];
  current: BaseChoice;
  currentBaseId: string | null;
  today: string;
  onPick: (choice: BaseChoice) => void;
};

/** 主食選單：主食基底與「這餐不加主食」 */
export function BasePicker({ open, onOpenChange, options, current, currentBaseId, today, onPick }: BasePickerProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>更換主食</DrawerTitle>
        </DrawerHeader>
        <ul className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          {options.map((d) => (
            <li key={d.id}>
              <DishRow
                dish={d}
                subtitle={dishSubtitle(d, today)}
                selected={current !== "none" && currentBaseId === d.id}
                onClick={() => onPick({ id: d.id })}
              />
            </li>
          ))}
          <li>
            <button
              type="button"
              aria-pressed={current === "none"}
              onClick={() => onPick("none")}
              className={cn("flex h-12 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-muted")}
            >
              這餐不加主食
              {current === "none" && <Check className="size-4" />}
            </button>
          </li>
        </ul>
      </DrawerContent>
    </Drawer>
  );
}
