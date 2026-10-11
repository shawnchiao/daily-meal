"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { versionSummary, type LibraryGroup, type SeasoningCandidate } from "@/lib/sauces/library";
import type { Sauce } from "@/lib/sauces/queries";
import { createLibrarySauce, createSauceFromSeasoning, linkSauceToAll, setDefaultVersion } from "./sauce-actions";
import { DeleteActions, EditVersionScreen, MenuButton, NewVersionScreen, RenameScreen, VersionContent } from "./sauce-screens";

type View =
  | { kind: "main"; sauceId: string; versionId?: string }
  | { kind: "create" }
  | { kind: "new-version"; sauceId: string; sourceId: string }
  | { kind: "edit-version"; sauceId: string; versionId: string }
  | { kind: "rename"; sauceId: string };

type Props = { groups: LibraryGroup[]; sauces: Sauce[]; candidates: SeasoningCandidate[] };
type SetView = (v: View | null | ((prev: View | null) => View | null)) => void;

/** 醬料分頁：依類別分組列出醬料，點開管理版本 */
export function SauceLibrary({ groups, sauces, candidates }: Props) {
  const [view, setView] = useState<View | null>(null);
  const sauce = view && "sauceId" in view ? sauces.find((s) => s.id === view.sauceId) : undefined;
  // 每份醬料在哪些菜在用（跨類別合併）
  const dishesOf = (id: string) => {
    const seen = new Map<string, { id: string; name: string }>();
    for (const g of groups) for (const s of g.sauces) if (s.id === id) for (const d of s.dishes) seen.set(d.id, d);
    return [...seen.values()];
  };

  return (
    <div className="space-y-5">
      <Button variant="outline" size="sm" onClick={() => setView({ kind: "create" })}>
        <Plus />
        新增醬料
      </Button>

      {groups.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          還沒有醬料。可以從下方「菜裡的調料」建立、按「新增醬料」，或在菜的頁面點調料加入。
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.category} aria-label={g.category} className="space-y-2">
            <h2 className="text-sm font-medium text-muted-foreground">{g.category}</h2>
            <ul className="divide-y rounded-xl border bg-card">
              {g.sauces.map((s) => {
                const def = s.versions.find((v) => v.id === s.defaultVersionId) ?? s.versions[0];
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-label={s.name}
                      onClick={() => setView({ kind: "main", sauceId: s.id })}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{s.name}</div>
                        <div className="truncate text-xs text-muted-foreground">{def ? versionSummary(def) : "還沒有內容"}</div>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{s.usage > 0 ? `${s.usage} 道菜在用` : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <SeasoningCandidates candidates={candidates} />

      <LibraryDrawer view={view} setView={setView} sauce={sauce} dishes={sauce ? dishesOf(sauce.id) : []} />
    </div>
  );
}

const TITLES: Record<View["kind"], string> = {
  main: "",
  create: "新增醬料",
  "new-version": "新增版本",
  "edit-version": "編輯版本",
  rename: "醬料改名",
};

function LibraryDrawer({
  view,
  setView,
  sauce,
  dishes,
}: {
  view: View | null;
  setView: SetView;
  sauce?: Sauce;
  dishes: { id: string; name: string }[];
}) {
  const close = () => setView(null);
  const title = view?.kind === "main" ? (sauce?.name ?? "") : view ? TITLES[view.kind] : "";
  const back = view && view.kind !== "main" && view.kind !== "create" && sauce ? ({ kind: "main", sauceId: sauce.id } as const) : null;

  return (
    <Drawer open={view !== null} onOpenChange={(open) => !open && close()}>
      <DrawerContent>
        <DrawerHeader className="flex-row items-center gap-1">
          {back && (
            <Button variant="ghost" size="icon-sm" aria-label="返回" onClick={() => setView(back)}>
              <ChevronLeft />
            </Button>
          )}
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          {view?.kind === "main" && sauce && <MainView sauce={sauce} dishes={dishes} view={view} setView={setView} />}
          {view?.kind === "create" && <CreateView onDone={close} />}
          {view?.kind === "new-version" && sauce && (
            <NewVersionScreen
              sauce={sauce}
              defaultSourceId={view.sourceId}
              // 建立期間使用者可能已關閉選單，關閉時不再打開
              onCreated={(versionId) => setView((prev) => (prev ? { kind: "edit-version", sauceId: sauce.id, versionId } : null))}
            />
          )}
          {view?.kind === "edit-version" && sauce && (
            <EditVersionScreen
              sauce={sauce}
              versionId={view.versionId}
              onDone={() => setView({ kind: "main", sauceId: sauce.id, versionId: view.versionId })}
            />
          )}
          {view?.kind === "rename" && sauce && <RenameScreen sauce={sauce} onDone={close} />}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function MainView({
  sauce,
  dishes,
  view,
  setView,
}: {
  sauce: Sauce;
  dishes: { id: string; name: string }[];
  view: Extract<View, { kind: "main" }>;
  setView: SetView;
}) {
  const [pending, startTransition] = useTransition();
  const selected = sauce.versions.find((v) => v.id === view.versionId) ?? sauce.versions.find((v) => v.id === sauce.defaultVersionId) ?? sauce.versions[0];
  if (!selected) return null;

  return (
    <div className="space-y-4">
      <section aria-label="版本" className="space-y-1">
        <h3 className="text-xs font-medium text-muted-foreground">版本</h3>
        <ul className="space-y-1">
          {sauce.versions.map((v) => (
            <li key={v.id}>
              <MenuButton
                aria-pressed={v.id === selected.id}
                onClick={() => setView({ ...view, versionId: v.id })}
                className={cn("justify-between", v.id === selected.id && "bg-muted font-medium")}
              >
                <span>
                  {v.label}
                  {v.id === sauce.defaultVersionId && <span className="ml-2 text-xs text-muted-foreground">預設</span>}
                </span>
                {v.id === selected.id && <Check className="size-4" />}
              </MenuButton>
            </li>
          ))}
        </ul>
        <div className="rounded-lg bg-muted/40 px-3 py-2 text-sm" aria-label="版本內容">
          <VersionContent version={selected} />
        </div>
      </section>

      <section aria-label="在用的菜" className="space-y-1">
        <h3 className="text-xs font-medium text-muted-foreground">在用的菜</h3>
        {dishes.length === 0 ? (
          <p className="text-sm text-muted-foreground">還沒有菜在用</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {dishes.map((d) => (
              <li key={d.id}>
                <Link href={`/dishes/${d.id}`} className="inline-flex h-8 items-center rounded-full border px-3 text-sm hover:bg-muted">
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="divide-y rounded-lg border">
        <MenuButton onClick={() => setView({ kind: "new-version", sauceId: sauce.id, sourceId: selected.id })}>新增版本</MenuButton>
        <MenuButton onClick={() => setView({ kind: "edit-version", sauceId: sauce.id, versionId: selected.id })}>
          編輯「{selected.label}」
        </MenuButton>
        {selected.id !== sauce.defaultVersionId && (
          <MenuButton
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await setDefaultVersion(sauce.id, selected.id);
                if (!result.ok) return void toast.error(result.error);
                toast.success(`已把${selected.label}設為預設`);
              })
            }
          >
            把「{selected.label}」設為預設
          </MenuButton>
        )}
        <MenuButton onClick={() => setView({ kind: "rename", sauceId: sauce.id })}>醬料改名</MenuButton>
      </div>

      <DeleteActions sauce={sauce} version={selected} onDone={() => setView(null)} />
    </div>
  );
}

function CreateView({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createLibrarySauce(name);
          if (!result.ok) return void toast.error(result.error);
          if (result.aiFailed) toast.warning("AI 沒有產生內容，可以點開醬料手動填寫通用版");
          toast.success(`已新增${name.trim()}`);
          onDone();
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="library-sauce-name">醬料名稱</Label>
        <Input id="library-sauce-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：油醋醬" maxLength={40} />
      </div>
      <p className="text-xs text-muted-foreground">AI 會依名稱產生一份通用版，之後可以在菜裡加入這份醬料。</p>
      <Button type="submit" className="h-11 w-full" disabled={pending || !name.trim()}>
        {pending ? "AI 產生通用版中…" : "新增"}
      </Button>
    </form>
  );
}

const CANDIDATE_PREVIEW = 8;

/** 菜裡的調料：任何調料都可以升級成醬料，建立後連上所有用到它的菜 */
function SeasoningCandidates({ candidates }: { candidates: SeasoningCandidate[] }) {
  const [showAll, setShowAll] = useState(false);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  if (candidates.length === 0) return null;
  const shown = showAll ? candidates : candidates.slice(0, CANDIDATE_PREVIEW);

  function run(c: SeasoningCandidate) {
    setBusy(c.name);
    startTransition(async () => {
      const result = c.existingSauceId ? await linkSauceToAll(c.existingSauceId, c.name) : await createSauceFromSeasoning(c.name);
      setBusy(null);
      if (!result.ok) return void toast.error(result.error);
      if ("aiFailed" in result && result.aiFailed) toast.warning("AI 沒有產生內容，可以點開醬料手動填寫通用版");
      toast.success(`${c.existingSauceId ? "已連上" : "已建立"}${c.name}，${result.linked} 道菜已連結`);
    });
  }

  return (
    <section aria-label="菜裡的調料" className="space-y-2">
      <div>
        <h2 className="text-sm font-medium text-muted-foreground">菜裡的調料</h2>
        <p className="text-xs text-muted-foreground">想細分品牌或做法時，可以把調料建立成醬料，用到它的菜會一起連上。</p>
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {shown.map((c) => (
          <li key={c.name} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{c.dishes.length} 道菜</span>
            <Button
              variant="outline"
              size="sm"
              aria-label={`${c.existingSauceId ? "全部連上" : "建立"}「${c.name}」`}
              disabled={pending}
              onClick={() => run(c)}
            >
              {busy === c.name ? "處理中…" : c.existingSauceId ? "全部連上" : "建立"}
            </Button>
          </li>
        ))}
      </ul>
      {candidates.length > CANDIDATE_PREVIEW && !showAll && (
        <Button variant="ghost" size="sm" className="w-full" onClick={() => setShowAll(true)}>
          顯示全部（{candidates.length}）
        </Button>
      )}
    </section>
  );
}
