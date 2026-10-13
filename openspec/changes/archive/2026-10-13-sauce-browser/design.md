# Design

## Context

動機見 proposal.md，行為見 specs/dish-sauces/spec.md。目前的實作（`dish-sauces` 已上線）：

- 醬料資料：`sauces`、`sauce_versions`（四個清單＋備註）、`dish_sauces`（`required`、`item_name` 為類別）。多步驟寫入用 `security invoker` 的資料庫函式（`supabase/migrations/20261011020000_sauces.sql`）。
- `create_sauce(p_dish, …)` 一定要有菜；`create_sauce_version(p_dish, p_source, p_label)` 會把那道菜改連到新版本。
- 菜頁面的 `SeasoningsSection`（`app/(app)/dishes/[id]/seasonings-section.tsx`）顯示調料與醬料 chip，`SauceDrawer`（`sauce-drawer.tsx`）裡有主選單、加入醬料兩步驟、換醬料、新增版本、編輯版本、改名等畫面。這些畫面都假設有一道菜。
- `getDishSauces` 回傳家裡所有醬料（含版本與使用數）與這道菜的連結（`lib/sauces/queries.ts`）。
- 菜單頁（`app/(app)/dishes/page.tsx`）是 server component，裡面放 client 的 `DishList`。
- 編輯頁的 `DishForm` 先把所有修改放在表單狀態裡，按儲存才呼叫 `updateDish`；`updateDish` 已支援 `clearSauces`。

## Goals / Non-Goals

**Goals:**
- 醬料分頁與菜頁面使用同一套版本、編輯、改名、刪除的畫面，行為一致。
- 類別完全由 `dish_sauces.item_name` 整理出來，不新增欄位。
- 編輯頁維持「按儲存才寫入」的規則，醬料連結也一樣。

**Non-Goals:**
- 不做醬料搜尋、排序選項、照片。
- 新增菜（`/new`）不提供加入醬料，因為菜還不存在。建立後可以在菜頁面或編輯頁加入。

## Decisions

### 1. 分頁切換用網址參數

菜單頁以 `?tab=sauces` 切換：沒有參數時是「菜」，`tab=sauces` 時伺服器改載入醬料資料、渲染醬料列表。

- 分頁切換是兩個 `Link`，樣式跟首頁的道數切換一樣（圓角分段按鈕），並用 `aria-current` 標示目前的分頁。
- 為什麼用網址參數：可以直接連到醬料分頁，例如從菜頁面的選單過來，瀏覽器的上一頁也正常；只載入目前分頁需要的資料。
- 替代方案：client 端的 `Tabs` 元件。兩邊的資料都要先載入，也無法直接連到醬料分頁。

### 2. 分組是純函式

`groupSauceLibrary(sauces, uses)` 放在 `lib/sauces/library.ts`：

```
輸入：sauces（含版本）、uses = [{ sauceId, itemName, dish: { id, name } }]（只含未刪除的菜）
輸出：[{ category, sauces: [{ sauce, dishes }] }]，最後一組固定是 "還沒有菜在用"
規則：
  - 以 itemName 為類別；同一份醬料在同一類別只出現一次，dishes 是該類別下用到它的菜
  - itemName 與醬料名稱相同時，類別就是醬料名稱（自成一類）
  - 類別依名稱排序，類別內依醬料名稱排序（zh-Hant）
  - 沒有任何 use 的醬料放進最後一組
```

查詢 `listSauceLibrary(supabase, householdId)` 一次取得醬料（含版本）與 `dish_sauces join dishes`（未刪除），再交給分組函式。卡片上的使用數是這份醬料在所有類別中的不重複菜數。

### 3. 資料庫：不連結菜的建立與複製

新 migration：

| 函式 | 改動 |
|---|---|
| `create_household_sauce(p_household, p_name, 四個清單)` | 新增：建醬料與通用版、設為預設，不連結任何菜；同名時丟 `sauce_exists` |
| `create_sauce(p_dish, …)` | 改為呼叫 `create_household_sauce` 後再 `link_sauce`，行為不變 |
| `copy_sauce_version(p_source, p_label)` | 新增：以 `p_dish = null` 呼叫既有的 `create_sauce_version`，只複製、不改任何連結（Postgres 不允許只替第一個參數設預設值，所以用包裝函式，型別也比較乾淨） |

- `create_household_sauce` 依靠 `sauces` 的 RLS `with check` 確認呼叫者是該家庭成員，不另外檢查。
- 伺服器端的 `createSauceForDish` 拆出共用的「同名檢查＋AI 產生通用版」，新增 `createLibrarySauce(name)` action 給醬料分頁與編輯頁用。

### 4. 選單畫面共用

把 `sauce-drawer.tsx` 中跟菜無關的畫面抽成共用元件（`app/(app)/dishes/sauce-screens.tsx`）：
- 版本清單（顯示內容）
- 新增版本（`dishId` 可選）
- 編輯版本（含 `EditVersionSlot` 的載入處理）
- 改名
- 刪除版本、刪除醬料的確認

菜的選單與分頁的選單各自組合這些畫面：

```
菜的選單（SauceDrawer）      主畫面：版本切換 + 必備/可加 + 選單（含換醬料、移除）
                             加入醬料 兩步驟（即時連結）
分頁的選單（LibraryDrawer）   主畫面：版本清單（點開看內容）+ 哪些菜在用 + 選單（不含只屬於菜的操作）
                             新增醬料：名稱 -> 建立（不連結）
```

### 5. 加入醬料流程的兩種模式

「加入醬料」的兩步驟抽成 `AddSauceFlow`，用 `mode` 決定最後一步做什麼：

- `immediate`（菜頁面）：選既有醬料就呼叫 `linkSauce`，新名稱就呼叫 `createSauce`（建立並連結）。
- `deferred`（編輯頁）：
  - 選既有醬料：回傳 `{ sauce, replace, required }` 給表單。
  - 新名稱：先呼叫 `createLibrarySauce` 建立醬料（AI 在這時產生通用版），再回傳給表單。

  取代的選項來自表單目前的調料，而不是資料庫裡的。

- **點調料文字的入口**：開啟流程時帶入 `replace`，第二步預先選好這一項（`immediate` 模式）。

### 6. 編輯頁：儲存時才連結

- **表單狀態**：`DishForm` 多一個 `pendingSauces: { sauceId, label, replace, required }[]`。
  - 唯讀的醬料區在既有連結後面列出 pending 的醬料，標示「儲存後連結」。
  - `IngredientInput` 新增 `struck` 參數，被取代的調料文字以刪除線顯示，但仍留在表單清單中。
- **儲存**：`updateDish(id, form, { clearSauces, links })`，依序做：
  1. 更新菜（調料清單仍包含被取代的文字）
  2. 有 `clearSauces` 時刪除舊連結
  3. 依序對每個 pending 呼叫 `link_sauce(replace)`，由它移除文字並建立連結

  如果使用者加入醬料後又在表單刪掉了被取代的文字，送出前把該筆的 `replace` 改為 null，並沿用原本的必備或可加。
- **為什麼不在加入時立刻連結**：編輯頁其他欄位都是按儲存才寫入，醬料若立刻寫入，使用者按「取消」離開時會留下半套的修改，而且 `link_sauce` 會從資料庫移除文字，表單裡的調料清單就跟資料庫不一致。
- **代價**：在編輯頁新增的全新醬料，在加入時就已經建立（AI 要在那時跑），沒儲存的話，醬料會留在「還沒有菜在用」。這跟醬料分頁新增的醬料一樣，可以接受。

### 7. 從菜裡的調料建立醬料

任何調料都可以升級成醬料（醬油可以再分金蘭醬油、萬家香等），所以醬料分頁不猜哪些算「醬」，而是列出所有調料文字：

- 純函式 `seasoningCandidates(dishes, sauces)`：從未刪除的菜收集 `seasonings` 與 `optional_seasonings` 的文字，彙整成 `{ name, dishes, existingSauceId? }`，依菜數由多到少、同數依名稱排序。名稱比對與醬料的唯一約束一致（trim、不分大小寫）。`listSauceLibrary` 一併查出菜的調料並回傳候選清單。
- 新資料庫函式 `link_sauce_to_all(p_sauce, p_item)`：對同家庭中未刪除、調料（必備或可加）含 `p_item`、且尚未連到這份醬料的菜逐一呼叫 `link_sauce(dish, sauce, p_item, null)`，必備或可加由文字所在的清單決定，回傳連上的菜數。
- 「建立」：`createHouseholdSauce`（同名檢查＋AI 通用版）後呼叫 `link_sauce_to_all`；兩步不在同一個交易中，連結失敗時醬料仍在，該項會變成「全部連上」可以重試。「全部連上」只呼叫 `link_sauce_to_all`。
- 介面：分頁最下方「菜裡的調料」區塊，預設顯示前 8 項，「顯示全部」展開；每項顯示名稱、使用的菜數與按鈕。

## Risks / Trade-offs

- [一份醬料出現在多個類別，看起來像重複] → 這是實際用法的反映；卡片上顯示的使用數是不重複的菜數，點開後也只列一次。
- [儲存時連結失敗（例如那份醬料剛被刪除）] → `updateDish` 回傳哪一筆失敗；菜的其他修改已經寫入，表單保留 pending 讓使用者再存一次或移除。
- [抽出共用畫面時改壞菜頁面的選單] → 現有的 `e2e/sauces.spec.ts` 先跑過一次再改，改完必須全部通過。
- [「建立」一次連上所有用到的菜，使用者其實只想連其中幾道] → 之後可以在個別的菜換醬料或移除連結（移除會還原文字）；只想連一道時可以從那道菜的頁面點文字建立。
- [菜裡的調料清單很長] → 依菜數排序，預設只顯示前 8 項。
- [分頁的醬料多了之後列表很長] → 家庭的醬料通常只有十幾份，先不做搜尋；之後需要再加。

## Migration Plan

1. 本機套用新的 migration（新增一個函式、替換兩個函式，不改資料），重新產生型別，跑完整測試。
2. 正式環境：`supabase db push`。`create_sauce` 的行為不變，所以舊版程式不受影響。
3. push 到 master，由 Vercel 部署。

回滾：revert 程式即可；新函式留著不影響舊版。
