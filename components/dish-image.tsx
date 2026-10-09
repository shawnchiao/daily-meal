import { cn } from "@/lib/utils";
import { CATEGORY_EMOJI, isCategory } from "@/lib/dishes/meta";
import type { ImageState } from "@/lib/dishes/queries";

type Props = {
  name: string;
  category: string;
  imageUrl: string | null;
  imageState: ImageState;
  className?: string;
};

export function DishImage({ name, category, imageUrl, imageState, className }: Props) {
  const emoji = isCategory(category) ? CATEGORY_EMOJI[category] : "🍽️";
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-muted", className)}>
      {imageUrl ? (
        // 簽名網址會過期，不經過 next/image 的快取
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={name} className="size-full object-cover" loading="lazy" />
      ) : (
        <div className="flex size-full items-center justify-center text-4xl" aria-hidden>
          {emoji}
        </div>
      )}
      {imageState === "pending" && (
        <div
          data-testid="image-pending"
          className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/30 to-transparent pb-2"
        >
          <span className="animate-pulse rounded-full bg-background/90 px-2 py-0.5 text-[11px] text-muted-foreground">
            圖片生成中…
          </span>
        </div>
      )}
    </div>
  );
}
