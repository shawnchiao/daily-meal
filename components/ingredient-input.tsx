"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  id: string;
  required: string[];
  optional: string[];
  onChange: (value: { required: string[]; optional: string[] }) => void;
  label?: string;
  placeholder?: string;
  /** 以刪除線顯示的項目（例如儲存後會被醬料取代的調料） */
  struck?: string[];
};

/** 食材或調料的 chip：實心為必備、虛線為可加；點 chip 切換，× 刪除，新加入的為必備 */
export function IngredientInput({
  id,
  required,
  optional,
  onChange,
  label = "食材",
  struck = [],
  placeholder = "輸入後按 Enter，例如：雞腿",
}: Props) {
  const [draft, setDraft] = useState("");
  const all = [...required.map((name) => ({ name, optional: false })), ...optional.map((name) => ({ name, optional: true }))];

  function commit(text: string) {
    const parts = [
      ...new Set(
        text
          .split(/[,，、\n]/)
          .map((p) => p.trim())
          .filter(Boolean),
      ),
    ].filter((p) => !required.includes(p) && !optional.includes(p));
    if (parts.length) onChange({ required: [...required, ...parts], optional });
    setDraft("");
  }

  function toggle(name: string, isOptional: boolean) {
    onChange(
      isOptional
        ? { required: [...required, name], optional: optional.filter((o) => o !== name) }
        : { required: required.filter((r) => r !== name), optional: [...optional, name] },
    );
  }

  function remove(name: string) {
    onChange({ required: required.filter((r) => r !== name), optional: optional.filter((o) => o !== name) });
  }

  return (
    <div className="space-y-2">
      {all.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-1.5" aria-label={label}>
            {all.map(({ name, optional: isOptional }) => (
              <li
                key={name}
                className={cn(
                  "flex h-8 items-center rounded-full border text-sm",
                  isOptional
                    ? "border-dashed border-muted-foreground/50 bg-background text-muted-foreground"
                    : "border-transparent bg-secondary text-secondary-foreground",
                  struck.includes(name) && "line-through opacity-60",
                )}
              >
                <button
                  type="button"
                  onClick={() => toggle(name, isOptional)}
                  aria-label={`${name}（${isOptional ? "可加" : "必備"}），點一下切換`}
                  className="h-full pr-1 pl-3"
                >
                  {name}
                </button>
                <button
                  type="button"
                  onClick={() => remove(name)}
                  aria-label={`移除 ${name}`}
                  className="mr-1 flex size-6 items-center justify-center rounded-full hover:bg-background/60"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">實心是必備、虛線是可加，點一下可以切換</p>
        </>
      )}
      <Input
        id={id}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,，、]/.test(v)) commit(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            commit(draft);
          }
        }}
        onBlur={() => draft && commit(draft)}
        enterKeyHint="done"
      />
    </div>
  );
}
