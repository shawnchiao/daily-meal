import { OCCUPYING_EQUIPMENT } from "@/lib/dishes/meta";

type HasMethods = { methods: string[] };

const OCCUPYING = new Set<string>(OCCUPYING_EQUIPMENT);

/** 這道菜可用的占用器具；有不占器具的做法（或沒設定）時回傳 null，表示不會衝突 */
function equipmentOptions(dish: HasMethods): string[] | null {
  if (dish.methods.length === 0) return null;
  if (dish.methods.some((m) => !OCCUPYING.has(m))) return null;
  return dish.methods;
}

/** 能否讓每道需要器具的菜各自分到不同的器具 */
function canAssign(options: string[][], used = new Set<string>(), i = 0): boolean {
  if (i === options.length) return true;
  for (const eq of options[i]) {
    if (used.has(eq)) continue;
    used.add(eq);
    if (canAssign(options, used, i + 1)) return true;
    used.delete(eq);
  }
  return false;
}

export type Conflict = { equipment: string } | null;

/** 檢查一組菜是否需要輪流使用同一種器具 */
export function findConflict(dishes: HasMethods[]): Conflict {
  const options = dishes.map(equipmentOptions).filter((o): o is string[] => o !== null);
  if (options.length < 2 || canAssign(options)) return null;
  // 找出最搶手的器具作為提示
  const counts = new Map<string, number>();
  for (const opts of options) for (const eq of opts) counts.set(eq, (counts.get(eq) ?? 0) + 1);
  const [equipment] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return { equipment };
}
