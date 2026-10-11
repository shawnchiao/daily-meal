"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Ellipsis, RefreshCw, Trash2 } from "lucide-react";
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
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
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
  const [menuOpen, setMenuOpen] = useState(false);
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

  const item = "flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-base hover:bg-muted disabled:opacity-50";

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="選擇成品照"
        onChange={(e) => onPhoto(e.target.files?.[0])}
      />
      <Button variant="ghost" size="icon" className="size-11" aria-label="更多動作" onClick={() => setMenuOpen(true)} disabled={pending}>
        <Ellipsis className="size-5" />
      </Button>

      <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>更多動作</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-1 px-4 pb-6">
            <button
              type="button"
              className={item}
              onClick={() => {
                setMenuOpen(false);
                fileRef.current?.click();
              }}
            >
              <Camera className="size-5 text-muted-foreground" />
              上傳成品照
            </button>
            {canRegenerate && (
              <button
                type="button"
                className={item}
                disabled={pending || imageState === "pending"}
                onClick={() => {
                  setMenuOpen(false);
                  regenerate();
                }}
              >
                <RefreshCw className="size-5 text-muted-foreground" />
                重新生成圖片
              </button>
            )}
            <div className="my-1 border-t" />
            <button
              type="button"
              className={`${item} text-destructive`}
              onClick={() => {
                setMenuOpen(false);
                setConfirmOpen(true);
              }}
            >
              <Trash2 className="size-5" />
              刪除這道菜
            </button>
          </div>
        </DrawerContent>
      </Drawer>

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
    </>
  );
}
