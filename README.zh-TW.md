# 今晚吃什麼

[English](README.md) · [操作畫面](README.md#one-dinner-two-accounts) · [模型實驗與菜單維護](docs/ai-notes.zh-TW.md) · [功能規格](openspec/specs/)

家人各有帳號，共用一份菜單。每天從做過的菜裡挑一到四道，參考偏好、上次吃的日期、蛋白質與蔬菜份量，還會提醒哪些菜需要輪流用同一個鍋子。

## 第一次使用

1. 用 email 註冊，自訂至少八個字元的密碼，註冊後直接登入，無需收信。舊帳號仍可登入，若還在使用舊版預設密碼，請到「設定」更新。
2. 第一位成員建立家庭，從「設定」複製邀請碼。其他家人各自註冊，再選「用邀請碼加入」。每個帳號只能加入一個家庭。
3. 點「新增」輸入菜名，或一次匯入多道菜。可以手動設定份量和做法，也可以請 AI 補齊，再自行確認。
4. 到「今晚」選擇道數。點「換」只替換其中一道，點「就吃這組」把整餐存到共用紀錄。
5. 下次推薦會參考最近的紀錄。偶爾外食也可以記下來。

## 本機開發

需求：Node.js 24、Docker（Supabase 本機環境用）。

```bash
npm ci
npx supabase start          # 啟動本機 Supabase（第一次會下載映像檔）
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

請先用本機 Supabase 並設定 `AI_MOCK=1`。這樣就可以在沒有 OpenRouter 金鑰的情況下開發及測試。

## 測試

資料庫和瀏覽器測試會建立帳號與測試資料，請確認環境變數指向本機 Supabase。

```bash
npx playwright install chromium
npm test               # Vitest 單元測試（推薦演算法、解析等）
npm run test:db        # RLS 權限測試（需要本機 Supabase）
npm run test:e2e       # Playwright 端對端測試（需要本機 Supabase，AI 自動使用假資料）
npm run typecheck
npm run lint
npm run build
```
