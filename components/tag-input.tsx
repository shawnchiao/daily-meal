"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";

type Props = {
  id: string;
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
};

/** 輸入後按 Enter 或逗號加入標籤 */
export function TagInput({ id, value, onChange, placeholder }: Props) {
  const [draft, setDraft] = useState("");

  function commit(text: string) {
    const parts = text
      .split(/[,，、\n]/)
      .map((p) => p.trim())
      .filter(Boolean)
      .filter((p) => !value.includes(p));
    if (parts.length) onChange([...value, ...new Set(parts)]);
    setDraft("");
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <li
              key={tag}
              className="flex h-8 items-center gap-1 rounded-full bg-secondary pr-1 pl-3 text-sm text-secondary-foreground"
            >
              {tag}
              <button
                type="button"
                onClick={() => onChange(value.filter((t) => t !== tag))}
                aria-label={`移除 ${tag}`}
                className="flex size-6 items-center justify-center rounded-full hover:bg-background/60"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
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
