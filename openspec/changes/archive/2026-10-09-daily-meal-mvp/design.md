# Design

## Context

這是全新的 repo，還沒有任何程式碼。動機與範圍見 proposal.md，行為需求見 `specs/`。已經確定的外部限制：

- 前端使用 React，以 PWA 形式同時支援 web 與 mobile。
- 部署在 Vercel，資料庫、登入與檔案都用 Supabase。
- LLM 與生圖都透過 OpenRouter。
- 只有兩位使用者，資料量很小（菜大約數百道以內，每天一筆紀錄）。

## Goals / Non-Goals

**Goals:**
- 用最少的服務與程式碼支撐 specs，讓兩個人能在幾週內開始每天使用。
- 資料安全靠資料庫層的權限規則（RLS），不依賴前端判斷。
- AI 呼叫都經過伺服器，金鑰不進瀏覽器；使用的模型可以透過設定替換，不需要改程式。

**Non-Goals:**
- 離線編輯與同步衝突處理（只要求能安裝，不要求離線）。
- 即時同步：另一位成員的變更在重新整理或切換頁面後看到即可。
- 多家庭的規模化、管理後台、計費。

## Decisions

### 1. Next.js（App Router）+ TypeScript，部署在 Vercel
React 生態中與 Vercel 整合最好；Server Actions 與 Route Handlers 可以直接放 AI 呼叫和需要金鑰的邏輯，不必另外架後端。
- 替代方案：Vite SPA 加上獨立的 serverless functions。少了 SSR 和 server actions，需要自己串接驗證，比較麻煩。

### 2. UI：Tailwind CSS + shadcn/ui
元件可以直接複製進專案、好改，行動版元件（Drawer、Sheet）也齊全。

### 3. Supabase 存取：`@supabase/ssr`，以使用者的 session 存取
伺服器端與瀏覽器端都使用登入者的 session 建立 Supabase client，讓 RLS 自然生效。只有背景生圖寫入 Storage 時，在伺服器端使用 service role key，且寫入前 MUST 先以使用者 session 驗證該菜屬於該家庭。
- 替代方案：全部用 service role 再自己檢查權限。權限漏洞的風險高，不採用。

### 4. 登入：Supabase Auth 的 email + 密碼，預設密碼 `123456`
資料不敏感、只有一兩位成員，所以採用最簡單的方式：註冊時只填 email，密碼欄預先填入 `123456`；註冊由伺服器以 service role 呼叫 `auth.admin.createUser({ email_confirm: true })` 建立已驗證的帳號，再以密碼登入，因此不依賴 Supabase 的 Confirm email 設定，也不會用到寄信額度；設定頁可以用 `updateUser({ password })` 修改密碼。整個流程都在 app 內完成，也就避開了 iOS PWA 開信件連結會跳到 Safari 的問題。
- Supabase 的密碼最短長度維持預設的 6 碼，`123456` 符合要求；不開啟密碼強度與外洩密碼檢查。
- 替代方案：magic link 或 email OTP。需要收信，在 PWA 中體驗較差，使用者已明確不需要。

### 5. 資料模型（Postgres）

```
households        (id, name, invite_code unique, created_at)
household_members (household_id, user_id unique, joined_at)
                  -- user_id unique：一個人只屬於一個家庭（MVP）
dishes            (id, household_id, name, category, methods text[],
                   ingredients text[], nutrition jsonb null,
                   rating, image_path null, image_source null,
                   image_status, deleted_at null, created_at, updated_at)
                   -- category: staple|main|veg|soup|other
                   -- rating:   love|ok|never|unrated
                   -- image_source: ai|photo
                   -- image_status: none|pending|ready|failed
custom_methods    (household_id, name)  -- 自訂烹飪方式
meals             (id, household_id, date, kind, eat_out_note null,
                   rating_prompt_dismissed bool)
                   -- kind: cooked|eat_out；unique(household_id, date)
meal_dishes       (meal_id, dish_id, dish_name_snapshot, note null)
```

- 分類、評分在資料庫存英文代碼，介面顯示中文，之後改中文用語不需要遷移資料。
- 刪除菜採軟刪除（`deleted_at`），並在 `meal_dishes` 存一份菜名快照，滿足「刪除後歷史仍保留菜名」。
- 「上次吃」不另外存欄位，以 `max(meals.date)`（kind = cooked）即時查詢，避免刪改紀錄後資料不一致。資料量小，效能不是問題；必要時再加 view。
- 每道菜的備註存在 `meal_dishes.note`，菜的頁面依日期列出。
- 所有家庭資料表都開 RLS：`household_id in (select household_id from household_members where user_id = auth.uid())`。
- 加入家庭透過一個 `security definer` 的 Postgres function `join_household(invite_code)` 處理，因為加入前使用者還不是成員，無法通過 RLS。

### 6. AI 補齊：OpenRouter chat completions + JSON Schema 結構化輸出
- 用 OpenRouter 的 OpenAI 相容 API，搭配 `response_format: json_schema`，伺服器端再用 zod 驗證，驗證失敗就降級處理（分類設為 other、丟棄無效欄位）。
- prompt 明確要求繁體中文、分類只能是五個值、烹飪方式優先使用既有清單（含家庭的自訂方式），營養以每人份估算。
- 大量匯入：一次請求最多 50 道菜，伺服器以小批次（例如每批 10 道）平行呼叫，結果回到前端的確認清單；儲存後才建立菜並排入生圖。
- 模型由環境變數 `OPENROUTER_TEXT_MODEL` 指定，預設選便宜快速、中文能力好的模型。
- 替代方案：Vercel AI Gateway。使用者已決定統一走 OpenRouter，不採用。

### 7. AI 生圖：OpenRouter 支援圖片輸出的模型，存入 Supabase Storage
- 由環境變數 `OPENROUTER_IMAGE_MODEL` 指定模型。prompt 以菜名加主要食材組成，固定風格（俯拍、家常、自然光、無文字）。
- 流程：建立菜時 `image_status = pending` → 伺服器在回應後繼續執行生圖（Next.js `after()`）→ 結果存到 Storage 的 `dish-images/{household_id}/{dish_id}.webp` → 更新 `image_path`、`image_status = ready`。失敗時設為 `failed`，介面顯示「重新生成」。
- 大量匯入時逐一排入 `after()`，並限制同時進行的數量（例如 3 個），避免撞到速率限制或函式逾時。
- 前端在 `pending` 狀態下定期輪詢（例如每 5 秒，最多 2 分鐘）。
- Storage bucket 設為 private，以 signed URL 讀取；路徑包含 household_id，Storage policy 依成員身份限制存取。
- 使用者上傳的照片先在瀏覽器壓縮成 WebP（長邊約 1200px）再上傳，避免超過 Vercel 4.5MB 的請求限制，並節省空間。
- 替代方案：用 Vercel Queues 或 Workflow 做持久化的背景工作。兩人用量下 `after()` 加上「失敗可重試」就夠了，不需要額外的基礎設施。

### 8. 推薦演算法：純函式，在伺服器端計算
```
候選菜 = 未刪除 且 rating != never 且 (從未吃過 或 上次吃 > 3 天前)
權重   = rating_w x recency_w
         rating_w : love 3, unrated 1.5, ok 1
         recency_w: min(距今天數, 30) / 30，從未吃過視為 30 天
抽樣   = 依權重加權隨機抽樣（不放回）
組合   = 主菜 1 + 蔬菜 1 + 湯 1（有湯時）
```
- 產生多個候選組合，挑出沒有器具衝突的前 3 組；若不足 3 組，用有衝突的組合補上並標示提示。
- 器具衝突判斷：只考慮會占用的器具（炒鍋、電鍋、烤箱、氣炸鍋）。每道菜只要有一個不占用器具的烹飪方式（例如免開火、燉煮、水煮，或未設定）就視為不衝突；其餘情況以小規模暴力搜尋，判斷能否把每道菜分配到不同的器具。
- 寫成不依賴資料庫的純函式，可以用固定的亂數種子做單元測試。「換這道」用同一套權重，在同分類中排除目前已出現的菜後抽樣。
- 推薦結果不存檔；每次載入首頁重新計算。

### 9. PWA：Next.js 內建的 `app/manifest.ts` 加上最小的 service worker
需求只有可安裝，不要求離線，所以不引入完整的離線快取框架。iOS 需要 `apple-touch-icon` 與 `apple-mobile-web-app-*` meta 標籤。

### 10. 時區
所有「今天」、「幾天前」的計算都以 `Asia/Taipei` 為準，`meals.date` 存 `date` 型別（沒有時區）。

### 11. 測試
- Vitest：推薦與器具衝突的純函式、AI 回應的解析與降級、大量匯入的文字切分。
- RLS：用兩個測試使用者，對本機 Supabase（`supabase start`）跑 SQL 或 client 測試，確認跨家庭存取會被拒絕。
- Playwright：一條主要路徑的冒煙測試（登入 → 匯入 → 首頁推薦 → 就這個 → 歷史），用手機尺寸的 viewport。AI 呼叫在測試中以 mock 取代。

## Risks / Trade-offs

- [AI 補齊的食材或營養不準] → 介面標示為建議值和估計值，儲存前一定經過使用者確認。
- [OpenRouter 上的模型下架或價格變動] → 模型名稱放在環境變數，可隨時更換，不需要改程式。
- [`after()` 背景生圖被中斷或逾時，圖片卡在 pending] → 超過 5 分鐘仍是 pending 時，介面視為失敗並提供重試；`image_status` 讓狀態可以被觀察。
- [預設密碼 `123456` 很弱，知道成員 email 的人就能登入] → 使用者已接受此風險（資料不敏感）；設定頁隨時可改密碼。陌生人自行註冊只會得到自己的空家庭，RLS 保證看不到別人的資料。
- [菜太少時推薦沒有意義] → 首頁引導大量匯入；菜少時放寬「3 天內吃過」的排除條件（某分類沒有候選菜時忽略此條件）。
- [一人一家庭的限制] → MVP 可以接受；資料表已用 `household_members` 關聯，之後要放寬不需要大改。

## Migration Plan

全新專案，沒有既有資料。上線步驟：
1. 建立 Supabase 專案，執行 migrations（資料表、RLS、Storage bucket 與 policy、`join_household` function）。
2. 在 Vercel 設定環境變數：`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY`、`OPENROUTER_API_KEY`、`OPENROUTER_TEXT_MODEL`、`OPENROUTER_IMAGE_MODEL`。
3. Supabase Auth 維持預設的 email + 密碼登入即可（註冊不經過寄信流程）。
4. 部署後由兩位使用者建立和加入家庭，並大量匯入既有的菜。

回滾：Vercel 可以直接回到前一個部署；資料庫 migration 只會新增，MVP 階段不需要回滾腳本。

## Open Questions

- ~~OpenRouter 的預設模型~~：已實測決定。文字用 `google/gemini-2.5-flash-lite`，生圖用 `google/gemini-3.1-flash-lite-image`（理由見 README「模型選擇」）。
