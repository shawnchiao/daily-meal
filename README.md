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
| `OPENROUTER_IMAGE_MODEL` | 生成菜色圖片用的模型（必須支援圖片輸出） |
| `AI_MOCK` | 設為 `1` 時不呼叫 OpenRouter，回傳假資料（測試用） |

沒有 OpenRouter key 時可以設定 `AI_MOCK=1` 來開發。

### 模型選擇

目前預設 `google/gemini-2.5-flash-lite`（補齊欄位）與 `google/gemini-3.1-flash-lite-image`（生圖）。2026-10 實測：補齊每道約 3 秒、不到 NT$0.01；生圖每張約 5 秒、約 NT$1.1、約 0.2 MB。`google/gemini-2.5-flash-image` 對「豚汁」等較少見的菜會只回文字、不出圖，所以沒有採用。2026-10-10 加入角色與份量後再測 9 道菜（涼拌沙拉、紅燒豆腐、滷肉飯、豚汁、白飯、牛肉麵、荷包蛋、番茄白菜蒸蝦滑、蛋花湯）：份量、可當主食、湯與快速補一道的判斷都合理，必備／可加大致正確；偶爾仍會把醬油、八角這類調味列為必備，需要使用者確認時刪掉。模型偶爾回傳無法解析的內容，程式會自動重試一次。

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
