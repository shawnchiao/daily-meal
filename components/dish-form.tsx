"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChipSelect } from "@/components/chip-select";
import { TagInput } from "@/components/tag-input";
import { NutritionFacts } from "@/components/nutrition-facts";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  RATINGS,
  RATING_LABELS,
  type Category,
  type Nutrition,
  type Rating,
} from "@/lib/dishes/meta";
import type { DishInput } from "@/lib/dishes/schema";
import { createDish, enrichDishInput, updateDish } from "@/app/(app)/dishes/actions";
import { uploadDishPhoto } from "@/lib/dishes/upload-photo";

type Props = {
  householdId: string;
  methodOptions: string[];
  initial?: DishInput;
  dishId?: string;
};

const EMPTY: DishInput = {
  name: "",
  category: "other",
  methods: [],
  ingredients: [],
  rating: "unrated",
  nutrition: null,
};

export function DishForm({ householdId, methodOptions, initial, dishId }: Props) {
  const router = useRouter();
  const isEdit = Boolean(dishId);
  const [form, setForm] = useState<DishInput>(initial ?? EMPTY);
  const [options, setOptions] = useState(() => [...new Set([...methodOptions, ...form.methods])]);
  const [customMethod, setCustomMethod] = useState("");
  const [recipeText, setRecipeText] = useState("");
  const [showRecipe, setShowRecipe] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [enriching, startEnrich] = useTransition();
  const [saving, startSave] = useTransition();

  const set = <K extends keyof DishInput>(key: K, value: DishInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function addCustomMethod() {
    const m = customMethod.trim();
    if (!m) return;
    if (!options.includes(m)) setOptions((o) => [...o, m]);
    if (!form.methods.includes(m)) set("methods", [...form.methods, m]);
    setCustomMethod("");
  }

  function runEnrich() {
    const input = recipeText.trim() || form.name.trim();
    setEnrichError(null);
    startEnrich(async () => {
      const result = await enrichDishInput(input);
      if (!result.ok) {
        setEnrichError(result.error);
        if (!form.name.trim() && recipeText.trim()) set("name", recipeText.trim().split("\n")[0].slice(0, 60));
        return;
      }
      const e = result.enrichment;
      setOptions((o) => [...new Set([...o, ...e.methods])]);
      setForm((f) => ({
        ...f,
        name: e.name || f.name,
        category: e.category,
        methods: e.methods,
        ingredients: e.ingredients,
        nutrition: e.nutrition,
      }));
      toast.success("已補齊，請確認後儲存");
    });
  }

  function save() {
    startSave(async () => {
      if (isEdit) {
        const result = await updateDish(dishId!, form);
        if (!result.ok) return void toast.error(result.error);
        toast.success("已儲存");
        router.push(`/dishes/${dishId}`);
        return;
      }
      const result = await createDish(form, { withPhoto: Boolean(photo) });
      if (!result.ok) return void toast.error(result.error);
      if (photo) {
        try {
          await uploadDishPhoto(householdId, result.id, photo);
        } catch {
          toast.error("菜已儲存，但照片上傳失敗，可以稍後在菜的頁面重新上傳");
        }
      }
      toast.success("已新增");
      router.push(`/dishes/${result.id}`);
    });
  }

  const canEnrich = Boolean(recipeText.trim() || form.name.trim());

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="dish-name">菜名</Label>
        <div className="flex gap-2">
          <Input
            id="dish-name"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="例如：三杯雞"
            maxLength={60}
            className="h-10"
          />
          {!isEdit && (
            <Button
              type="button"
              variant="secondary"
              className="h-10 shrink-0"
              onClick={runEnrich}
              disabled={!canEnrich || enriching}
            >
              <Sparkles />
              {enriching ? "補齊中…" : "AI 補齊"}
            </Button>
          )}
        </div>
        {!isEdit && (
          <div className="space-y-2">
            {showRecipe ? (
              <>
                <Label htmlFor="recipe-text" className="text-muted-foreground">
                  食譜文字（有填時 AI 會從這裡擷取）
                </Label>
                <Textarea
                  id="recipe-text"
                  value={recipeText}
                  onChange={(e) => setRecipeText(e.target.value)}
                  rows={5}
                  placeholder="貼上食譜的食材與步驟…"
                />
              </>
            ) : (
              <Button
                type="button"
                variant="link"
                className="h-auto px-0 text-muted-foreground"
                onClick={() => setShowRecipe(true)}
              >
                或貼上一段食譜文字
              </Button>
            )}
          </div>
        )}
        {enrichError && (
          <p role="alert" className="text-sm text-destructive">
            {enrichError}，可以手動填寫或再試一次
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label>分類</Label>
        <ChipSelect
          label="分類"
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
          value={[form.category]}
          onChange={([v]) => set("category", v as Category)}
        />
      </div>

      <div className="space-y-2">
        <Label>烹飪方式（可多選）</Label>
        <ChipSelect
          label="烹飪方式"
          multiple
          options={options.map((m) => ({ value: m, label: m }))}
          value={form.methods}
          onChange={(v) => set("methods", v)}
        />
        <div className="flex gap-2">
          <Input
            aria-label="自訂烹飪方式"
            value={customMethod}
            onChange={(e) => setCustomMethod(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                addCustomMethod();
              }
            }}
            placeholder="自訂，例如：舒肥"
            maxLength={20}
          />
          <Button type="button" variant="outline" onClick={addCustomMethod} disabled={!customMethod.trim()}>
            <Plus />
            加入
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="ingredients">食材</Label>
        <TagInput
          id="ingredients"
          value={form.ingredients}
          onChange={(v) => set("ingredients", v)}
          placeholder="輸入後按 Enter，例如：雞腿"
        />
      </div>

      <div className="space-y-2">
        <Label>評分</Label>
        <ChipSelect
          label="評分"
          options={RATINGS.map((r) => ({ value: r, label: RATING_LABELS[r] }))}
          value={[form.rating]}
          onChange={([v]) => set("rating", v as Rating)}
        />
      </div>

      {form.nutrition && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>營養（每人份）</Label>
            <Button type="button" variant="ghost" size="sm" onClick={() => set("nutrition", null)}>
              <X />
              清除
            </Button>
          </div>
          <NutritionFacts nutrition={form.nutrition as Nutrition} />
        </div>
      )}

      {!isEdit && (
        <div className="space-y-2">
          <Label htmlFor="photo">成品照（選填，沒有的話會用 AI 生成）</Label>
          <Input
            id="photo"
            type="file"
            accept="image/*"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          />
        </div>
      )}

      <div
        className="sticky bottom-20 z-10 -mx-4 bg-gradient-to-t from-background via-background to-transparent px-4 pt-4 pb-2"
      >
        <Button type="submit" className="h-12 w-full text-base" disabled={saving || !form.name.trim()}>
          {saving ? "儲存中…" : "儲存"}
        </Button>
      </div>
    </form>
  );
}
