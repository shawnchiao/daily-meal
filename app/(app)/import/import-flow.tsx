"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { RoleEditor } from "@/components/role-editor";
import { prepareImport, saveImport, type ImportItem } from "./actions";

type Row = ImportItem & { key: number; selected: boolean };

function splitList(text: string) {
  return text
    .split(/[、,，]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function ImportFlow() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [preparing, startPrepare] = useTransition();
  const [saving, startSave] = useTransition();

  function prepare() {
    startPrepare(async () => {
      const result = await prepareImport(text);
      if (!result.ok) return void toast.error(result.error);
      if (result.truncated > 0) {
        toast.warning(`只處理前 50 道，其餘 ${result.truncated} 道請分批匯入`);
      }
      setRows(result.items.map((item, i) => ({ ...item, key: i, selected: !item.exists })));
    });
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  }

  const selected = rows?.filter((r) => r.selected && r.name.trim()) ?? [];

  function save() {
    startSave(async () => {
      const result = await saveImport(
        selected.map((r) => ({
          name: r.name,
          protein: r.protein,
          veg: r.veg,
          is_staple: r.is_staple,
          is_soup: r.is_soup,
          is_quick: r.is_quick,
          methods: r.methods,
          ingredients: r.ingredients,
          optional_ingredients: r.optional_ingredients,
          seasonings: r.seasonings,
          optional_seasonings: r.optional_seasonings,
          nutrition: r.nutrition,
          rating: r.rating,
        })),
      );
      if (!result.ok) return void toast.error(result.error);
      toast.success(`已新增 ${result.count} 道菜，圖片會在背景慢慢生成`);
      router.push("/dishes");
    });
  }

  if (!rows) {
    return (
      <div className="space-y-3">
        <Textarea
          aria-label="菜名清單"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder={"三杯雞\n麻婆豆腐\n蛤蜊湯\n番茄炒蛋、炒高麗菜、電鍋滷肉"}
        />
        <Button className="h-11 w-full" onClick={prepare} disabled={preparing || !text.trim()}>
          <Sparkles />
          {preparing ? "AI 補齊中，請稍候…" : "AI 補齊"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">確認後儲存，不要的可以取消勾選</span>
        <Button variant="link" className="h-auto px-0" onClick={() => setRows(null)}>
          重新貼上
        </Button>
      </div>

      <ul className="space-y-2" aria-label="待確認的菜">
        {rows.map((r) => (
          <li key={r.key} className="space-y-2 rounded-xl border bg-card p-3" data-selected={r.selected}>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={r.selected}
                onCheckedChange={(v) => update(r.key, { selected: Boolean(v) })}
                aria-label={`匯入 ${r.name}`}
              />
              <Input
                aria-label="菜名"
                value={r.name}
                onChange={(e) => update(r.key, { name: e.target.value })}
                className="h-8 flex-1"
              />
            </div>
            <RoleEditor compact label={`${r.name} 的角色`} value={r} onChange={(roles) => update(r.key, roles)} />
            {(r.exists || r.enrichFailed) && (
              <div className="flex gap-1.5">
                {r.exists && <Badge variant="outline">已存在</Badge>}
                {r.enrichFailed && <Badge variant="destructive">補齊失敗，可手動填寫</Badge>}
              </div>
            )}
            <div className="grid grid-cols-[4.5rem_1fr] items-center gap-x-2 gap-y-1.5 text-sm">
              <span className="text-muted-foreground">做法</span>
              <Input
                aria-label={`${r.name} 的做法`}
                defaultValue={r.methods.join("、")}
                onBlur={(e) => update(r.key, { methods: splitList(e.target.value) })}
                className="h-8"
              />
              <span className="text-muted-foreground">食材</span>
              <Input
                aria-label={`${r.name} 的必備食材`}
                defaultValue={r.ingredients.join("、")}
                onBlur={(e) => update(r.key, { ingredients: splitList(e.target.value) })}
                className="h-8"
              />
              <span className="text-muted-foreground">可加</span>
              <Input
                aria-label={`${r.name} 的可加食材`}
                defaultValue={r.optional_ingredients.join("、")}
                onBlur={(e) => update(r.key, { optional_ingredients: splitList(e.target.value) })}
                className="h-8"
              />
              <span className="text-muted-foreground">調料</span>
              <Input
                aria-label={`${r.name} 的調料`}
                defaultValue={r.seasonings.join("、")}
                onBlur={(e) => update(r.key, { seasonings: splitList(e.target.value) })}
                className="h-8"
              />
              <span className="text-muted-foreground">可加調料</span>
              <Input
                aria-label={`${r.name} 的可加調料`}
                defaultValue={r.optional_seasonings.join("、")}
                onBlur={(e) => update(r.key, { optional_seasonings: splitList(e.target.value) })}
                className="h-8"
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="sticky bottom-20 z-10 -mx-4 bg-gradient-to-t from-background via-background to-transparent px-4 pt-4 pb-2">
        <Button className="h-12 w-full text-base" onClick={save} disabled={saving || selected.length === 0}>
          {saving ? "儲存中…" : `儲存 ${selected.length} 道菜`}
        </Button>
      </div>
    </div>
  );
}
