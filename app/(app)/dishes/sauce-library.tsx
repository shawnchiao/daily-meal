"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { LibrarySauce, SeasoningCandidate } from "@/lib/sauces/library";
import type { Sauce } from "@/lib/sauces/queries";
import { createLibrarySauce, createSauceFromSeasoning, linkSauceToAll } from "./sauce-actions";
import { DeleteSauce, EditVersionScreen, NewVersionScreen, RenameScreen, VersionChips, VersionPanel } from "./sauce-screens";

type View =
  | { kind: "main"; sauceId: string; versionId?: string }
  | { kind: "create" }
  | { kind: "new-version"; sauceId: string; sourceId: string }
  | { kind: "edit-version"; sauceId: string; versionId: string }
  | { kind: "rename"; sauceId: string };

type Props = { library: LibrarySauce[]; sauces: Sauce[]; candidates: SeasoningCandidate[] };
type SetView = (v: View | null | ((prev: View | null) => View | null)) => void;

/** 醬料分頁：每份醬料一列（用在哪些調料寫在副標），下面是可以變成醬料的調料 */
export function SauceLibrary({ library, sauces, candidates }: Props) {
  const [view, setView] = useState<View | null>(null);
  const sauce = view && "sauceId" in view ? sauces.find((s) => s.id === view.sauceId) : undefined;
  const dishes = library.find((s) => s.id === sauce?.id)?.dishes ?? [];

  return (
    <div className="space-y-6">
      <section aria-label="家裡的醬料" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-muted-foreground">家裡的醬料</h2>
          <Button variant="ghost" className="h-10 text-primary" onClick={() => setView({ kind: "create" })}>
            <Plus />
            新增醬料
          </Button>
        </div>
        {library.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            還沒有醬料。可以從下方的調料建立、按「新增醬料」，或在菜的頁面點調料加入。
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {library.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-label={s.name}
                  onClick={() => setView({ kind: "main", sauceId: s.id })}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{s.name}</div>
                    <div className="truncate text-sm text-muted-foreground">
                      {[s.categories.join("、"), `${s.versions.length} 個版本`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {s.dishes.length > 0 ? `${s.dishes.length} 道菜` : "沒有菜在用"}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SeasoningCandidates candidates={candidates} />

      <LibraryDrawer view={view} setView={setView} sauce={sauce} dishes={dishes} />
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
          <DrawerTitle className="text-xl">{title}</DrawerTitle>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6">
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
  const selected = sauce.versions.find((v) => v.id === view.versionId) ?? sauce.versions.find((v) => v.id === sauce.defaultVersionId) ?? sauce.versions[0];
  if (!selected) return null;

  return (
    <div className="space-y-4">
      <VersionChips
        sauce={sauce}
        selectedId={selected.id}
        onSelect={(id) => setView({ ...view, versionId: id })}
        onNew={() => setView({ kind: "new-version", sauceId: sauce.id, sourceId: selected.id })}
      />
      <VersionPanel
        sauce={sauce}
        version={selected}
        onEdit={() => setView({ kind: "edit-version", sauceId: sauce.id, versionId: selected.id })}
      />

      <section aria-label="在用的菜" className="space-y-1.5">
        <h3 className="text-sm font-semibold text-muted-foreground">在用的菜</h3>
        {dishes.length === 0 ? (
          <p className="text-sm text-muted-foreground">還沒有菜在用</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {dishes.map((d) => (
              <li key={d.id}>
                <Link href={`/dishes/${d.id}`} className="inline-flex h-9 items-center rounded-full border px-3 text-sm hover:bg-muted">
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex justify-between border-t pt-2">
        <Button variant="ghost" className="h-11 text-muted-foreground" onClick={() => setView({ kind: "rename", sauceId: sauce.id })}>
          醬料改名
        </Button>
        <DeleteSauce sauce={sauce} onDone={() => setView(null)} />
      </div>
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

/** 菜裡的調料：點一下建立成醬料（已有同名醬料時全部連上），用到它的菜會一起連上 */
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
        <h2 className="text-sm font-semibold text-muted-foreground">把調料變成醬料</h2>
        <p className="text-xs text-muted-foreground">點一下建立，用到它的菜會一起連上。數字是幾道菜在用。</p>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {shown.map((c) => (
          <li key={c.name}>
            <button
              type="button"
              aria-label={`${c.existingSauceId ? "全部連上" : "建立"}「${c.name}」（${c.dishes.length} 道菜）`}
              disabled={pending}
              onClick={() => run(c)}
              className="inline-flex h-10 items-center gap-1 rounded-full border bg-card px-3 text-sm hover:bg-muted disabled:opacity-50"
            >
              {busy === c.name ? "處理中…" : c.name}
              <span className="text-xs text-muted-foreground">{c.dishes.length}</span>
            </button>
          </li>
        ))}
        {candidates.length > CANDIDATE_PREVIEW && !showAll && (
          <li>
            <button type="button" onClick={() => setShowAll(true)} className="inline-flex h-10 items-center px-2 text-sm font-medium text-primary">
              全部 {candidates.length}
              <ChevronRight className="size-4" />
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
