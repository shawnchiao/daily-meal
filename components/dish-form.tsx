"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ChipSelect } from "@/components/chip-select";
import { IngredientInput } from "@/components/ingredient-input";
import { RoleEditor } from "@/components/role-editor";
import { NutritionFacts } from "@/components/nutrition-facts";
import { RATINGS, RATING_LABELS, type DishRoles, type Nutrition, type Rating } from "@/lib/dishes/meta";
import type { DishInput } from "@/lib/dishes/schema";
import { createDish, enrichDishInput, updateDish } from "@/app/(app)/dishes/actions";
import { uploadDishPhoto } from "@/lib/dishes/upload-photo";
import { cn } from "@/lib/utils";

type Props = {
  householdId: string;
  methodOptions: string[];
  initial?: DishInput;
  dishId?: string;
  /** 這道菜連結的醬料標籤（編輯時顯示，不能在這裡修改） */
  sauceLabels?: string[];
};

const EMPTY: DishInput = {
  name: "",
  protein: 0,
  veg: 0,
  is_staple: false,
  is_soup: false,
  is_quick: false,
  methods: [],
  ingredients: [],
  optional_ingredients: [],
  seasonings: [],
  optional_seasonings: [],
  rating: "unrated",
  nutrition: null,
};

export function DishForm({ householdId, methodOptions, initial, dishId, sauceLabels = [] }: Props) {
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
  // 有醬料連結時，重新判斷前先確認；確認後儲存會移除所有連結
  const [confirmRejudge, setConfirmRejudge] = useState(false);
  const [clearSauces, setClearSauces] = useState(false);

  const set = <K extends keyof DishInput>(key: K, value: DishInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function addCustomMethod() {
    const m = customMethod.trim();
    if (!m) return;
    if (!options.includes(m)) setOptions((o) => [...o, m]);
    if (!form.methods.includes(m)) set("methods", [...form.methods, m]);
    setCustomMethod("");
  }

  function requestEnrich() {
    if (isEdit && sauceLabels.length > 0 && !clearSauces) return setConfirmRejudge(true);
    runEnrich();
  }

  function runEnrich() {
    // 編輯時附上目前的食材與調料，讓 AI 重新分配必備、可加與調料
    const current = [...form.ingredients, ...form.optional_ingredients];
    const seasonings = [...form.seasonings, ...form.optional_seasonings];
    const input = isEdit
      ? [
          form.name.trim(),
          current.length ? `目前食材：${current.join("、")}` : "",
          seasonings.length ? `目前調料：${seasonings.join("、")}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      : recipeText.trim() || form.name.trim();
    setEnrichError(null);
    startEnrich(async () => {
      const result = await enrichDishInput(input);
      if (!result.ok) {
        setEnrichError(result.error);
        if (!form.name.trim() && recipeText.trim()) set("name", recipeText.trim().split("\n")[0].slice(0, 60));
        return;
      }
      const e = result.enrichment;
      const roles: DishRoles = {
        protein: e.protein,
        veg: e.veg,
        is_staple: e.is_staple,
        is_soup: e.is_soup,
        is_quick: e.is_quick,
      };
      if (isEdit) {
        // 重新判斷只更新角色、食材與調料，不動名稱、做法、營養
        setForm((f) => ({
          ...f,
          ...roles,
          ingredients: e.ingredients,
          optional_ingredients: e.optional_ingredients,
          seasonings: e.seasonings,
          optional_seasonings: e.optional_seasonings,
        }));
        toast.success("已重新判斷，確認後記得儲存");
        return;
      }
      setOptions((o) => [...new Set([...o, ...e.methods])]);
      setForm((f) => ({
        ...f,
        ...roles,
        name: e.name || f.name,
        methods: e.methods,
        ingredients: e.ingredients,
        optional_ingredients: e.optional_ingredients,
        seasonings: e.seasonings,
        optional_seasonings: e.optional_seasonings,
        nutrition: e.nutrition,
      }));
      toast.success("已補齊，請確認後儲存");
    });
  }

  function save() {
    startSave(async () => {
      if (isEdit) {
        const result = await updateDish(dishId!, form, { clearSauces });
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
          <Button
            type="button"
            variant="secondary"
            className="h-10 shrink-0"
            onClick={requestEnrich}
            disabled={!canEnrich || enriching}
          >
            <Sparkles />
            {enriching ? "判斷中…" : isEdit ? "AI 重新判斷" : "AI 補齊"}
          </Button>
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
        <Label>角色（點一下切換）</Label>
        <RoleEditor value={form} onChange={(roles) => setForm((f) => ({ ...f, ...roles }))} />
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
        <IngredientInput
          id="ingredients"
          required={form.ingredients}
          optional={form.optional_ingredients}
          onChange={({ required, optional }) =>
            setForm((f) => ({ ...f, ingredients: required, optional_ingredients: optional }))
          }
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="seasonings">調料</Label>
        <IngredientInput
          id="seasonings"
          label="調料"
          placeholder="輸入後按 Enter，例如：醬油"
          required={form.seasonings}
          optional={form.optional_seasonings}
          onChange={({ required, optional }) =>
            setForm((f) => ({ ...f, seasonings: required, optional_seasonings: optional }))
          }
        />
        {sauceLabels.length > 0 && (
          <div className="space-y-1" aria-label="醬料">
            <ul className="flex flex-wrap gap-1.5">
              {sauceLabels.map((label) => (
                <li
                  key={label}
                  className={cn(
                    "rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-sm",
                    clearSauces && "text-muted-foreground line-through",
                  )}
                >
                  {label}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              {clearSauces ? "儲存後會移除這些醬料連結" : "醬料在菜的頁面管理"}
            </p>
          </div>
        )}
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
      <AlertDialog open={confirmRejudge} onOpenChange={setConfirmRejudge}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>AI 重新判斷</AlertDialogTitle>
            <AlertDialogDescription>
              這道菜有特製醬料：{sauceLabels.join("、")}。重新判斷會當成一道全新的菜，儲存後這些醬料連結會移除（醬料本身會保留）。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button
              type="button"
              onClick={() => {
                setConfirmRejudge(false);
                setClearSauces(true);
                runEnrich();
              }}
            >
              重新判斷
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
