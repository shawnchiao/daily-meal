# 今晚吃什麼

[English](README.md) · [免登入案例](https://shawnchiao.netlify.app/daily-meal) · [操作畫面](README.md#one-dinner-two-accounts) · [模型實驗與菜單維護](docs/ai-notes.zh-TW.md) · [功能規格](openspec/specs/)

家人各有帳號，共用一份菜單。每天從做過的菜裡挑一到四道，參考偏好、上次吃的日期、蛋白質與蔬菜份量，還會提醒哪些菜需要輪流用同一個鍋子。

## 選擇使用方式

- 想先看功能，可以直接看上方的圖文案例，無須註冊。
- 想試跑程式，可依照[本機開發](#本機開發)啟動自己的 Supabase。GitHub 提供程式碼、資料庫結構和示範圖片，不會附帶作者的正式資料、帳號或管理金鑰。
- 想讓自己的家人長期使用，請[部署自己的版本](#部署自己的版本)。家人可以透過邀請碼共用菜單。不同 Supabase 專案的帳號、資料和照片各自獨立。

## 第一次使用

1. 用 email 註冊，自訂至少八個字元的密碼，註冊後直接登入，無需收信。舊帳號仍可登入，若還在使用舊版預設密碼，請到「設定」更新。
2. 第一位成員建立家庭，從「設定」複製邀請碼。其他家人各自註冊，再選「用邀請碼加入」。每個帳號只能加入一個家庭。
3. 點「新增」輸入菜名，或一次匯入多道菜。可以手動設定份量和做法，也可以請 AI 補齊，再自行確認。
4. 到「今晚」選擇道數。點「換」只替換其中一道，點「就吃這組」把整餐存到共用紀錄。
5. 下次推薦會參考最近的紀錄。偶爾外食也可以記下來。

## 本機開發

建議使用 Node.js 24.14 或更新版本。啟動 Docker，在未設定其他專案環境變數的終端機，從新下載的專案目錄執行下列指令。

```sh
npm ci
npm run setup:local
npm run dev
```

開啟 [localhost:3000](http://localhost:3000)，用測試信箱註冊並建立家庭。第一次啟動會下載 Docker 映像檔。[設定腳本](scripts/setup-local.mjs)會啟動[本機 Supabase](https://supabase.com/docs/guides/local-development)、確認網址指向本機、建立 Git 忽略的 `.env.local`，並開啟模擬 AI。既有檔案不會被覆寫。

使用完畢可執行 `npx supabase stop`。下次以 `npx supabase start` 和 `npm run dev` 重新啟動。

### 手動設定與選用的 AI 功能

也可以手動執行 `npx supabase start`。若沒有 `.env.local`，將 [.env.example](.env.example) 複製成 `.env.local`，再用 `npx supabase status` 取得本機的設定值。輸出含有金鑰，請勿公開。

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

預設 `AI_MOCK=1` 可免金鑰開發。要使用真實 AI，請填入自己的 OpenRouter 金鑰、確認模型名稱，並設定 `AI_MOCK=0`。模型呼叫可能產生費用，晚餐推薦演算法本身不需要 AI。

## 部署自己的版本

1. 建立全新的 Supabase 專案以及自己的網站代管專案。執行 `npm ci`、`npx supabase login`，再用 `npx supabase link --project-ref YOUR_PROJECT_REF` 連到自己的專案。
2. 用 `npx supabase db push --linked --dry-run` 預覽[資料庫變更](supabase/migrations/)。確認目標是新建的空專案後，再執行 `npx supabase db push --linked`。詳見[官方部署說明](https://supabase.com/docs/guides/deployment/database-migrations)。
3. 在自己的[代管環境](https://vercel.com/docs/environment-variables)填入上表前三個變數，使用自己雲端專案的網址和金鑰。先設定 `AI_MOCK=1`。管理金鑰只限伺服器使用，不要提交到 Git。預覽與測試使用獨立的資料庫。
4. 部署後自行註冊、建立家庭，再邀請家人。**資料存在哪裡取決於網站連到哪個 Supabase 專案。** 即使網址不同，只要選用同一個專案，網站就會共用後端。帳號和邀請碼只在該專案內有效。

目前註冊會直接建立帳號，沒有驗證信箱。能開啟未設存取限制的網站就能註冊，對外開放前請評估註冊限制、信箱驗證、濫用防護及 AI 費用。已登入的使用者可在「設定」修改自己的密碼。若需要忘記密碼功能，請為自己的專案設定 [Supabase 帳號復原流程](https://supabase.com/docs/guides/auth/passwords)。執行這個 App 不需要額外安裝管理員工具。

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
