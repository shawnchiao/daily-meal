import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/image-compress";
import { setDishPhoto } from "@/app/(app)/dishes/actions";

/** 壓縮並上傳照片，再設為這道菜的圖片（瀏覽器端使用） */
export async function uploadDishPhoto(householdId: string, dishId: string, file: File) {
  const blob = await compressImage(file);
  const path = `${householdId}/${dishId}-${Date.now()}.webp`;
  const supabase = createClient();
  const { error } = await supabase.storage
    .from("dish-images")
    .upload(path, blob, { contentType: "image/webp" });
  if (error) throw new Error("上傳失敗");
  const result = await setDishPhoto(dishId, path);
  if (!result.ok) throw new Error(result.error);
}
