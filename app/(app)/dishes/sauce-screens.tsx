"use client";

import { useState, useTransition } from "react";
import { Check, ChevronLeft } from "lucide-react";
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
import { IngredientInput } from "@/components/ingredient-input";
import { cn } from "@/lib/utils";
import type { Sauce, SauceVersion } from "@/lib/sauces/queries";
import {
  copySauceVersion,
  createLibrarySauce,
  createSauce,
  createSauceVersion,
  deleteSauce,
  deleteSauceVersion,
  linkSauce,
  renameSauce,
  updateSauceVersion,
} from "./sauce-actions";

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function MenuButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn("flex h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-muted disabled:opacity-50", className)}
      {...props}
    />
  );
}

/** 必備／可加的二選一 */
export function RequiredToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-1 rounded-lg border p-1">
      {[true, false].map((req) => (
        <button
          key={String(req)}
          type="button"
          role="radio"
          aria-checked={value === req}
          onClick={() => onChange(req)}
          className={cn("h-9 rounded-md text-sm", value === req ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
        >
          {req ? "必備" : "可加"}
        </button>
      ))}
    </div>
  );
}

/** 版本的四個清單與備註（小字） */
export function VersionContent({ version }: { version: SauceVersion }) {
  const rows: [string, string[]][] = [
    ["食材", version.ingredients],
    ["可加食材", version.optional_ingredients],
    ["調料", version.seasonings],
    ["可加調料", version.optional_seasonings],
  ];
  const filled = rows.filter(([, items]) => items.length > 0);
  if (filled.length === 0 && !version.notes) return <p className="text-muted-foreground">還沒有內容</p>;
  return (
    <dl className="grid grid-cols-[4.5rem_1fr] gap-x-2 text-muted-foreground">
      {filled.map(([label, items]) => (
        <div key={label} className="contents">
          <dt>{label}</dt>
          <dd className="text-foreground">{items.join("、")}</dd>
        </div>
      ))}
      {version.notes && (
        <>
          <dt>備註</dt>
          <dd className="whitespace-pre-wrap text-foreground">{version.notes}</dd>
        </>
      )}
    </dl>
  );
}

/** 新增版本：有 dishId 時這道菜改連到新版本；沒有時只複製 */
export function NewVersionScreen({
  sauce,
  defaultSourceId,
  dishId,
  onCreated,
}: {
  sauce: Sauce;
  defaultSourceId: string;
  dishId?: string;
  onCreated: (versionId: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [source, setSource] = useState(defaultSourceId);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = dishId ? await createSauceVersion(dishId, source, label) : await copySauceVersion(source, label);
          if (!result.ok) return void toast.error(result.error);
          toast.success(`已建立${label.trim()}，可以接著修改內容`);
          onCreated(result.id);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="version-label">版本名稱</Label>
        <Input id="version-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="例如：阿基師版" maxLength={40} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="version-source">從哪個版本複製</Label>
        <select
          id="version-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-9 w-full rounded-lg border bg-background px-2 text-sm"
        >
          {sauce.versions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" className="h-11 w-full" disabled={pending || !label.trim()}>
        建立版本
      </Button>
    </form>
  );
}

/** 編輯版本；剛建立的版本要等頁面資料更新後才出現，在那之前顯示載入中 */
export function EditVersionScreen({ sauce, versionId, onDone }: { sauce: Sauce; versionId: string; onDone: () => void }) {
  const version = sauce.versions.find((v) => v.id === versionId);
  if (!version) return <p className="py-6 text-center text-sm text-muted-foreground">載入中…</p>;
  return <EditVersionForm key={version.id} version={version} onDone={onDone} />;
}

function EditVersionForm({ version, onDone }: { version: SauceVersion; onDone: () => void }) {
  const [draft, setDraft] = useState(version);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await updateSauceVersion(version.id, {
            label: draft.label,
            ingredients: draft.ingredients,
            optional_ingredients: draft.optional_ingredients,
            seasonings: draft.seasonings,
            optional_seasonings: draft.optional_seasonings,
            notes: draft.notes,
          });
          if (!result.ok) return void toast.error(result.error);
          toast.success("已儲存");
          onDone();
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="edit-version-label">版本名稱</Label>
        <Input
          id="edit-version-label"
          value={draft.label}
          onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
          maxLength={40}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="version-ingredients">食材</Label>
        <IngredientInput
          id="version-ingredients"
          required={draft.ingredients}
          optional={draft.optional_ingredients}
          onChange={({ required, optional }) => setDraft((d) => ({ ...d, ingredients: required, optional_ingredients: optional }))}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="version-seasonings">調料</Label>
        <IngredientInput
          id="version-seasonings"
          label="調料"
          placeholder="輸入後按 Enter，例如：醬油"
          required={draft.seasonings}
          optional={draft.optional_seasonings}
          onChange={({ required, optional }) => setDraft((d) => ({ ...d, seasonings: required, optional_seasonings: optional }))}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="version-notes">備註</Label>
        <Textarea
          id="version-notes"
          value={draft.notes ?? ""}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          rows={3}
          maxLength={500}
        />
      </div>
      <Button type="submit" className="h-11 w-full" disabled={pending}>
        儲存版本
      </Button>
    </form>
  );
}

export function RenameScreen({ sauce, onDone }: { sauce: Sauce; onDone: () => void }) {
  const [name, setName] = useState(sauce.name);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await renameSauce(sauce.id, name);
          if (!result.ok) return void toast.error(result.error);
          toast.success("已改名");
          onDone();
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="sauce-name">醬料名稱</Label>
        <Input id="sauce-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </div>
      <Button type="submit" className="h-11 w-full" disabled={pending || !name.trim()}>
        儲存
      </Button>
    </form>
  );
}

/** 刪除版本（預設版本改為說明）與刪除醬料，各自以 AlertDialog 確認 */
export function DeleteActions({ sauce, version, onDone }: { sauce: Sauce; version: SauceVersion; onDone: () => void }) {
  const [confirm, setConfirm] = useState<"version" | "sauce" | null>(null);
  const [pending, startTransition] = useTransition();
  const isDefault = version.id === sauce.defaultVersionId;

  function remove() {
    startTransition(async () => {
      if (confirm === "version") {
        const result = await deleteSauceVersion(version.id);
        if (!result.ok) return void toast.error(result.error);
        const fallback = sauce.versions.find((v) => v.id === sauce.defaultVersionId)?.label ?? "預設版本";
        toast.success(`${result.moved} 道菜已改用${fallback}`);
      } else {
        const result = await deleteSauce(sauce.id);
        if (!result.ok) return void toast.error(result.error);
        toast.success(`已刪除${sauce.name}`);
      }
      setConfirm(null);
      onDone();
    });
  }

  return (
    <div className="space-y-1">
      {isDefault ? (
        <p className="px-3 text-xs text-muted-foreground">「{version.label}」是預設版本，不能刪除；要刪除請先把其他版本設為預設。</p>
      ) : (
        <MenuButton className="text-destructive" onClick={() => setConfirm("version")}>
          刪除「{version.label}」這個版本
        </MenuButton>
      )}
      <MenuButton className="text-destructive" onClick={() => setConfirm("sauce")}>
        刪除醬料「{sauce.name}」
      </MenuButton>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "version" ? `刪除「${version.label}」？` : `刪除醬料「${sauce.name}」？`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "version"
                ? "連到這個版本的菜會改用預設版本。"
                : `還有 ${sauce.usage} 道菜在用，刪除後這些菜的調料會改回原本的名稱，所有版本也會一起刪除。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button variant="destructive" disabled={pending} onClick={remove}>
              刪除
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export type PendingSauce = { sauceId: string; name: string; replace: string | null; required: boolean };

type AddSauceFlowProps = {
  sauces: Sauce[];
  /** 這道菜已經連結（或待連結）的醬料，不能再選 */
  excludeIds: string[];
  seasonings: string[];
  optionalSeasonings: string[];
  /** 從調料文字進入時預先選好取代這一項 */
  initialReplace?: string;
  onDone: () => void;
} & (
  | { mode: "immediate"; dishId: string }
  | { mode: "deferred"; onPick: (pick: PendingSauce) => void }
);

/**
 * 加入醬料兩步驟：選擇（或新增）醬料，再選擇取代哪一項調料或不取代。
 * immediate：立即連結到 dishId；deferred：回傳給表單，儲存時才連結（新醬料仍立即建立）。
 */
export function AddSauceFlow(props: AddSauceFlowProps) {
  const [picked, setPicked] = useState<{ sauceId: string | null; name: string } | null>(null);
  if (!picked) return <PickSauce {...props} onPick={setPicked} />;
  return <PickTarget {...props} picked={picked} onBack={() => setPicked(null)} onExisting={(id) => setPicked({ ...picked, sauceId: id })} />;
}

function PickSauce({ sauces, excludeIds, onPick }: AddSauceFlowProps & { onPick: (p: { sauceId: string | null; name: string }) => void }) {
  const [name, setName] = useState("");
  const excluded = new Set(excludeIds);
  const available = sauces.filter((s) => !excluded.has(s.id));
  const existing = name.trim() ? sauces.find((s) => sameName(s.name, name)) : undefined;

  return (
    <div className="space-y-4">
      {available.length > 0 && (
        <ul aria-label="家裡的醬料" className="divide-y rounded-lg border">
          {available.map((s) => (
            <li key={s.id}>
              <MenuButton onClick={() => onPick({ sauceId: s.id, name: s.name })}>{s.name}</MenuButton>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          // 在編輯頁時這個選單位於菜的表單裡（React 事件沿元件樹冒泡），不能觸發外層的儲存
          e.stopPropagation();
          if (!name.trim()) return;
          if (existing && excluded.has(existing.id)) return void toast.error("這道菜已經有這份醬料");
          onPick({ sauceId: existing?.id ?? null, name: existing?.name ?? name.trim() });
        }}
      >
        <Label htmlFor="new-sauce">新增醬料</Label>
        <div className="flex gap-2">
          <Input id="new-sauce" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：和風醬" maxLength={40} />
          <Button type="submit" disabled={!name.trim()}>
            {existing ? "選用這份" : "下一步"}
          </Button>
        </div>
        {existing && <p className="text-xs text-muted-foreground">家裡已經有「{existing.name}」，會直接選用。</p>}
      </form>
    </div>
  );
}

function PickTarget(
  props: AddSauceFlowProps & { picked: { sauceId: string | null; name: string }; onBack: () => void; onExisting: (id: string) => void },
) {
  const { picked, seasonings, optionalSeasonings, initialReplace, onBack, onExisting, onDone } = props;
  const items = [...seasonings.map((name) => ({ name, required: true })), ...optionalSeasonings.map((name) => ({ name, required: false }))];
  const preset = items.find((i) => i.name === initialReplace) ?? items.find((i) => sameName(i.name, picked.name));
  const [target, setTarget] = useState<string | null>(preset?.name ?? null);
  const [required, setRequired] = useState(true);
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      let sauceId = picked.sauceId;
      if (!sauceId) {
        const result =
          props.mode === "immediate" ? await createSauce(props.dishId, picked.name, target, required) : await createLibrarySauce(picked.name);
        if (!result.ok) {
          if (result.existingId) {
            toast.info(`家裡已經有「${picked.name}」，改為選用`);
            return void onExisting(result.existingId);
          }
          return void toast.error(result.error);
        }
        if (result.aiFailed) toast.warning("AI 沒有產生內容，可以在醬料選單中手動填寫通用版");
        sauceId = result.id;
        if (props.mode === "immediate") {
          toast.success(`已加入${picked.name}`);
          return void onDone();
        }
      }
      if (props.mode === "immediate") {
        const result = await linkSauce(props.dishId, sauceId, target, required);
        if (!result.ok) return void toast.error(result.error);
        toast.success(`已加入${picked.name}`);
      } else {
        const item = items.find((i) => i.name === target);
        props.onPick({ sauceId, name: picked.name, replace: target, required: item ? item.required : required });
      }
      onDone();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon-sm" aria-label="返回選擇醬料" onClick={onBack}>
          <ChevronLeft />
        </Button>
        <p className="text-sm text-muted-foreground">
          {picked.sauceId ? "選用" : "新增"}「{picked.name}」，放在這道菜的哪一項調料？
        </p>
      </div>
      <div role="radiogroup" aria-label="取代哪一項調料" className="divide-y rounded-lg border">
        {items.map((i) => (
          <MenuButton key={i.name} role="radio" aria-checked={target === i.name} onClick={() => setTarget(i.name)} className="justify-between">
            <span>
              取代「{i.name}」<span className="ml-1 text-xs text-muted-foreground">{i.required ? "必備" : "可加"}</span>
            </span>
            {target === i.name && <Check className="size-4" />}
          </MenuButton>
        ))}
        <MenuButton role="radio" aria-checked={target === null} onClick={() => setTarget(null)} className="justify-between">
          不取代，新增一項調料
          {target === null && <Check className="size-4" />}
        </MenuButton>
      </div>
      {target === null && <RequiredToggle label="新增為" value={required} onChange={setRequired} />}
      <Button className="h-11 w-full" onClick={submit} disabled={pending}>
        {pending ? (picked.sauceId ? "加入中…" : "AI 產生通用版中…") : "加入"}
      </Button>
    </div>
  );
}
