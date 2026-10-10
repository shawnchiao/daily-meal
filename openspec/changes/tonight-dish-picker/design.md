# Design

## Context

動機見 proposal.md。目前的實作：

- 推薦演算法是 `lib/suggest/suggest.ts` 的純函式，首頁由伺服器算第一次，「換一組」「換這道」「改道數」都在瀏覽器用同一套函式重算，結果只存在 `tonight.tsx` 的 state，不寫入資料庫。
- 「換這道」是 `replaceInCombo()`：排除組合中已有的菜、「不再做」、主食基底與超過上限（`fitsCaps`）的菜，優先 3 天內沒吃過、換上後仍達標的菜，依 `dishWeight()` 加權抽一道，再用 `finish()` 重新計算主食基底、份量合計與器具衝突。
- `finish()` 每次都重新抽主食基底；`Combo` 沒有記錄使用者對主食的選擇。
- 分組用 `primaryGroup()`（`lib/dishes/meta.ts`），標籤與用餐紀錄選菜頁一致。
- 專案已有 `components/ui/drawer.tsx`（Base UI drawer，底部滑出）。

## Goals / Non-Goals

**Goals:**
- 選單的選項、排序與提示都由純函式計算，可以用單元測試涵蓋；元件只負責顯示與呼叫。
- 隨機換菜的行為與現在完全相同。
- 現有的 e2e 測試只需要多一步「開選單」就能沿用。

**Non-Goals:**
- 不把手動選擇或主食選擇寫進資料庫；重新整理頁面後推薦重新產生，與現在一致。
- 不改變系統產生組合的演算法與權重。

## Decisions

### 1. 計算選單選項的純函式

```
pickerOptions(combo, index, dishes, today) -> {
  defaultGroup: Group,                      // 被換掉那道菜的 primaryGroup
  groups: { group: Group, items: PickerItem[] }[]   // 固定順序：蛋白質、蔬菜、湯、主食、其他；空組別也回傳
}
PickerItem = { dish, notes: string[] }
```

- 候選：所有菜，排除組合中已有的菜（包含被換掉的那道）、評分「不再做」、主食基底（`isStapleBase`）。主食基底只出現在主食選單，不能當成一道菜。
- 排序：各組依 `dishWeight(d, today)` 由高到低，同分時依名稱，讓測試結果穩定。
- 提示（`notes`），以「其他菜 + 這道」計算：
  - 份量：選 2 道以上，且原本組合的蛋白質（或蔬菜）合計 ≥ 1，換上後 < 1 → 「換上後蛋白質不夠」／「換上後蔬菜不夠」。原本就不足的不再提示，避免整個選單都有附註。
  - 上限：其他菜中已有湯且這道是湯 → 「已經有湯了」；其他菜中已有可當主食的菜且這道可當主食 → 「已經有主食了」。
  - 器具：其他菜沒有衝突、換上後 `findConflict()` 有衝突 → 「炒鍋要輪流用」（沿用卡片上的字樣）。
  - 最近吃過不另加附註：說明文字本來就有 `lastEatenLabel()`（「2 天前吃過」）。
- 顯示：說明文字沿用卡片的 `dishSubtitle()`，`notes` 以「・」接在後面，與其他說明同一行、同樣的 `text-muted-foreground`。

替代方案：把不符規則的菜移到每組的最後面。這會讓排序同時受兩種條件影響，使用者看不出為什麼某道菜在後面；維持單純的推薦權重排序，用附註說明就好。

### 2. 套用手動選擇

```
pickInCombo(combo, index, dish, dishes, rng) -> Combo
```

- 把第 `index` 道換成 `dish`，其他菜與順序不變，不檢查上限與 3 天限制，再交給 `finish()` 重新計算份量、達標與衝突。
- 隨機換菜仍用 `replaceInCombo()`，不改。

### 3. 主食基底的選擇

`Combo` 新增一個欄位：

```
baseChoice: "auto" | "none" | { id: string }
```

- `finish()` 依 `baseChoice` 決定主食：組合中有可當主食的菜 → 不加；否則 `auto` 照現在的方式加權抽一道，`none` 不加，指定 id 時用該道菜（找不到時退回 `auto`）。
- `setBase(combo, choice, dishes, rng) -> Combo` 設定選擇並重新 `finish()`。
- `replaceInCombo()` 與 `pickInCombo()` 沿用原本組合的 `baseChoice`；`suggestCombos()` 產生的新組合一律是 `auto`。所以「換一組」與改道數會重設選擇，換單道菜會保留。
- `auto` 時每次換菜都會重新抽主食基底，與現在相同；使用者一旦指定，就固定下來。
- 主食選單的選項：所有不是「不再做」的主食基底，依評分排序，加上最後一項「這餐不加主食」；目前的選擇顯示為已選。

替代方案：主食選擇放在 `tonight.tsx` 的 state 而不是 `Combo`。這樣每個呼叫 `finish()` 的地方都要另外傳入，容易漏；放進 `Combo` 讓純函式自己處理，也能直接測試。

### 4. 介面

```
 [img] 紅燒肉    蛋白質一份・12 天前吃過 [換]   <- aria-label「換掉 紅燒肉」維持不變
                                           |
                                           v  Drawer（底部）
 +-------------------------------------------+
 | 換掉「紅燒肉」                              |
 | [ 隨機換一道 ]                              |
 | (蛋白質) 蔬菜  湯  主食  其他                |  <- 既有的 tabs 元件
 | [img] 滷豆腐   蛋白質一份・12 天前吃過         |
 | [img] 蕃茄炒蛋 蛋白質一份・2 天前吃過・換上後蔬菜不夠 |
 +-------------------------------------------+
```

- 一個元件 `DishPicker` 放在 `app/(app)/` 底下，接收 `pickerOptions()` 的結果與 `onRandom`、`onPick` callback；主食選單是另一個小元件，用同一個 drawer 外框。
- 空的分頁顯示「這一組沒有其他菜」。
- 「隨機換一道」沒有可換的菜時，維持現在的 toast「沒有其他菜可以換了」，選單保持開著讓使用者手動選。
- 主食列整列可點，`aria-label` 改為「更換主食 白飯」；「這餐不加主食」時這一列顯示「不加主食」，仍可點開改回來，讓選擇可以撤銷。
- 選單中的每一道菜是一個按鈕，`aria-label` 為菜名，方便 e2e 測試。

## Risks / Trade-offs

- [菜單變大後單一分頁很長] → 依推薦權重排序，最可能想要的在上面；搜尋框留待之後。
- [手動選了兩道湯或兩道主食，卡片看起來不符合推薦規則] → 這是使用者的選擇；卡片只顯示既有的份量與器具提示，不另外警告。
- [`Combo` 型別多了 `baseChoice`] → 只有 `suggest.ts` 與 `tonight.tsx` 使用 `Combo`，影響範圍小。
- [現有 e2e 直接按「換掉 X」就換菜] → 測試改為按下後再點「隨機換一道」。

## Migration Plan

純前端與演算法變更，沒有資料庫或 API 變更；push 到 master 由 Vercel 自動部署，回滾時 revert 即可。
