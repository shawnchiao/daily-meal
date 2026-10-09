import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapLimit } from "@/lib/async";
import { generateImage, isAiMock, type GeneratedImage } from "./openrouter";

const MAX_CONCURRENT = 3;

const MOCK_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAn0lEQVRoge2SQQkAQRDDarXWTmMErIh7hIFCBKSh4etpohuwAdUrsgv1LtEN2IDqFdmFepfoBmxA9YrsQr1LdAM2oHpFdqHeJboBG1C9IrtQ7xLdgA2oXpFdqHeJbsAGVK/ILtS7RDdgA6pXZBfqXaIbsAHVK7IL9S7RDdiA6hXZhXqX6AZsQPWK7EK9S3QDNqB6RXah3iW6ARtQveIfHtPNcdLXhIw4AAAAAElFTkSuQmCC";

export function buildImagePrompt(name: string, ingredients: string[]): string {
  const main = ingredients.slice(0, 5).join("、");
  return [
    `一道台灣家常菜「${name}」${main ? `，主要食材：${main}` : ""}。`,
    "盛在家用的盤子或碗裡，放在木頭餐桌上，俯拍角度約 45 度，自然窗光，溫暖的家常感，真實照片風格。",
    "畫面中不要有任何文字、浮水印或人物。正方形構圖。",
  ].join("");
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** 為一道菜生成並保存 AI 圖片。呼叫前必須已確認這道菜屬於使用者的家庭。 */
export async function generateDishImage(dishId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: dish } = await admin
    .from("dishes")
    .select("id, household_id, name, ingredients, image_source, image_path")
    .eq("id", dishId)
    .maybeSingle();
  if (!dish || dish.image_source === "photo") return;

  try {
    let image: GeneratedImage;
    if (isAiMock()) {
      if (dish.name.includes("[fail]")) throw new Error("mock failure");
      image = { bytes: Uint8Array.from(Buffer.from(MOCK_PNG, "base64")), contentType: "image/png" };
    } else {
      image = await generateImage(buildImagePrompt(dish.name, dish.ingredients));
    }
    const ext = EXT[image.contentType] ?? "png";
    const path = `${dish.household_id}/${dish.id}-${Date.now()}.${ext}`;
    const { error: uploadError } = await admin.storage
      .from("dish-images")
      .upload(path, image.bytes, { contentType: image.contentType });
    if (uploadError) throw uploadError;

    // 生成期間使用者若已上傳照片，就不覆蓋
    const { data: updated } = await admin
      .from("dishes")
      .update({ image_path: path, image_source: "ai", image_status: "ready" })
      .eq("id", dish.id)
      .or("image_source.is.null,image_source.eq.ai")
      .select("id");
    if (!updated?.length) {
      await admin.storage.from("dish-images").remove([path]);
      return;
    }
    if (dish.image_path && dish.image_source === "ai") {
      await admin.storage.from("dish-images").remove([dish.image_path]);
    }
  } catch (error) {
    console.error(`[dish-image] ${dishId} failed:`, error);
    await admin
      .from("dishes")
      .update({ image_status: "failed" })
      .eq("id", dish.id)
      .or("image_source.is.null,image_source.eq.ai");
  }
}

/** 在回應送出後於背景生成圖片（最多同時 3 張） */
export function scheduleDishImages(dishIds: string[]) {
  if (dishIds.length === 0) return;
  after(async () => {
    await mapLimit(dishIds, MAX_CONCURRENT, (id) => generateDishImage(id));
  });
}
