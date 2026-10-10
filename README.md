# 今晚吃什麼（daily-meal）

記錄家裡做過的菜、每天吃了什麼，並推薦今晚的晚餐組合。Next.js PWA + Supabase + OpenRouter。

規格與設計見 `openspec/changes/daily-meal-mvp/`。

## 本機開發

需求：Node.js 24、Docker（Supabase 本機環境用）。

```bash
npm install
npx supabase start          # 啟動本機 Supabase（第一次會下載映像檔）
npx supabase db reset       # 套用 migrations
cp .env.example .env.local  # 再填入下方的值
npm run dev                 # http://localhost:3000
```

`.env.local` 的 Supabase 值從 `npx supabase status` 取得：

| 變數 | 來源 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API URL`（本機是 `http://127.0.0.1:54321`） |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon key`（或 `Publishable key`） |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role key`（或 `Secret key`），只在伺服器端使用 |
| `OPENROUTER_API_KEY` | https://openrouter.ai/keys ，只在伺服器端使用 |
| `OPENROUTER_TEXT_MODEL` | AI 補齊欄位用的模型 |
| `OPENROUTER_DECISION_MODEL` | 判斷補齊出來的每一項是食材還是調料的決策模型（Jev），AI 補齊必填 |
| `OPENROUTER_IMAGE_MODEL` | 生成菜色圖片用的模型（必須支援圖片輸出） |
| `AI_MOCK` | 設為 `1` 時不呼叫 OpenRouter，回傳假資料（測試用） |

沒有 OpenRouter key 時可以設定 `AI_MOCK=1` 來開發。

### 模型選擇

目前預設 `google/gemini-3.5-flash-lite`（補齊欄位）、`typesafe/jev-1.13`（食材與調料分類）與 `google/gemini-3.1-flash-lite-image`（生圖）。2026-10 實測：補齊每道約 3 秒、不到 NT$0.01；生圖每張約 5 秒、約 NT$1.1、約 0.2 MB。`google/gemini-2.5-flash-image` 對「豚汁」等較少見的菜會只回文字、不出圖，所以沒有採用。2026-10-10 加入角色與份量後再測 9 道菜（涼拌沙拉、紅燒豆腐、滷肉飯、豚汁、白飯、牛肉麵、荷包蛋、番茄白菜蒸蝦滑、蛋花湯）：份量、可當主食、湯與快速補一道的判斷都合理，必備／可加大致正確；偶爾仍會把醬油、八角這類調味列為必備，需要使用者確認時刪掉。模型偶爾回傳無法解析的內容，程式會自動重試一次。

2026-10-11 加入調料欄位，每一項依「種類（食材／調料）」與「必要性（必備／可加）」兩個維度分類。分工是：文字模型（`gemini-3.5-flash-lite`）列出所有項目並分成必備與可加（需要了解這道菜一般怎麼做），決策模型 Jev（`typesafe/jev-1.13`）對每一項判斷是食材、調料還是不列（`lib/ai/classify-items.ts`），Jev 失敗時重試一次、仍失敗則補齊失敗。試過的做法：只靠 prompt 讓文字模型分四類時，`gemini-2.5-flash-lite`、`gemini-3.5-flash-lite` 常把辣椒、蔥、薑放進食材，或把芹菜放進調料、同一樣東西在必備與可加各寫一次；`gemini-3.8-flash` 幾乎全對但每道要 6–7 秒、約 NT$0.11；只讓 Jev 判斷必要性時會把涼拌沙拉的生菜、豚汁的豬五花判成可加。現在的分工實測 15 道菜：麻油雞的麻油、涼拌沙拉的沙拉醬、豚汁的味噌是必備調料，蔥爆牛肉的蔥、蒜苗炒臘肉的蒜苗是食材，辣椒在調料，沒有水與一般食用油；莎莎醬炒飯 8 次都保留「莎莎醬」（prompt 要求醬料寫醬名、不拆成原料，之前約 1/5 會拆）；每道約 2.5 秒、約 NT$0.035。`openai/gpt-6-luna` 正確度相當、便宜約 3 倍，但生成要 5.7–6.3 秒，所以沒有採用。限制：偶爾仍會把同一樣東西的兩種寫法分別列在必備與可加（例如白胡椒粉、白胡椒）；Jev 只能分類文字模型列出的項目。

醬料的「通用版」（`lib/ai/sauce.ts`）沿用同一套兩階段流程，只換成依醬料名稱列出項目的 prompt。2026-10-11 對黑胡椒汁、莎莎醬、和風醬各跑兩次：內容合理、不含份量，沒有水與一般食用油；醬料裡大多數東西都是用來調味，所以多半歸在調料（例如黑胡椒汁的洋蔥），莎莎醬的番茄、洋蔥則是食材；每份約 2.5 秒。

### 整理既有菜的食材與調料

用 AI 把每道菜的項目重新分配為必備／可加的食材與調料（與編輯頁「AI 重新判斷」相同的方式）。先預覽並存成計畫檔，確認後再照計畫檔寫入；預覽後被修改過的菜會略過。對正式環境執行時，再多讀 `.env.production.local`（後讀的檔案會覆蓋 Supabase 連線設定）：

```bash
npx tsx --env-file=.env.local scripts/reclassify-seasonings.mts plan.json           # 預覽，不寫入
npx tsx --env-file=.env.local scripts/reclassify-seasonings.mts plan.json --apply   # 照 plan.json 寫入
# 正式環境：--env-file=.env.local --env-file=.env.production.local
```

要換模型時可以用下面的腳本比較（與 app 使用相同的 prompt）：

```bash
npx tsx --env-file=.env.local scripts/compare-text-models.mts <模型> [模型...] [--dishes 菜名,菜名]
npx tsx --env-file=.env.local scripts/compare-image-models.mts <輸出資料夾> "魚丸湯,豚汁" <模型> [模型...]
```

## 測試

```bash
npm test               # Vitest 單元測試（推薦演算法、解析等）
npm run test:db        # RLS 權限測試（需要本機 Supabase）
npm run test:e2e       # Playwright 端對端測試（需要本機 Supabase，AI 自動使用假資料）
npm run typecheck
```

## 登入

用 email 註冊，密碼預設為 `123456`，可以在「設定」頁修改。第一個人建立家庭後，把邀請碼給另一個人加入。
