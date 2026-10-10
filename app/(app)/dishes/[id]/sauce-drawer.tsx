"use client";

import { useState, useTransition } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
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
import type { DishSauce, Sauce, SauceVersion } from "@/lib/sauces/queries";
import type { LinkUpdate } from "./seasonings-section";
import {
  createSauce,
  createSauceVersion,
  deleteSauce,
  deleteSauceVersion,
  linkSauce,
  renameSauce,
  setDefaultVersion,
  updateSauceVersion,
} from "./sauce-actions";

export type DrawerView =
  | { kind: "main"; sauceId: string }
  | { kind: "add" }
  | { kind: "add-target"; sauceId: string | null; name: string }
  | { kind: "swap"; sauceId: string }
  | { kind: "new-version"; sauceId: string }
  | { kind: "edit-version"; sauceId: string; versionId: string }
  | { kind: "rename"; sauceId: string };

type Props = {
  dishId: string;
  view: DrawerView | null;
  onViewChange: (view: DrawerView | null) => void;
  links: DishSauce[];
  sauces: Sauce[];
  seasonings: string[];
  optionalSeasonings: string[];
  onCommit: (u: LinkUpdate) => void;
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const TITLES: Record<DrawerView["kind"], string> = {
  main: "",
  add: "加入醬料",
  "add-target": "放在哪一項調料",
  swap: "換成其他醬料",
  "new-version": "新增版本",
  "edit-version": "編輯版本",
  rename: "醬料改名",
};

export function SauceDrawer(props: Props) {
  const { view, onViewChange, links } = props;
  const link = view && "sauceId" in view && view.sauceId ? links.find((l) => l.sauce.id === view.sauceId) : undefined;
  const title = view?.kind === "main" ? (link?.label ?? "") : view ? TITLES[view.kind] : "";
  const back: DrawerView | null =
    view?.kind === "add-target" ? { kind: "add" } : view && view.kind !== "main" && view.kind !== "add" && link ? { kind: "main", sauceId: link.sauce.id } : null;

  return (
    <Drawer open={view !== null} onOpenChange={(open) => !open && onViewChange(null)}>
      <DrawerContent>
        <DrawerHeader className="flex-row items-center gap-1">
          {back && (
            <Button variant="ghost" size="icon-sm" aria-label="返回" onClick={() => onViewChange(back)}>
              <ChevronLeft />
            </Button>
          )}
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          {view?.kind === "main" && link && <MainView {...props} link={link} />}
          {view?.kind === "add" && <AddView {...props} />}
          {view?.kind === "add-target" && <AddTargetView {...props} view={view} />}
          {view?.kind === "swap" && link && <SwapView {...props} link={link} />}
          {view?.kind === "new-version" && link && <NewVersionView {...props} link={link} />}
          {view?.kind === "edit-version" && link && (
            <EditVersionSlot {...props} link={link} versionId={view.versionId} />
          )}
          {view?.kind === "rename" && link && <RenameView {...props} link={link} />}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function MenuButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn("flex h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-muted disabled:opacity-50", className)}
      {...props}
    />
  );
}

function MainView({ link, onViewChange, onCommit }: Props & { link: DishSauce }) {
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<"version" | "sauce" | null>(null);
  const { sauce, version } = link;
  const isDefault = version.id === sauce.defaultVersionId;

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) {
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) return void toast.error(result.error);
      if (success) toast.success(success);
      setConfirm(null);
      onViewChange(null);
    });
  }

  return (
    <div className="space-y-4">
      <section aria-label="版本" className="space-y-1">
        <h3 className="text-xs font-medium text-muted-foreground">版本</h3>
        <ul className="space-y-1">
          {sauce.versions.map((v) => (
            <li key={v.id}>
              <MenuButton
                aria-pressed={v.id === version.id}
                onClick={() => (v.id === version.id ? onViewChange(null) : onCommit({ type: "version", sauceId: sauce.id, versionId: v.id }))}
                className={cn("justify-between", v.id === version.id && "bg-muted font-medium")}
              >
                <span>
                  {v.label}
                  {v.id === sauce.defaultVersionId && <span className="ml-2 text-xs text-muted-foreground">預設</span>}
                </span>
                {v.id === version.id && <Check className="size-4" />}
              </MenuButton>
            </li>
          ))}
        </ul>
      </section>

      <div role="radiogroup" aria-label="必備或可加" className="grid grid-cols-2 gap-1 rounded-lg border p-1">
        {[true, false].map((req) => (
          <button
            key={String(req)}
            type="button"
            role="radio"
            aria-checked={link.required === req}
            onClick={() => link.required !== req && onCommit({ type: "required", sauceId: sauce.id, required: req })}
            className={cn("h-9 rounded-md text-sm", link.required === req ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
          >
            {req ? "必備" : "可加"}
          </button>
        ))}
      </div>

      <div className="divide-y rounded-lg border">
        <MenuButton onClick={() => onViewChange({ kind: "new-version", sauceId: sauce.id })}>新增版本</MenuButton>
        <MenuButton onClick={() => onViewChange({ kind: "edit-version", sauceId: sauce.id, versionId: version.id })}>
          編輯「{version.label}」
        </MenuButton>
        {!isDefault && (
          <MenuButton disabled={pending} onClick={() => run(() => setDefaultVersion(sauce.id, version.id), `已把${version.label}設為預設`)}>
            把「{version.label}」設為預設
          </MenuButton>
        )}
        <MenuButton onClick={() => onViewChange({ kind: "swap", sauceId: sauce.id })}>換成其他醬料</MenuButton>
        <MenuButton onClick={() => onViewChange({ kind: "rename", sauceId: sauce.id })}>醬料改名</MenuButton>
        <MenuButton onClick={() => onCommit({ type: "unlink", sauceId: sauce.id })}>移除醬料</MenuButton>
      </div>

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
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "version" ? `刪除「${version.label}」？` : `刪除醬料「${sauce.name}」？`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "version"
                ? "連到這個版本的菜會改用預設版本。"
                : `還有 ${sauce.usage} 道菜在用，刪除後這些菜的調料會改回原本的名稱，所有版本也會一起刪除。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                confirm === "version"
                  ? startTransition(async () => {
                      const result = await deleteSauceVersion(version.id);
                      if (!result.ok) return void toast.error(result.error);
                      const fallback = sauce.versions.find((v) => v.id === sauce.defaultVersionId)?.label ?? "預設版本";
                      toast.success(`${result.moved} 道菜已改用${fallback}`);
                      setConfirm(null);
                      onViewChange(null);
                    })
                  : run(() => deleteSauce(sauce.id), `已刪除${sauce.name}`)
              }
            >
              刪除
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** 加入醬料第一步：選擇家庭中的醬料，或輸入新名稱 */
function AddView({ links, sauces, onViewChange }: Props) {
  const [name, setName] = useState("");
  const linked = new Set(links.map((l) => l.sauce.id));
  const available = sauces.filter((s) => !linked.has(s.id));
  const existing = name.trim() ? sauces.find((s) => sameName(s.name, name)) : undefined;

  return (
    <div className="space-y-4">
      {available.length > 0 && (
        <ul aria-label="家裡的醬料" className="divide-y rounded-lg border">
          {available.map((s) => (
            <li key={s.id}>
              <MenuButton onClick={() => onViewChange({ kind: "add-target", sauceId: s.id, name: s.name })}>{s.name}</MenuButton>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          if (existing && linked.has(existing.id)) return void toast.error("這道菜已經有這份醬料");
          onViewChange({ kind: "add-target", sauceId: existing?.id ?? null, name: existing?.name ?? name.trim() });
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

/** 加入醬料第二步：取代哪一項調料，或不取代並選必備／可加 */
function AddTargetView({ dishId, view, seasonings, optionalSeasonings, onViewChange }: Props & { view: Extract<DrawerView, { kind: "add-target" }> }) {
  const items = [...seasonings.map((name) => ({ name, required: true })), ...optionalSeasonings.map((name) => ({ name, required: false }))];
  const [target, setTarget] = useState<string | null>(items.find((i) => sameName(i.name, view.name))?.name ?? null);
  const [required, setRequired] = useState(true);
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      if (view.sauceId) {
        const result = await linkSauce(dishId, view.sauceId, target, required);
        if (!result.ok) return void toast.error(result.error);
      } else {
        const result = await createSauce(dishId, view.name, target, required);
        if (!result.ok) {
          if (result.existingId) {
            toast.info(`家裡已經有「${view.name}」，改為選用`);
            return void onViewChange({ ...view, sauceId: result.existingId });
          }
          return void toast.error(result.error);
        }
        if (result.aiFailed) toast.warning("AI 沒有產生內容，可以在醬料選單中手動填寫通用版");
      }
      toast.success(`已加入${view.name}`);
      onViewChange(null);
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {view.sauceId ? "選用" : "新增"}「{view.name}」，放在這道菜的哪一項調料？
      </p>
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
      {target === null && (
        <div role="radiogroup" aria-label="新增為" className="grid grid-cols-2 gap-1 rounded-lg border p-1">
          {[true, false].map((req) => (
            <button
              key={String(req)}
              type="button"
              role="radio"
              aria-checked={required === req}
              onClick={() => setRequired(req)}
              className={cn("h-9 rounded-md text-sm", required === req ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
            >
              {req ? "必備" : "可加"}
            </button>
          ))}
        </div>
      )}
      <Button className="h-11 w-full" onClick={submit} disabled={pending}>
        {pending ? (view.sauceId ? "加入中…" : "AI 產生通用版中…") : "加入"}
      </Button>
    </div>
  );
}

function SwapView({ link, links, sauces, onCommit }: Props & { link: DishSauce }) {
  const linked = new Set(links.map((l) => l.sauce.id));
  const available = sauces.filter((s) => !linked.has(s.id));
  if (available.length === 0) return <p className="text-sm text-muted-foreground">家裡還沒有其他醬料，可以用「加入醬料」新增。</p>;
  return (
    <ul aria-label="其他醬料" className="divide-y rounded-lg border">
      {available.map((s) => (
        <li key={s.id}>
          <MenuButton onClick={() => onCommit({ type: "swap", sauceId: link.sauce.id, to: s })}>{s.name}</MenuButton>
        </li>
      ))}
    </ul>
  );
}

function NewVersionView({ dishId, link, onViewChange }: Props & { link: DishSauce }) {
  const [label, setLabel] = useState("");
  const [source, setSource] = useState(link.version.id);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createSauceVersion(dishId, source, label);
          if (!result.ok) return void toast.error(result.error);
          toast.success(`已建立${label.trim()}，可以接著修改內容`);
          onViewChange({ kind: "edit-version", sauceId: link.sauce.id, versionId: result.id });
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
          {link.sauce.versions.map((v) => (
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

/** 剛建立的版本要等頁面資料更新後才出現，在那之前顯示載入中 */
function EditVersionSlot({ link, versionId, ...props }: Props & { link: DishSauce; versionId: string }) {
  const version = link.sauce.versions.find((v) => v.id === versionId);
  if (!version) return <p className="py-6 text-center text-sm text-muted-foreground">載入中…</p>;
  return <EditVersionView key={version.id} {...props} link={link} version={version} />;
}

function EditVersionView({ version, onViewChange, link }: Props & { version: SauceVersion; link: DishSauce }) {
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
          onViewChange({ kind: "main", sauceId: link.sauce.id });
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

function RenameView({ link, onViewChange }: Props & { link: DishSauce }) {
  const [name, setName] = useState(link.sauce.name);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await renameSauce(link.sauce.id, name);
          if (!result.ok) return void toast.error(result.error);
          toast.success("已改名");
          onViewChange(null);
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
