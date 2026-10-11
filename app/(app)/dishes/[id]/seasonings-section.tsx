"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { sauceLabel } from "@/lib/sauces/schema";
import type { DishSauce, Sauce } from "@/lib/sauces/queries";
import { SauceDrawer, type DrawerView } from "./sauce-drawer";
import { VersionContent } from "../sauce-screens";
import { setDishSauceRequired, setDishSauceVersion, swapDishSauce, unlinkSauce } from "../sauce-actions";

type Props = {
  dishId: string;
  seasonings: string[];
  optionalSeasonings: string[];
  links: DishSauce[];
  sauces: Sauce[];
};

export type LinkUpdate =
  | { type: "version"; sauceId: string; versionId: string }
  | { type: "required"; sauceId: string; required: boolean }
  | { type: "swap"; sauceId: string; to: Sauce }
  | { type: "unlink"; sauceId: string };

function applyUpdate(links: DishSauce[], u: LinkUpdate): DishSauce[] {
  if (u.type === "unlink") return links.filter((l) => l.sauce.id !== u.sauceId);
  return links.map((l) => {
    if (l.sauce.id !== u.sauceId) return l;
    if (u.type === "required") return { ...l, required: u.required };
    const sauce = u.type === "swap" ? u.to : l.sauce;
    const versionId = u.type === "swap" ? u.to.defaultVersionId : u.versionId;
    const version = sauce.versions.find((v) => v.id === versionId) ?? l.version;
    return { ...l, sauce, version, label: sauceLabel(l.itemName, sauce.name, version.label) };
  });
}

/** 菜的調料區：文字項目與連結的醬料（可點開選單），下方列出醬料內容與「加入醬料」 */
export function SeasoningsSection({ dishId, seasonings, optionalSeasonings, links, sauces }: Props) {
  const [optimistic, update] = useOptimistic(links, applyUpdate);
  const [view, setView] = useState<DrawerView | null>(null);
  const [, startTransition] = useTransition();

  /** 立即更新畫面並儲存，失敗時還原並提示 */
  function commit(u: LinkUpdate) {
    setView(null);
    startTransition(async () => {
      update(u);
      const result =
        u.type === "version"
          ? await setDishSauceVersion(dishId, u.sauceId, u.versionId)
          : u.type === "required"
            ? await setDishSauceRequired(dishId, u.sauceId, u.required)
            : u.type === "swap"
              ? await swapDishSauce(dishId, u.sauceId, u.to.id)
              : await unlinkSauce(dishId, u.sauceId);
      if (!result.ok) toast.error(result.error);
    });
  }

  const required = optimistic.filter((l) => l.required);
  const optional = optimistic.filter((l) => !l.required);
  const hasAny = seasonings.length + optionalSeasonings.length + optimistic.length > 0;

  const chip = (l: DishSauce) => (
    <button
      key={l.sauce.id}
      type="button"
      aria-haspopup="dialog"
      onClick={() => setView({ kind: "main", sauceId: l.sauce.id })}
      className="inline-flex items-center gap-0.5 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 align-baseline text-sm"
    >
      {l.label}
      <ChevronDown className="size-3.5 text-muted-foreground" />
    </button>
  );

  const line = (texts: string[], sauceLinks: DishSauce[]) => (
    <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-1">
      {texts.map((t, i) => (
        <span key={t}>
          <button
            type="button"
            aria-label={`把「${t}」連到醬料`}
            onClick={() => setView({ kind: "add", replace: t })}
            className="underline decoration-muted-foreground/40 decoration-dotted underline-offset-4"
          >
            {t}
          </button>
          {i < texts.length - 1 && "、"}
        </span>
      ))}
      {texts.length > 0 && sauceLinks.length > 0 && <span>、</span>}
      {sauceLinks.map(chip)}
    </span>
  );

  return (
    <>
      {hasAny && (
        <section className="space-y-1" aria-label="調料">
          <h2 className="text-sm font-medium text-muted-foreground">調料</h2>
          {seasonings.length + required.length > 0 && <p>{line(seasonings, required)}</p>}
          {optionalSeasonings.length + optional.length > 0 && (
            <p className="text-muted-foreground">
              可加：{line(optionalSeasonings, optional)}
            </p>
          )}
        </section>
      )}

      {optimistic.length > 0 && (
        <section className="space-y-2" aria-label="醬料內容">
          {optimistic.map((l) => (
            <div key={l.sauce.id} className="space-y-0.5 rounded-lg bg-muted/40 px-3 py-2 text-sm">
              <div className="font-medium">{l.label}</div>
              <VersionContent version={l.version} />
            </div>
          ))}
        </section>
      )}

      <Button variant="outline" size="sm" onClick={() => setView({ kind: "add" })}>
        <Plus />
        加入醬料
      </Button>

      <SauceDrawer
        dishId={dishId}
        view={view}
        onViewChange={setView}
        onViewUpdate={setView}
        links={optimistic}
        sauces={sauces}
        seasonings={seasonings}
        optionalSeasonings={optionalSeasonings}
        onCommit={commit}
      />
    </>
  );
}
