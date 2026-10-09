"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ImageState } from "@/lib/dishes/queries";
import { uploadDishPhoto } from "@/lib/dishes/upload-photo";
import { deleteDish, regenerateDishImage } from "../actions";

type Props = {
  dishId: string;
  householdId: string;
  canRegenerate: boolean;
  imageState: ImageState;
};

export function DishActions({ dishId, householdId, canRegenerate, imageState }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onPhoto(file: File | undefined) {
    if (!file) return;
    startTransition(async () => {
      try {
        await uploadDishPhoto(householdId, dishId, file);
        toast.success("已更新照片");
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "上傳失敗");
      } finally {
        if (fileRef.current) fileRef.current.value = "";
      }
    });
  }

  function regenerate() {
    startTransition(async () => {
      const result = await regenerateDishImage(dishId);
      if (!result.ok) toast.error(result.error);
      else toast.success("開始重新生成圖片");
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteDish(dishId);
      if (!result.ok) return void toast.error(result.error);
      toast.success("已刪除");
      router.push("/dishes");
    });
  }

  return (
    <div className="space-y-2 border-t pt-4">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="選擇成品照"
        onChange={(e) => onPhoto(e.target.files?.[0])}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-10" onClick={() => fileRef.current?.click()} disabled={pending}>
          <Camera />
          上傳成品照
        </Button>
        {canRegenerate && (
          <Button
            variant="outline"
            className="h-10"
            onClick={regenerate}
            disabled={pending || imageState === "pending"}
          >
            <RefreshCw />
            重新生成圖片
          </Button>
        )}
      </div>
      <Button variant="destructive" className="h-10 w-full" onClick={() => setConfirmOpen(true)} disabled={pending}>
        <Trash2 />
        刪除這道菜
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>確定要刪除嗎？</AlertDialogTitle>
            <AlertDialogDescription>
              刪除後不會再出現在菜單與推薦中，過去的用餐紀錄仍會保留菜名。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button variant="destructive" onClick={remove} disabled={pending}>
              刪除
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
