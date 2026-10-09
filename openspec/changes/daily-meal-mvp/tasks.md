# Tasks

## 1. 專案骨架

- [x] 1.1 以 `create-next-app`（TypeScript、App Router、Tailwind、ESLint）建立專案並初始化 shadcn/ui，驗證 `npm run dev` 能開啟首頁、`npm run build` 成功
- [x] 1.2 設定 Vitest 與 Playwright（手機 viewport 360x780），各放一個範例測試，驗證 `npm test` 與 `npx playwright test` 都能通過
- [x] 1.3 安裝 Supabase CLI，執行 `supabase init` 與 `supabase start`，建立 `.env.example` 列出 design 中所有環境變數，驗證本機 Supabase 可以連線
- [x] 1.4 撰寫 README：本機開發步驟、環境變數說明，驗證照著 README 能在乾淨的 clone 上跑起來

## 2. 資料庫與權限

- [x] 2.1 撰寫 migration：`households`、`household_members`、`dishes`、`custom_methods`、`meals`、`meal_dishes`，包含 enum 檢查、`unique(household_id, date)` 與索引，驗證 `supabase db reset` 成功
- [x] 2.2 為所有家庭資料表撰寫 RLS policy，並建立 `security definer` 的 `create_household()` 與 `join_household(invite_code)` function，驗證 RLS 測試：兩個不同家庭的使用者互相讀寫都被拒絕、同家庭成員可以互相看到資料、無效邀請碼回傳錯誤
- [x] 2.3 建立 private Storage bucket `dish-images` 與依 household_id 路徑限制的 policy，驗證跨家庭讀取圖片被拒絕
- [x] 2.4 用 `supabase gen types` 產生 TypeScript 型別，並建立伺服器端與瀏覽器端的 Supabase client 工具，驗證 `tsc --noEmit` 通過

## 3. 登入與家庭（household-access）

- [x] 3.1 實作登入與註冊頁：email + 密碼登入；註冊時密碼欄預先填入 `123456`，關閉 email 驗證後註冊即登入；錯誤時顯示「email 或密碼錯誤」或「該 email 已註冊」，驗證 Playwright 測試：只填 email 註冊後可登入、登出後用 `123456` 再登入成功、錯誤密碼被拒
- [x] 3.2 實作 middleware：未登入導向登入頁，已登入但沒有家庭時導向「建立／加入家庭」頁，驗證 Playwright 測試三種狀態的導向正確
- [x] 3.3 實作建立家庭、顯示與複製邀請碼、以邀請碼加入家庭的頁面，驗證 Playwright 測試：A 建立家庭，B 用邀請碼加入後看到 A 新增的菜；無效邀請碼顯示「邀請碼無效」
- [x] 3.4 實作設定頁的修改密碼，驗證 Playwright 測試：改密碼後舊密碼登入失敗、新密碼登入成功

## 4. App 外殼（app-shell）

- [x] 4.1 建立根版面：`lang="zh-TW"`、底部固定導覽（今晚、菜單、紀錄、新增）並標示目前頁面，驗證 360px 寬度下沒有水平捲動（Playwright 檢查 `scrollWidth <= clientWidth`）
- [ ] 4.2 新增 `app/manifest.ts`、各尺寸圖示、`apple-touch-icon` 與 iOS meta 標籤，以及最小的 service worker，驗證 Lighthouse 的 PWA 可安裝檢查通過，並在實機 iOS 加入主畫面後以 standalone 模式開啟
- [x] 4.3 建立台北時區的日期工具（今天、距今天數、「N 天前吃過／還沒吃過」文字），驗證單元測試涵蓋跨午夜（UTC 16:30 = 台北 00:30）的情況

## 5. 菜單庫（dish-catalog）

- [x] 5.1 實作菜的表單元件：名稱、分類、烹飪方式多選（預設選項加上家庭的自訂選項，可新增自訂）、食材標籤輸入、評分，驗證只填名稱即可儲存，且預設為「其他」與「未評分」
- [x] 5.2 實作新增、編輯、軟刪除（需確認）菜的 server actions，驗證單元測試或整合測試：刪除後菜不出現在列表，但 `meal_dishes` 的菜名快照仍在
- [x] 5.3 實作菜單列表頁：圖片卡片、「上次吃」文字、名稱與食材搜尋、分類／烹飪方式／評分篩選，驗證 Playwright 測試：搜尋「豆腐」只列出含豆腐的菜，組合篩選結果正確
- [x] 5.4 實作菜的詳細頁：所有欄位、營養（標註「AI 估計，僅供參考」）、吃過的日期與備註列表，驗證頁面正確顯示一道吃過三次的菜的三筆紀錄
- [x] 5.5 實作上傳成品照：瀏覽器端壓縮成 WebP（長邊 1200px）後上傳 Storage，設定 `image_source = photo`，驗證上傳 8MB 的照片後成功顯示，且上傳的檔案小於 1MB

## 6. AI 補齊與生圖（dish-ai-enrichment）

- [x] 6.1 實作 OpenRouter client（只在伺服器端），從環境變數讀取 key 與模型，驗證打包後的客戶端 bundle 中搜尋不到 `OPENROUTER_API_KEY` 的值
- [x] 6.2 實作 `enrichDish(input, existingMethods)`：JSON Schema 結構化輸出、zod 驗證、繁中 prompt、無效分類降級為 other，驗證單元測試以 mock 回應涵蓋正常結果、無效分類、無法解析的 JSON
- [x] 6.3 在新增菜表單加入「AI 補齊」按鈕（菜名或食譜文字皆可），失敗時保留輸入並顯示「自動補齊失敗」，未登入的請求被拒絕，驗證 Playwright 測試（mock AI）涵蓋成功與失敗
- [x] 6.4 實作生圖：建立菜時設定 `pending`，透過 `after()` 呼叫圖片模型並存入 Storage，成功設為 `ready`、失敗設為 `failed`，已有照片時跳過；前端輪詢狀態，pending 超過 5 分鐘視為失敗，並提供「重新生成圖片」，驗證以 mock 測試三種結果，並對真實 OpenRouter 手動測試一道菜
- [x] 6.5 實作大量匯入頁：文字切分（換行、頓號、逗號，去除空白與重複，上限 50）、分批平行補齊、確認清單（可修改或剔除，已存在的同名菜標示並預設不勾選）、一次儲存後排入生圖（同時最多 3 個），驗證切分的單元測試與 Playwright 測試（mock AI）匯入 3 道菜成功
- [x] 6.6 以 5 道常見台灣家常菜實測 2 到 3 個 OpenRouter 文字模型與生圖模型，比較價格、速度與品質，把選定的模型寫入 `.env.example` 的預設值與 README

## 7. 用餐紀錄（meal-log）

- [x] 7.1 實作記錄一餐：選擇多道菜、日期預設今天、同一天已有紀錄時改為編輯，驗證整合測試：同一天記錄兩次只會有一筆
- [x] 7.2 實作一鍵外食（可附說明），驗證外食紀錄不改變任何菜的「上次吃」
- [x] 7.3 實作隔天評分提示：昨天有自己煮的紀錄且未評分時顯示，每道菜一鍵評分（同時更新菜的評分）、可留備註、可略過（設定 `rating_prompt_dismissed`），驗證 Playwright 測試：評分後菜的評分更新，略過後不再出現
- [x] 7.4 實作歷史頁（由新到舊、外食有標示）與紀錄的修改和刪除，驗證刪除最近一筆紀錄後「上次吃」依剩餘紀錄重新計算

## 8. 今晚吃什麼（dinner-suggestions）

- [x] 8.1 實作推薦純函式：候選篩選（排除不再做、3 天內吃過，某分類沒有候選菜時放寬）、權重、可設定亂數種子的加權抽樣、組合規則（主菜＋蔬菜＋有湯時加湯），驗證單元測試涵蓋 spec 中所有排除、放寬與機率傾向的情境（以大量抽樣檢查比例）
- [x] 8.2 實作器具衝突判斷（只看炒鍋、電鍋、烤箱、氣炸鍋；有替代方式就不算衝突），並在推薦中優先選擇無衝突的組合，驗證單元測試涵蓋「兩道都只能用炒鍋」與「其中一道可用電鍋」
- [x] 8.3 實作首頁：3 組推薦卡片（含圖片與衝突提示）、換一組、換這道（同分類）、就這個（寫入今天的紀錄後改為顯示今天要煮的菜），驗證 Playwright 測試完整流程
- [x] 8.4 實作菜太少與空菜單時的引導畫面（連到大量匯入），驗證新家庭打開首頁時看到引導而不是錯誤

## 9. 部署與整體驗證

- [ ] 9.1 建立正式 Supabase 專案並套用 migrations，啟用 email + 密碼登入並關閉 Confirm email，在 Vercel 設定環境變數並部署，驗證正式網址可以登入
- [ ] 9.2 在正式環境以兩支手機（iOS 與 Android）跑完整流程：安裝 PWA → 兩人登入加入同一家庭 → 大量匯入 → 首頁推薦 → 就這個 → 隔天評分 → 歷史，驗證每一步都正常，並記錄發現的問題

## Workflow follow-up

- 實作完成並實際使用一段時間後，歸檔這個 change。
- 視實際使用情況，評估下一個 change：依食材反推菜色、購物時的食材查詢。
