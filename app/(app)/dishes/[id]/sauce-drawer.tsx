"use client";

import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { DishSauce, Sauce } from "@/lib/sauces/queries";
import type { LinkUpdate } from "./seasonings-section";
import {
  AddSauceFlow,
  EditVersionScreen,
  MenuButton,
  NewVersionScreen,
  RequiredSwitch,
  VersionChips,
  VersionPanel,
} from "../sauce-screens";

export type DrawerView =
  | { kind: "main"; sauceId: string }
  | { kind: "add"; replace?: string }
  | { kind: "swap"; sauceId: string }
  | { kind: "new-version"; sauceId: string }
  | { kind: "edit-version"; sauceId: string; versionId: string };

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
};

/** 菜頁面的醬料選單 */
export function SauceDrawer(props: Props) {
  const { dishId, view, onViewChange, links, sauces, seasonings, optionalSeasonings } = props;
  const link = view && "sauceId" in view ? links.find((l) => l.sauce.id === view.sauceId) : undefined;
  const title = view?.kind === "main" ? (link?.sauce.name ?? "") : view ? TITLES[view.kind] : "";
  // 醬料用在這道菜的哪一項調料；同名時不重複說明
  const usedAs = link && link.itemName.trim() !== link.sauce.name.trim() ? `這道菜的「${link.itemName}」` : "這道菜裡";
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
          <div className="min-w-0 flex-1 text-left">
            <DrawerTitle className="text-xl">{title}</DrawerTitle>
            {view?.kind === "main" && link && <DrawerDescription>{usedAs}</DrawerDescription>}
          </div>
          {view?.kind === "main" && link && (
            <RequiredSwitch
              value={link.required}
              onChange={(req) => req !== link.required && props.onCommit({ type: "required", sauceId: link.sauce.id, required: req })}
            />
          )}
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6">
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
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** 版本與內容在上，主要動作「換成其他醬料」，最下面是淡色的「從這道菜移除」 */
function MainView({ link, onViewChange, onCommit }: Props & { link: DishSauce }) {
  const { sauce, version } = link;
  return (
    <div className="space-y-4">
      <VersionChips
        sauce={sauce}
        selectedId={version.id}
        onSelect={(id) => id !== version.id && onCommit({ type: "version", sauceId: sauce.id, versionId: id })}
        onNew={() => onViewChange({ kind: "new-version", sauceId: sauce.id })}
      />
      <VersionPanel
        sauce={sauce}
        version={version}
        onEdit={() => onViewChange({ kind: "edit-version", sauceId: sauce.id, versionId: version.id })}
      />
      <Button variant="outline" className="h-11 w-full" onClick={() => onViewChange({ kind: "swap", sauceId: sauce.id })}>
        換成其他醬料
      </Button>
      <Button
        variant="ghost"
        className="h-11 w-full text-muted-foreground"
        onClick={() => onCommit({ type: "unlink", sauceId: sauce.id })}
      >
        從這道菜移除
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
