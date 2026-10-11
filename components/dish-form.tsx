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
import { sauceLabel } from "@/lib/sauces/schema";
import type { Sauce } from "@/lib/sauces/queries";
import { AddSauceFlow, type PendingSauce } from "@/app/(app)/dishes/sauce-screens";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

type Props = {
  householdId: string;
  methodOptions: string[];
  initial?: DishInput;
  dishId?: string;
  /** 這道菜連結的醬料標籤（編輯時顯示，不能在這裡修改） */
  sauceLabels?: string[];
  /** 家裡所有的醬料與這道菜已連結的醬料（編輯頁加入醬料用） */
  sauces?: Sauce[];
  linkedSauceIds?: string[];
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

export function DishForm({
  householdId,
  methodOptions,
  initial,
  dishId,
  sauceLabels = [],
  sauces = [],
  linkedSauceIds = [],
}: Props) {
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
  // 編輯頁加入的醬料：儲存時才連結
  const [pendingSauces, setPendingSauces] = useState<PendingSauce[]>([]);
  const [addingSauce, setAddingSauce] = useState(false);
  const pendingLabel = (p: PendingSauce) => {
    const s = sauces.find((x) => x.id === p.sauceId);
    const def = s?.versions.find((v) => v.id === s.defaultVersionId)?.label ?? "通用版";
    return sauceLabel(p.replace ?? p.name, s?.name ?? p.name, def);
  };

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
        // 被取代的調料若已從表單刪掉，改為不取代，沿用原本的必備或可加
        const present = new Set([...form.seasonings, ...form.optional_seasonings]);
        const links = pendingSauces.map((p) => ({
          sauceId: p.sauceId,
          replace: p.replace && present.has(p.replace) ? p.replace : null,
          required: p.required,
        }));
        const result = await updateDish(dishId!, form, { clearSauces, links });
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
          struck={pendingSauces.flatMap((p) => (p.replace ? [p.replace] : []))}
        />
        {isEdit && (
          <div className="space-y-1.5" aria-label="醬料">
            {sauceLabels.length + pendingSauces.length > 0 && (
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
                {pendingSauces.map((p) => (
                  <li
                    key={p.sauceId}
                    className="flex items-center rounded-full border border-dashed border-primary/40 bg-primary/5 pl-2.5 text-sm"
                  >
                    {pendingLabel(p)}
                    <span className="ml-1 text-xs text-muted-foreground">儲存後連結</span>
                    <button
                      type="button"
                      aria-label={`取消加入 ${p.name}`}
                      onClick={() => setPendingSauces((ps) => ps.filter((x) => x.sauceId !== p.sauceId))}
                      className="mx-1 flex size-6 items-center justify-center rounded-full hover:bg-background/60"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAddingSauce(true)}>
                <Plus />
                加入醬料
              </Button>
              {sauceLabels.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {clearSauces ? "儲存後會移除原本的醬料連結" : "已連結的醬料在菜的頁面管理"}
                </span>
              )}
            </div>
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
      {isEdit && (
        <Drawer open={addingSauce} onOpenChange={setAddingSauce}>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>加入醬料</DrawerTitle>
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
              {addingSauce && (
                <AddSauceFlow
                  mode="deferred"
                  sauces={sauces}
                  excludeIds={[...linkedSauceIds, ...pendingSauces.map((p) => p.sauceId)]}
                  seasonings={form.seasonings.filter((s) => !pendingSauces.some((p) => p.replace === s))}
                  optionalSeasonings={form.optional_seasonings.filter((s) => !pendingSauces.some((p) => p.replace === s))}
                  onPick={(pick) => setPendingSauces((ps) => [...ps, pick])}
                  onDone={() => setAddingSauce(false)}
                />
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </form>
  );
}
