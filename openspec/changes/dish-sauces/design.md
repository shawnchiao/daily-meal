# Design

## Context

動機見 proposal.md，行為見 specs/dish-sauces/spec.md。目前的實作：

- 所有資料表都以 `household_id` 加上 `public.is_household_member()` 的 RLS 限制在家庭內，子表（`meal_dishes`）透過 `exists` 檢查父表的家庭，並在 `with check` 確認兩端屬於同一家庭（`supabase/migrations/20261009000000_init.sql`）。
- 菜是軟刪除（`dishes.deleted_at`），用餐紀錄等子資料保留。
- 菜的詳細頁是 server component（`app/(app)/dishes/[id]/page.tsx`），評分用 client 元件加 `useOptimistic` 立即儲存（`rating-picker.tsx`），模式可以直接沿用。
- 已有 base-ui 的 `Drawer`（`components/ui/drawer.tsx`）與 `AlertDialog`。
- AI 呼叫集中在 `lib/ai/openrouter.ts` 的 `chatJson`（strict JSON Schema），有 `AI_MOCK` 模式供端對端測試。
- 本 change 依賴 `dish-seasonings`：版本的調料沿用它的調料定義與輸入元件。

## Goals / Non-Goals

**Goals:**
- 醬料與版本的資料一致性由資料庫保證：版本一定屬於連結的那份醬料、每份醬料一定有預設版本、跨家庭連結被拒絕。
- 多步驟的寫入（建立醬料＋第一個版本＋連結、複製版本＋改連、刪版本＋改連）在單一交易中完成。
- 在詳細頁上切換版本只需要兩次點擊，且不必離開頁面。

**Non-Goals:**
- 不做醬料的獨立頁面、照片、份量、醬料引用醬料。
- 不讓醬料出現在推薦、用餐紀錄或菜單列表中；這些地方只讀 `dishes`，不受影響。

## Decisions

### 1. 資料表

```
sauces
  id                  uuid pk
  household_id        uuid  -> households (cascade)
  name                text  not null, check (btrim(name) <> '')
  default_version_id  uuid  -> sauce_versions(id)  deferrable initially deferred
  created_at, updated_at
  unique (household_id, lower(btrim(name)))

sauce_versions
  id           uuid pk
  sauce_id     uuid -> sauces (cascade)
  label        text  not null
  ingredients  text[] default '{}'
  seasonings   text[] default '{}'
  notes        text   null
  created_at
  unique (sauce_id, label)
  unique (id, sauce_id)            -- 給 dish_sauces 的複合外鍵用

dish_sauces
  dish_id     uuid -> dishes (cascade)
  sauce_id    uuid -> sauces (cascade)
  version_id  uuid
  created_at                       -- 決定詳細頁的顯示順序
  primary key (dish_id, sauce_id)
  foreign key (version_id, sauce_id) -> sauce_versions (id, sauce_id)
```

- 菜連到「醬料＋版本」兩欄，並用複合外鍵 `(version_id, sauce_id)` 保證版本屬於那份醬料；`primary key (dish_id, sauce_id)` 保證同一道菜不重複連同一份醬料。
  - 替代方案：只存 `version_id`，醬料由版本推得。這樣「同一道菜不重複連同一份醬料」就要靠 trigger 檢查，不如多存一欄加約束直接。
- `sauces.default_version_id` 與 `sauce_versions.sauce_id` 互相參照，所以外鍵設為 deferrable，在建立醬料的交易結束時才檢查；另外加 `not null`，確保每份醬料都有預設版本。
- 預設版本存在 `sauces` 上，而不是 `sauce_versions.is_default`：只能有一個預設由欄位本身保證，不需要 partial unique index。
- 醬料與版本是硬刪除。刪除是使用者明確的動作，而且醬料不出現在用餐紀錄中，不需要保留歷史。菜是軟刪除，所以軟刪除的菜的 `dish_sauces` 會保留，菜還原後連結還在。
- 版本的食材與調料沿用菜的格式（`text[]`、只存名稱），食材不分必備／可加，因為醬料的食材本來就少，分兩種沒有幫助。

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

以下操作需要多個寫入同時成功，做成 `security invoker` 的 SQL 函式（RLS 照常套用），由 server action 用 `rpc` 呼叫：

| 函式 | 做的事 |
|---|---|
| `create_sauce(dish_id, name, ingredients, seasonings)` | 建醬料、建「通用版」並設為預設、連到這道菜，回傳醬料 id |
| `create_sauce_version(dish_id, source_version_id, label)` | 複製來源版本為新版本，把這道菜改連到新版本，回傳新版本 id |
| `delete_sauce_version(version_id)` | 拒絕刪除預設版本；把連到它的 `dish_sauces` 改為預設版本，刪除版本，回傳改連的菜數（只計未刪除的菜） |

其他單一寫入（換版本、換醬料、移除、改名、編輯版本、設預設、刪醬料）直接用 supabase client 加 RLS 處理。

- 「換成其他醬料」是刪除舊連結後加上新連結，用 `update dish_sauces set sauce_id, version_id` 一句完成；如果這道菜已經連了目標醬料，回傳錯誤提示「這道菜已經有這份醬料」。
- 刪醬料前的「還有 N 道菜在用」由查詢 `dish_sauces join dishes where deleted_at is null` 計算。

替代方案：在 server action 中依序呼叫多次 supabase。中途失敗會留下沒有版本的醬料或連到錯誤版本的菜，而且 deferrable 外鍵需要在同一個交易中才有意義，所以選擇資料庫函式。

### 4. AI 產生通用版

新增 `lib/ai/sauce.ts`，結構比照 `lib/ai/enrich.ts`：

- 輸入只有醬料名稱。prompt 要求產生「一般家庭常見做法」的食材與調料，繁體中文、只寫名稱不寫份量，且調料的定義與 `dish-seasonings` 的 prompt 一致。
- JSON Schema：`{ ingredients: string[], seasonings: string[] }`；解析沿用 `uniqueTags` 與長度限制，無法解析時重試一次。
- server action 先呼叫 AI，再呼叫 `create_sauce`；AI 失敗時用空陣列建立，回傳 `aiFailed: true` 讓介面提示手動填寫。這樣 AI 呼叫不會長時間佔住資料庫交易。
- mock 模式依名稱產生固定內容（例如「黑胡椒汁」→ 食材「黑胡椒粒、洋蔥」、調料「醬油、奶油」），名稱含 `[fail]` 時丟錯，供端對端測試。
- 版本名稱永遠不送給 AI；新增版本只走 `create_sauce_version` 的複製。

### 5. 詳細頁的醬料區塊與選單

```
詳細頁（server）
  醬料區塊：getDishSauces(dish) -> [{ sauce, version, versions[] }]
    每份醬料一列：[ 黑胡椒汁・我家版  v ]
                  食材 … / 調料 … / 備註 …
    [ + 加入醬料 ]
        |
        v
SauceDrawer（client，底部滑出）
  主畫面   版本清單（預設標記、點一下就切換）
           + 新增版本 / 編輯此版本 / 設為預設
           換成其他醬料：家庭中其他醬料
           改名 / 移除醬料 / 刪除醬料（AlertDialog）
  子畫面   新增醬料：名稱輸入，輸入時比對家庭中已有的醬料，同名時改為「選用這份」
           新增版本：版本名稱 + 從哪個版本複製（預設為目前版本）
           編輯版本：版本名稱、食材 chip、調料 chip、備註
```

- 子畫面在同一個 drawer 內切換，不另開 dialog，避免手機上疊兩層。
- 點版本、換醬料、移除都比照評分：`useOptimistic` 立即更新選單內的狀態，呼叫 server action 後 `refresh()` 重新取得頁面；失敗時 toast 錯誤並還原。
- 「加入醬料」與「換成其他醬料」使用同一個醬料清單元件，清單只列這道菜還沒連的醬料，並依名稱排序。
- 選單中的版本與醬料清單在打開詳細頁時一併由伺服器取得（醬料數量很少），打開 drawer 不需要再等資料。
- 所有醬料相關的 server action 放在 `app/(app)/dishes/[id]/sauce-actions.ts`，輸入以 zod 驗證（名稱 trim、1～40 字；食材與調料沿用菜的 tag schema），並經 `getSession()` 確認已登入。

## Risks / Trade-offs

- [AI 產生的通用版不合口味] → 它只是起點，使用者複製出自己的版本後修改；通用版本身也能編輯。
- [醬料只能從菜裡建立，找不到某份沒有菜在用的醬料] → 沒有菜在用的醬料仍會出現在任何菜的「加入醬料」清單中。
- [同名醬料因空白或大小寫不同而重複] → 唯一約束使用 `lower(btrim(name))`，介面在輸入時就提示已有同名醬料。
- [刪除醬料會讓多道菜同時失去醬料] → 確認對話框顯示還有幾道菜在用；醬料資料只有家庭成員能刪。
- [deferrable 外鍵讓直接 insert 醬料的程式碼比較難寫] → 建立醬料一律走 `create_sauce`，不直接 insert。

## Migration Plan

1. 本機套用新的 migration（只新增資料表、約束、函式與 RLS，不改既有資料），重新產生 `database.types.ts`，跑完整測試。
2. 正式環境：`supabase db push` 推 migration，舊版程式不讀這些表，不受影響。
3. push 到 master，Vercel 自動部署。

回滾：revert 程式即可；資料表留著不影響舊版。若要完全移除，再加一個 drop 這三個表與函式的 migration。
