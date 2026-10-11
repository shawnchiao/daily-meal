"use client";

import { useTransition } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import type { DishSauce, Sauce } from "@/lib/sauces/queries";
import type { LinkUpdate } from "./seasonings-section";
import { setDefaultVersion } from "../sauce-actions";
import {
  AddSauceFlow,
  DeleteActions,
  EditVersionScreen,
  MenuButton,
  NewVersionScreen,
  RenameScreen,
  RequiredToggle,
} from "../sauce-screens";

export type DrawerView =
  | { kind: "main"; sauceId: string }
  | { kind: "add"; replace?: string }
  | { kind: "swap"; sauceId: string }
  | { kind: "new-version"; sauceId: string }
  | { kind: "edit-version"; sauceId: string; versionId: string }
  | { kind: "rename"; sauceId: string };

type Props = {
  dishId: string;
  view: DrawerView | null;
  onViewChange: (view: DrawerView | null) => void;
  /** 以前一個狀態更新畫面（非同步完成後使用，避免重新打開已關閉的選單） */
  onViewUpdate: (update: (prev: DrawerView | null) => DrawerView | null) => void;
  links: DishSauce[];
  sauces: Sauce[];
  seasonings: string[];
  optionalSeasonings: string[];
  onCommit: (u: LinkUpdate) => void;
};

const TITLES: Record<DrawerView["kind"], string> = {
  main: "",
  add: "加入醬料",
  swap: "換成其他醬料",
  "new-version": "新增版本",
  "edit-version": "編輯版本",
  rename: "醬料改名",
};

/** 菜頁面的醬料選單 */
export function SauceDrawer(props: Props) {
  const { dishId, view, onViewChange, links, sauces, seasonings, optionalSeasonings } = props;
  const link = view && "sauceId" in view ? links.find((l) => l.sauce.id === view.sauceId) : undefined;
  const title = view?.kind === "main" ? (link?.label ?? "") : view ? TITLES[view.kind] : "";
  const back = view && view.kind !== "main" && view.kind !== "add" && link ? ({ kind: "main", sauceId: link.sauce.id } as const) : null;
  const close = () => onViewChange(null);

  return (
    <Drawer open={view !== null} onOpenChange={(open) => !open && close()}>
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
          {view?.kind === "add" && (
            <AddSauceFlow
              mode="immediate"
              dishId={dishId}
              sauces={sauces}
              excludeIds={links.map((l) => l.sauce.id)}
              seasonings={seasonings}
              optionalSeasonings={optionalSeasonings}
              initialReplace={view.replace}
              onDone={close}
            />
          )}
          {view?.kind === "swap" && link && <SwapView {...props} link={link} />}
          {view?.kind === "new-version" && link && (
            <NewVersionScreen
              sauce={link.sauce}
              defaultSourceId={link.version.id}
              dishId={dishId}
              onCreated={(versionId) =>
                props.onViewUpdate((prev) => (prev ? { kind: "edit-version", sauceId: link.sauce.id, versionId } : null))
              }
            />
          )}
          {view?.kind === "edit-version" && link && (
            <EditVersionScreen sauce={link.sauce} versionId={view.versionId} onDone={() => onViewChange({ kind: "main", sauceId: link.sauce.id })} />
          )}
          {view?.kind === "rename" && link && <RenameScreen sauce={link.sauce} onDone={close} />}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function MainView({ link, onViewChange, onCommit }: Props & { link: DishSauce }) {
  const [pending, startTransition] = useTransition();
  const { sauce, version } = link;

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

      <RequiredToggle
        label="必備或可加"
        value={link.required}
        onChange={(req) => req !== link.required && onCommit({ type: "required", sauceId: sauce.id, required: req })}
      />

      <div className="divide-y rounded-lg border">
        <MenuButton onClick={() => onViewChange({ kind: "new-version", sauceId: sauce.id })}>新增版本</MenuButton>
        <MenuButton onClick={() => onViewChange({ kind: "edit-version", sauceId: sauce.id, versionId: version.id })}>
          編輯「{version.label}」
        </MenuButton>
        {version.id !== sauce.defaultVersionId && (
          <MenuButton
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await setDefaultVersion(sauce.id, version.id);
                if (!result.ok) return void toast.error(result.error);
                toast.success(`已把${version.label}設為預設`);
                onViewChange(null);
              })
            }
          >
            把「{version.label}」設為預設
          </MenuButton>
        )}
        <MenuButton onClick={() => onViewChange({ kind: "swap", sauceId: sauce.id })}>換成其他醬料</MenuButton>
        <MenuButton onClick={() => onViewChange({ kind: "rename", sauceId: sauce.id })}>醬料改名</MenuButton>
        <MenuButton onClick={() => onCommit({ type: "unlink", sauceId: sauce.id })}>移除醬料</MenuButton>
      </div>

      <DeleteActions sauce={sauce} version={version} onDone={() => onViewChange(null)} />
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
