# Design

## Context

動機見 proposal.md，行為見 specs/。目前的實作：

- **權限**：所有資料表都以 `household_id` 加上 `public.is_household_member()` 的 RLS 限制在家庭內。子表（`meal_dishes`）透過 `exists` 檢查父表的家庭，並在 `with check` 確認兩端屬於同一家庭（`supabase/migrations/20261009000000_init.sql`）。
- **刪除**：菜是軟刪除（`dishes.deleted_at`），用餐紀錄等子資料保留。
- **食材與調料**：`dish-seasonings` 已上線。菜有四個 `text[]`：`ingredients`、`optional_ingredients`、`seasonings`、`optional_seasonings`，去重規則在 `splitDishItems`。
  - AI 補齊分兩階段：文字模型列出項目並分必備或可加，Jev 判斷種類（`lib/ai/enrich.ts`、`lib/ai/classify-items.ts`）。
  - prompt 要求醬料寫醬名、不拆成原料，所以「沙拉醬」「莎莎醬」會以完整名稱出現在調料裡。
- **詳細頁**：server component（`app/(app)/dishes/[id]/page.tsx`），用 `ItemSection` 顯示「食材」「調料」兩區。評分用 client 元件加 `useOptimistic` 立即儲存（`rating-picker.tsx`）。
- **元件**：已有 base-ui 的 `Drawer`、`AlertDialog`，以及四個清單共用的 `IngredientInput`。

## Goals / Non-Goals

**Goals:**
- 醬料是調料中的一項：連結承接被取代那一項的位置（必備或可加），移除時還原，畫面上同一樣東西只出現一次。
- 資料一致性由資料庫保證：版本一定屬於連結的那份醬料、每份醬料一定有預設版本、跨家庭連結被拒絕。
- 多步驟的寫入在單一交易中完成：連結＋移除文字、取消連結＋還原文字、建立醬料＋第一個版本＋連結、複製版本＋改連、刪版本＋改連、刪醬料＋還原文字。
- 在詳細頁上切換版本只需要兩次點擊，不必離開頁面。

**Non-Goals:**
- 不做醬料的獨立頁面、照片、份量，也不做醬料引用醬料。
- 不讓醬料出現在推薦、用餐紀錄或菜單列表中。這些地方只讀 `dishes`，不受影響；搜尋也只比對調料文字，不比對連結的醬料名稱。
- 不偵測使用者手動改過哪些項目。

## Decisions

### 1. 資料表

```
sauces
  id                  uuid pk
  household_id        uuid  -> households (cascade)
  name                text  not null, check (btrim(name) <> '')
  default_version_id  uuid  not null -> sauce_versions(id)  deferrable initially deferred
  created_at, updated_at
  unique (household_id, lower(btrim(name)))

sauce_versions
  id                    uuid pk
  sauce_id              uuid -> sauces (cascade)
  label                 text  not null
  ingredients           text[] not null default '{}'
  optional_ingredients  text[] not null default '{}'
  seasonings            text[] not null default '{}'
  optional_seasonings   text[] not null default '{}'
  notes                 text   null
  created_at
  unique (sauce_id, label)
  unique (id, sauce_id)            -- 給 dish_sauces 的複合外鍵用

dish_sauces
  dish_id     uuid -> dishes (cascade)
  sauce_id    uuid -> sauces (cascade)
  version_id  uuid
  required    boolean not null     -- 在這道菜中是必備還是可加調料
  item_name   text    not null     -- 類別：這道菜需要的調料（例如沙拉醬）；與醬料同名表示就是醬料本身
  created_at                       -- 決定顯示順序
  primary key (dish_id, sauce_id)
  foreign key (version_id, sauce_id) -> sauce_versions (id, sauce_id)
```

- **連結存「醬料＋版本」兩欄**，用複合外鍵 `(version_id, sauce_id)` 保證版本屬於那份醬料；`primary key (dish_id, sauce_id)` 保證同一道菜不重複連同一份醬料。
  - 替代方案：只存 `version_id`，醬料由版本推得。這樣「不重複連同一份醬料」要靠 trigger 檢查，不如多存一欄加約束直接。
- **連結就是一項調料**。`required` 決定它出現在必備還是可加調料。`item_name` 是類別：顯示「沙拉醬 → 和風醬」時是箭頭左邊，移除連結時用來還原文字。
- **最多兩層**：類別只是連結上的一段文字，不是醬料；醬料不會再屬於另一份醬料。同一類的不同醬料（和風醬 A、和風醬 B）以醬料名稱區分，同一份醬料的不同做法用版本區分。
  - 替代方案：不移除調料文字，只在畫面上把同名文字藏起來。這樣資料裡有看不到的項目，而且名稱不同（沙拉醬對和風醬）時無法判斷要藏哪一項。
- **預設版本**：`sauces.default_version_id` 與 `sauce_versions.sauce_id` 互相參照，所以外鍵設為 deferrable，在建立醬料的交易結束時才檢查。預設版本存在 `sauces` 上，而不是用 `sauce_versions.is_default`，因為「只能有一個預設」由欄位本身就能保證。
- **版本的內容**：沿用菜的四個清單與 `splitDishItems` 去重，顯示和輸入都用同樣的 `ItemSection`、`IngredientInput`。
- **刪除**：醬料與版本是硬刪除，因為刪除是使用者明確的動作，而且醬料不出現在用餐紀錄中。菜是軟刪除，所以軟刪除的菜的 `dish_sauces` 會保留，菜還原後連結還在。

### 2. RLS

```
sauces          for all  using/check is_household_member(household_id)
sauce_versions  for all  using/check exists(sauce s where s.id = sauce_id and member(s.household_id))
dish_sauces     for all  using exists(dish d where d.id = dish_id and member(d.household_id))
                         check 同上 and exists(sauce s where s.id = sauce_id
                                              and s.household_id = d.household_id)
```

與 `meal_dishes` 相同的寫法：讀寫限制在自己家庭，且菜與醬料必須是同一個家庭。

### 3. 多步驟寫入用資料庫函式

以下操作需要同時改 `dish_sauces` 與 `dishes` 的調料文字，或建立多筆資料，所以做成 `security invoker` 的 SQL 函式，RLS 照常套用，由 server action 用 `rpc` 呼叫：

| 函式 | 做的事 |
|---|---|
| `link_sauce(dish_id, sauce_id, replace_item, required)` | 用預設版本建立連結。`replace_item` 不為 null 時，從 `seasonings` 或 `optional_seasonings` 移除該文字，並以它所在的清單決定 `required`、記為 `item_name`；為 null 時用傳入的 `required`，`item_name` 為醬料名稱 |
| `unlink_sauce(dish_id, sauce_id)` | 刪除連結，把 `item_name` 加回 `required` 對應的調料清單（已有同名項目時不重複加） |
| `create_sauce(dish_id, name, lists, replace_item, required)` | 建醬料，以 `lists` 建「通用版」並設為預設，再用 `link_sauce` 的邏輯連結，回傳醬料 id；同名醬料已存在時回傳錯誤碼 |
| `create_sauce_version(dish_id, source_version_id, label)` | 複製來源版本為新版本，把這道菜改連到新版本，回傳新版本 id |
| `delete_sauce_version(version_id)` | 拒絕刪除預設版本；把連到它的連結改為預設版本，刪除版本，回傳改連的菜數（只計未刪除的菜） |
| `delete_sauce(sauce_id)` | 對每個連結執行 `unlink_sauce` 的還原，再刪除醬料（版本跟著刪除） |
| `rename_sauce(sauce_id, name)` | 改醬料名稱，並把 `item_name` 等於舊名稱的連結一起改為新名稱（同名的連結就是醬料本身，應跟著改名；有類別的連結不變） |

其他單一寫入直接用 supabase client 加 RLS 處理：換版本、換成其他醬料、切換必備／可加、編輯版本、設預設。

- **換成其他醬料**：`update dish_sauces set sauce_id, version_id`，`required` 與 `item_name` 不變。如果這道菜已經連了目標醬料，回傳錯誤「這道菜已經有這份醬料」。
- **還有幾道菜在用**：刪醬料前的「還有 N 道菜在用」，由 `dish_sauces join dishes where deleted_at is null` 計算。

替代方案：在 server action 中依序呼叫多次 supabase。中途失敗會留下「文字被移除但沒有連結」或「沒有版本的醬料」這類不一致的資料，而且 deferrable 外鍵要在同一個交易中才有意義，所以選擇資料庫函式。

### 4. AI 產生通用版

- **沿用 `dish-seasonings` 的兩階段流程**：
  - 新增 `sauceSystemPrompt`：只依醬料名稱，列出一般家庭常見做法的項目並分必備或可加，繁體中文、只寫名稱不寫份量。
  - 文字模型的 schema 與草稿解析沿用 `parseEnrichment` 的 `required_items` / `optional_items`，種類由 Jev 判斷（`classifyRequest` 與 `applyKinds`），得到四個清單。
  - 角色、份量、營養等欄位對醬料沒有意義：醬料的 schema 只保留兩個項目清單，解析時只取這兩個欄位。
- **建立的順序**：server action 先跑 AI，再呼叫 `create_sauce`，這樣 AI 呼叫不會佔住資料庫交易。
- **AI 失敗時**：任一階段失敗（各自重試一次後），以空的四個清單建立，回傳 `aiFailed: true`，讓介面提示手動填寫。
- **mock**：依名稱產生固定的四個清單，例如「黑胡椒汁」產生必備食材「黑胡椒粒、洋蔥」、必備調料「醬油、奶油」。名稱含 `[fail]` 時丟錯，供端對端測試。
- **版本名稱永遠不送給 AI**。新增版本只走 `create_sauce_version` 的複製。

### 5. 顯示

- **標籤**：純函式 `sauceLabel(item_name, sauce_name, version_label)`：
  - `item_name`（類別）與醬料名稱不同時，前面加 `item_name → `；箭頭表示「這道菜需要的調料 → 實際使用的醬料」。
  - 版本名稱不是「通用版」時，後面加 ` · version_label`。
  - 例如：`沙拉醬 → 和風醬 · 我家版`、`莎莎醬`、`辣醬 → 是拉差醬`。

  「通用版」是固定字串，與 AI 建立第一個版本時用的名稱是同一個常數。
- **調料區**：`ItemSection` 接受額外的醬料項目，醬料依 `required` 排在必備或「可加：」那一行的文字項目後面。每個醬料是可點擊的 chip（帶展開圖示），文字項目維持純文字。
- **醬料內容**：調料區下方，每份連結的醬料列出標籤與目前版本的四個清單和備註，用較小的字。最後是「加入醬料」按鈕。
- **編輯頁**：調料輸入下方以唯讀 chip 列出連結的醬料，並註明「在菜的頁面管理」。表單送出的四個清單不包含醬料。

### 6. 醬料選單（drawer）

```
SauceDrawer（client，底部滑出）
  主畫面   版本清單（預設標記、點一下就切換）
           必備 / 可加 切換
           + 新增版本 / 編輯此版本 / 設為預設
           換成其他醬料：家庭中其他醬料
           改名 / 移除連結 / 刪除醬料（AlertDialog）
  加入醬料 步驟 1：選擇家庭中的醬料，或輸入新名稱（同名時改為「選用這份」）
           步驟 2：取代哪一項調料（列出這道菜的必備與可加調料文字，預先選同名的項目）
                   或「不取代」並選必備 / 可加
  子畫面   新增版本：版本名稱 + 從哪個版本複製（預設為目前版本）
           編輯版本：版本名稱、四個清單（IngredientInput）、備註
```

- **子畫面**：在同一個 drawer 內切換，不另開 dialog，避免手機上疊兩層。
- **立即儲存**：點版本、換醬料、切換必備或可加，都比照評分用 `useOptimistic` 立即更新選單內的狀態，呼叫 server action 後 `refresh()` 重新取得頁面；失敗時 toast 錯誤並還原。
- **醬料清單**：「加入醬料」與「換成其他醬料」使用同一個醬料清單元件，只列這道菜還沒連的醬料，依名稱排序。
- **資料取得**：版本與醬料清單在打開詳細頁時一併由伺服器取得（醬料數量很少），打開 drawer 不需要再等資料。
- **server actions**：所有醬料相關的 action 放在 `app/(app)/dishes/[id]/sauce-actions.ts`，輸入以 zod 驗證（名稱 trim、1～40 字；四個清單沿用菜的 tag schema），並經 `getSession()` 確認已登入。

### 7. AI 重新判斷與醬料連結

- **按下重新判斷時**：編輯頁按「AI 重新判斷」，這道菜有醬料連結時，先以 `AlertDialog` 列出所有連結的標籤（`sauceLabel`），說明儲存後會移除。取消時不呼叫 AI。
- **確認後**：表單記住 `clearSauces = true`，並把唯讀的醬料 chip 標示為「儲存後移除」。
- **儲存時**：`updateDish` 收到 `clearSauces` 時，先更新菜的欄位，再刪除這道菜所有的 `dish_sauces`，**不還原文字**，因為 AI 的結果就是新的調料清單。
  - 如果刪除連結失敗，回傳錯誤並提示重試；菜的欄位已更新，重試只會再刪一次連結。
  - 替代方案：做成資料庫函式。為了一個重試即可修正的少見情況，多一個函式不划算。
- **沒有儲存就離開**：不送出，連結維持不變。
- **送給 AI 的輸入**：不包含醬料，因為重新判斷就是當成一道全新的菜。

## Risks / Trade-offs

- [AI 產生的通用版不合口味] → 它只是起點，使用者複製出自己的版本後修改；通用版本身也能編輯。
- [醬料只能從菜裡建立，找不到某份沒有菜在用的醬料] → 沒有菜在用的醬料仍會出現在任何菜的「加入醬料」清單中。
- [同名醬料因空白或大小寫不同而重複] → 唯一約束使用 `lower(btrim(name))`，介面在輸入時就提示已有同名醬料。
- [手動在編輯頁又加了與醬料同名的調料文字，畫面出現兩次] → 這是使用者自己的輸入，不自動處理；編輯頁有顯示連結的醬料，降低發生機會。
- [刪除醬料會讓多道菜同時失去醬料] → 確認對話框顯示還有幾道菜在用，並把類別名稱還原成調料文字，不會讓菜少一項調料。
- [deferrable 外鍵讓直接 insert 醬料的程式碼比較難寫] → 建立醬料一律走 `create_sauce`，不直接 insert。

## Migration Plan

前置：`dish-seasonings` 已上線並 archive（本 change 修改它新增的需求）。

1. 在本機套用新的 migration（只新增資料表、約束、函式與 RLS，不改既有資料），重新產生 `database.types.ts`，跑完整測試。
2. 在正式環境執行 `supabase db push`。舊版程式不讀這些表，不受影響。
3. push 到 master，由 Vercel 自動部署。

回滾：revert 程式即可，資料表留著不影響舊版。若要完全移除，再加一個 migration，drop 這三個表與函式。移除前會有連結的 `item_name` 沒有還原成文字，需要時先對每個連結執行 `unlink_sauce`。
