"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { refreshIfImagesSettled } from "@/app/(app)/dishes/actions";

const INTERVAL_MS = 5_000;
const MAX_ATTEMPTS = 24; // 約 2 分鐘

/** 有圖片生成中時，定期檢查並在完成後重新整理畫面 */
export function ImagePoller({ pendingIds }: { pendingIds: string[] }) {
  const router = useRouter();
  const key = pendingIds.join(",");

  useEffect(() => {
    if (!key) return;
    const ids = key.split(",");
    let attempts = 0;
    let stopped = false;
    const timer = setInterval(async () => {
      attempts += 1;
      const { settled } = await refreshIfImagesSettled(ids).catch(() => ({ settled: false }));
      if (stopped) return;
      if (settled || attempts >= MAX_ATTEMPTS) {
        stopped = true;
        clearInterval(timer);
        router.refresh();
      }
    }, INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [key, router]);

  return null;
}
