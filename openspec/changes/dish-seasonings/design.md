# Design

## Context

動機見 proposal.md。目前的實作：

- `dishes.ingredients`、`optional_ingredients` 都是 `text[]`。表單用 `IngredientInput` 的 chip 切換必備或可加，詳細頁分成「必備食材」「可加食材」兩區。
- AI 補齊共用 `enrichmentSystemPrompt`（`lib/ai/enrich-prompt.ts`），app 和 `scripts/compare-text-models.mts` 都用它。prompt 同時要求「不含調味料」和「沿用使用者提供的食材」，這兩句互相矛盾。
- 編輯頁的「AI 重新判斷」（`components/dish-form.tsx` 的 `runEnrich`）傳給模型的輸入是「菜名＋`目前食材：…`」。
- 正式環境有 13 道菜，其中 5 道的食材混有調料（滷肉飯、红烧豆腐、蕃茄炒蛋、紅燒肉、滷豆腐）。另外有幾道把蔥、薑、蒜列為必備或可加。

## Goals / Non-Goals

**Goals:**
- 給調料一個正式的欄位，讓模型「把調料放進調料欄位」，而不是「不要列調料」。這種指示比較容易遵守。
- 分界規則只寫在一個地方（prompt），補齊、重新判斷和舊資料整理都用同一份。

**Non-Goals:**
- 不存份量，不建立調料字典或正規化（「醬油」和「生抽」視為不同的項目）。
- 不提供把食材點一下就切換成調料的操作。三種狀態循環不直覺，用拖拉又太重。

## Decisions

### 1. 資料欄位：另開 `seasonings text[]`

```
dishes
  ingredients           text[]   必備食材（不變）
  optional_ingredients  text[]   可加食材（不變）
  seasonings            text[]   調料（新增，not null default '{}'）
```

- 跟 `optional_ingredients` 當初的做法一樣：只新增欄位，舊版程式不受影響，搜尋只要多比對一個陣列。
- 替代方案：把食材改成 `jsonb [{name, kind}]`。這樣可以一次涵蓋三種狀態，但所有讀寫的地方和舊資料都要轉換，換來的好處不多。
- 去重延伸 `splitIngredients`：優先順序是必備 > 可加 > 調料，同名只保留優先順序最高的那個。這對應 spec 的「同一項只保留在食材」。這個函式改名為 `splitDishItems`，回傳三個陣列。

### 2. prompt 的分界規則

把 `enrich-prompt.ts` 原本「兩者都不含調味料…」那一句換成三條規則：

```
seasonings 是調料，要列出這道菜通常會用到的全部調料，只寫名稱、不寫份量：
  - 調味料與醬料（鹽、糖、醬油、米酒、醋、蠔油、豆瓣醬、五香粉、八角…）都是調料。
  - 蔥、薑、蒜、辣椒、紅蔥頭等辛香料也是調料；只有它是這道菜的主角時
    （例如蔥爆牛肉的蔥、蒜苗炒臘肉的蒜苗）才放 ingredients。
  - 決定這道菜口味、少了就不是這道菜的醬（例如莎莎醬炒飯的莎莎醬、
    豚汁的味噌、涼拌沙拉的沙拉醬）放 ingredients，不放 seasonings。
  - 有味道的油（香油、麻油、辣油、花椒油、涼拌淋的橄欖油）是調料；
    是主角時（例如麻油雞的麻油、蔥油拌麵的蔥油）放 ingredients。
  - 水、用來煎炒炸的一般食用油不用列。
```

「沿用目前食材」那一句改成：

```
如果使用者提供了目前的食材與調料，請保留這些項目，但重新分配：
屬於調料的移到 seasonings，其餘判斷為必備或可加；可以補上缺少的食材與調料。
```

- 油依角色判斷，不看名稱：換成一般沙拉油味道也不變的（煎炒炸的介質）不列；味道會變的是調料；換掉就不成立的是主角。這和辛香料、醬料用同一套邏輯。水和一般食用油幾乎每道菜都有，列出來只會讓清單變長，看一眼的價值很低。
- JSON Schema 在 `required` 和 `properties` 加上 `seasonings: string[]`。解析時用 `strings(obj.seasonings, 40)` 讀取，再交給 `splitDishItems` 去重。
- schema 欄位順序改成 `ingredients → seasonings → optional_ingredients`，並在兩者的 description 寫明哪些算、哪些不算。模型依序產生 JSON，先把調料列完，辛香料就比較不會被順手放進可加。實測這個調整對所有模型都有幫助。
- mock 依菜名產生固定的調料（含「湯」的菜是 `["鹽"]`，其他是 `["醬油", "米酒"]`），並保留輸入中的「目前調料」，讓 e2e 測試可以預測結果。

### 3. 兩階段：LLM 列出項目，Jev 分類

只靠 prompt 時，小模型會把辣椒等辛香料放進可加，3.8-flash 才幾乎全對，但要 6–7 秒。改成兩個階段：

```
菜名 --> [文字模型 gemini-3.5-flash-lite]  補齊所有欄位（含必備、調料、可加的初步分類）
                 |
                 v  取出三個清單的所有項目
         [Jev typesafe/jev-1.13]  一次呼叫，每個項目一題 Choice：
             required / optional / seasoning / omit
                 |
                 v
         信心 >= 0.6 用 Jev 的分類；否則保留 LLM 的分類
         omit（水、一般食用油）且信心夠時移除
```

- Jev 是 OpenRouter 上的「System One」決策模型：只從事先定義的選項中選擇，附上機率，不會產生文字。呼叫 `POST /api/alpha/decisions`，同一個 OpenRouter 金鑰，`state` 放菜名與全部項目，`questions` 每個項目一題，各題平行獨立判斷。
- 四個選項的 criteria 就是 prompt 的分界規則（主角例外、提味的油、決定口味的醬、不列的水與食用油），放在 `lib/ai/classify-items.ts`，和組 questions、套用結果的純函式放在一起，方便單元測試。
- 為什麼不直接換 3.8-flash：12 道菜實測，兩階段的正確度接近 3.8-flash（辣椒全部歸到調料，豚汁白蘿蔔這種模稜兩可的由門檻保留 LLM 的判斷），但約 2 秒、每道約 NT$0.035，3.8-flash 是 6–7 秒、約 NT$0.11。Jev 本身約 0.5 秒、每道不到 NT$0.001。
- 為什麼要有門檻：Jev 對模稜兩可的項目（豚汁的白蘿蔔 0.44、麻油雞的老薑 0.55）信心偏低，這時 LLM 有菜的完整上下文，判斷較可靠。0.6 是依實測抓的，寫成常數，之後可以調整。
- Jev 失敗（逾時、HTTP 錯誤、回應少了某題）時直接使用 LLM 的結果，補齊不會因此失敗；缺答案的單題也是沿用 LLM 的分類。Jev 走的是 alpha API，格式可能變動，所以回退是必要的。
- Jev 只能分類 LLM 列出的項目，LLM 漏掉的項目（例如偶爾沒列出蔥油拌麵的「蔥油」）無法補上，需要使用者手動加。
- 模型由環境變數 `OPENROUTER_DECISION_MODEL` 指定；沒設定時跳過 Jev，只用 LLM。mock 模式不呼叫 Jev。

### 4. 重新判斷的輸入

```
紅燒肉
目前食材：豬五花、白蘿蔔、紅蘿蔔、香菇、蒜頭
目前調料：醬油、冰糖、八角
```

- 必備和可加仍然合併列成「目前食材」（跟現在一樣），讓 AI 重新判斷必備或可加。調料另起一行，模型才知道哪些已經是調料。
- 回填表單時多填 `seasonings`，其餘行為不變（名稱、做法、營養不動）。

### 5. 介面

- 表單：在食材下方新增「調料」，用跟食材同樣的 chip 輸入，但沒有必備或可加的切換，點 × 刪除。做法是在 `IngredientInput` 加一個 `toggleable` 選項（調料傳 `false`），不另外寫一個元件。
- 詳細頁：在「可加食材」之後加上 `<section aria-label="調料">`，用一般的文字顏色，以頓號分隔。
- 匯入確認清單：在可加食材後面加一個「調料」文字欄，用法和現有的必備、可加欄位相同（以頓號分隔，blur 時更新）。
- 搜尋：`filterDishes` 比對時把 `seasonings` 一起放進去。

### 6. 舊資料整理：本機腳本，預覽後才寫入

```
npx tsx --env-file=.env.local --env-file=.env.production.local scripts/reclassify-seasonings.mts plan.json          # 預覽
npx tsx --env-file=.env.local --env-file=.env.production.local scripts/reclassify-seasonings.mts plan.json --apply  # 寫入
```

- 讀取所有未刪除的菜，每道用「菜名＋目前食材＋目前調料」呼叫補齊，再經過 Jev 分類。prompt、schema、解析與分類都跟 app 共用，跟 `compare-text-models.mts` 用同樣的方式直接呼叫 OpenRouter。
- 預覽時每道菜印出前後差異（必備、可加、調料三行），並把結果存成計畫檔。加上 `--apply` 時不再呼叫 AI，而是照計畫檔寫入，確保寫入的就是預覽看到的內容；而且只更新這三個欄位，條件是 `id` 相同且 `updated_at` 跟讀取時一致。中間被人改過的菜會略過並列出來。
- 用 service role 連線（`SUPABASE_SERVICE_ROLE_KEY`）。這個腳本只在維護者的電腦上執行，不會出現在 app 裡。
- 替代方案：請使用者在每道菜的編輯頁按「AI 重新判斷」。spec 允許這樣做，但 13 道菜要一道一道點，而且容易漏掉。腳本跑一次、看一次預覽就完成了。

## Risks / Trade-offs

- [分類仍有錯，例如辛香料放在食材，或把莎莎醬移到調料] → Jev 負責分類，LLM 的判斷作為低信心時的回退；用 `compare-text-models.mts` 測試涵蓋各種邊界的菜，必要時調整 criteria 或門檻；整理腳本在預覽時也能人工檢查。
- [Jev 的 alpha API 變動或停止服務] → 失敗時自動回退到 LLM 的分類；移除 `OPENROUTER_DECISION_MODEL` 即可完全停用。
- [Jev 會把一些「必備」改成「可加」（例如豚汁的紅蘿蔔、牛蒡）] → 這些本來就模稜兩可，使用者可以點一下切換；這類調整不影響推薦。
- [「完整」的程度因菜而異，模型可能列出不常用的調料] → 調料只用來顯示和搜尋，不影響推薦，多一兩項的代價很低；使用者可以在表單刪掉。
- [整理腳本覆寫了使用者手動調整過的食材分類] → 預覽時逐道確認；寫入前比對 `updated_at`，略過中間被改過的菜。
- [同名去重把使用者刻意放在調料的項目搬回食材] → 這只會在同一項同時出現在兩邊時發生，本身就是不一致的資料。

## Migration Plan

1. 新增 migration（`seasonings` 欄位）。在本機執行 `supabase db reset` 並跑測試。
2. 在 Vercel Production 把 `OPENROUTER_TEXT_MODEL` 改為 `google/gemini-3.5-flash-lite`，新增 `OPENROUTER_DECISION_MODEL=typesafe/jev-1.13`。在正式環境執行 `supabase db push`。這次只新增欄位，舊版網站可以繼續運作。
3. push 到 master，由 Vercel 部署新版程式。
4. 在本機對正式環境執行整理腳本，先預覽確認，再加上 `--apply` 寫入。

回滾：程式直接 revert 即可；欄位可以保留，不影響舊版。計畫檔保留了每道菜整理前的三個欄位，必要時可以據此還原。
