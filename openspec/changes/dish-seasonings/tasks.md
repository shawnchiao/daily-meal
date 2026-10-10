# Tasks

## 1. 資料欄位與輸入驗證

- [x] 1.1 新增 migration：`dishes` 加上 `seasonings text[] not null default '{}'`，驗證 `supabase db reset` 成功，且既有的 `tests/db` 測試通過
- [x] 1.2 重新產生 `lib/supabase/database.types.ts`；`dishInputSchema` 加入 `seasonings`（最多 40 項）；`splitIngredients` 改為 `splitDishItems`，同名的優先順序為必備 > 可加 > 調料。驗證方式：`schema.test.ts` 涵蓋調料和食材重複時只留在食材，`tsc --noEmit` 通過
- [x] 1.3 `filterDishes` 搜尋時比對調料，驗證 `filter.test.ts` 新增的「搜八角找到紅燒肉」測試通過

## 2. 菜單介面（dish-catalog）

- [x] 2.1 `IngredientInput` 加上 `toggleable` 選項，在菜的表單食材下方加入「調料」輸入，驗證 Playwright 測試：為紅燒肉輸入醬油、冰糖、八角後儲存，詳細頁的「調料」區塊顯示這三項；點調料 chip 不會切換狀態
- [x] 2.2 詳細頁在可加食材之後顯示「調料」區塊，沒有調料時不顯示，驗證 Playwright 測試：沒有調料的菜看不到「調料」區塊
- [x] 2.3 菜單搜尋包含調料，驗證 Playwright 測試：搜尋「八角」時列出紅燒肉

## 3. AI 補齊（dish-ai-enrichment）

- [x] 3.1 更新 `ENRICHMENT_JSON_SCHEMA`、`Enrichment` 型別與 `parseEnrichment`，加入 `seasonings` 並用 `splitDishItems` 去重；mock 產生固定的調料。驗證 `enrich-parse.test.ts` 涵蓋：讀取調料、蒜頭同時出現在食材與調料時只留在食材、缺少 seasonings 時為空陣列
- [x] 3.2 改寫 `enrichmentSystemPrompt` 的調料分界規則與「目前食材與調料」的重新分配說明，schema 欄位改為先調料後可加並補上 description，`OPENROUTER_TEXT_MODEL` 改為 `google/gemini-3.5-flash-lite`（`.env.local`、`.env.example` 與 README），驗證 `enrich-parse` 單元測試通過
- [x] 3.6 新增 Jev 分類：`lib/ai/classify-items.ts`（criteria、組 questions、依 0.6 門檻套用結果、omit 移除）與 `openrouter.ts` 的 decisions 呼叫，`enrichDish` 在 LLM 之後呼叫，失敗時沿用 LLM 結果；mock 與未設定 `OPENROUTER_DECISION_MODEL` 時跳過。驗證方式：單元測試涵蓋高信心改分類、低信心保留 LLM、omit 移除、缺答案沿用 LLM；`compare-text-models.mts` 加上 Jev 階段，對紅燒肉、蔥爆牛肉、莎莎醬炒飯、滷豆腐、蛋花湯、麻油雞、蒜苗炒臘肉、蔥油拌麵實測，確認辛香料在調料、主角例外正確、沒有水與一般食用油，結果記在 README 的模型選擇段落
- [x] 3.3 新增菜的表單套用 AI 補齊的調料，驗證 Playwright 測試（mock）：補齊後表單出現 mock 的調料，可以刪除後再儲存
- [x] 3.4 「AI 重新判斷」的輸入加上「目前調料：…」，並回填調料，驗證 Playwright 測試（mock）：按下後調料欄位更新，儲存前資料庫不變，儲存後名稱與圖片不變
- [x] 3.5 匯入確認清單加入「調料」欄位，驗證 Playwright 測試：在清單中修改一筆的調料後儲存，建立的菜帶有修改後的調料

## 4. 舊資料整理

- [x] 4.1 新增 `scripts/reclassify-seasonings.mts`：預設只預覽並印出每道菜的差異，加上 `--apply` 才寫入；只更新三個欄位，並比對 `updated_at`。驗證方式：對本機資料庫（`supabase db reset` 後放入含調料的種子菜）執行預覽時資料不變，執行 `--apply` 後只有三個欄位改變
- [x] 4.2 在 README 補上整理腳本的用法，驗證文件中的指令可以照著執行

## 5. 整合檢查

- [x] 5.1 `npm run lint`、`tsc --noEmit`、單元測試、db 測試與完整的 Playwright 測試全部通過

## 6. 調料分必備與可加（第二版：種類 × 必要性）

- [x] 6.1 新增 migration：`dishes` 加上 `optional_seasonings text[] not null default '{}'`，重新產生型別；`dishInputSchema` 加入 `optional_seasonings`，`splitDishItems` 改為四個清單（必備食材 > 可加食材 > 必備調料 > 可加調料），`filterDishes` 比對四個清單。驗證方式：`supabase db reset` 成功，`schema.test.ts` 與 `filter.test.ts` 涵蓋四個清單的去重與「搜白胡椒找到可加調料」，`tsc --noEmit` 通過
- [x] 6.2 表單的調料輸入改為可切換必備／可加；詳細頁改為「食材」「調料」兩區，各區先列必備、再以淡色列「可加：…」；匯入確認清單改為四個欄位。驗證 Playwright 測試：麻油雞輸入麻油、老薑、白胡椒並把白胡椒點成可加，儲存後調料區顯示「麻油、老薑」與「可加：白胡椒」；涼拌沙拉的食材區顯示必備與可加；沒有調料時不顯示調料區；匯入時修改可加調料後儲存
- [x] 6.3 prompt 改為兩個維度的分界規則，schema 改為四個清單（順序：必備食材、必備調料、可加食材、可加調料），解析與 mock 跟著調整；「AI 重新判斷」的「目前調料」合併兩種調料並回填四個清單。驗證方式：`enrich-parse.test.ts` 涵蓋四個清單的讀取與去重，Playwright（mock）的補齊與重新判斷測試確認可加調料被填入、儲存前資料庫不變
- [x] 6.4 Jev 分類改為每個項目兩題（種類 Choice＋必備 Noul），依門檻套用、失敗沿用 LLM。驗證方式：`classify-items.test.ts` 涵蓋種類與必要性各自的高低信心、omit 移除、缺答案沿用 LLM；`compare-text-models.mts` 對麻油雞、涼拌沙拉、蔥爆牛肉、滷豆腐、紅燒肉、莎莎醬炒飯、蛋花湯、豚汁實測，確認麻油與沙拉醬是必備調料、蔥爆牛肉的蔥是必備食材、辣椒多為可加調料、沒有水與一般食用油，結果更新到 README 的模型選擇段落
- [x] 6.5 整理腳本改為處理四個清單，README 用法同步更新。驗證方式：對本機資料庫預覽時資料不變，`--apply` 後只有四個清單改變、預覽後被修改的菜被略過
- [x] 6.6 `npm run lint`、`tsc --noEmit`、單元測試、db 測試與完整的 Playwright 測試全部通過

## 7. 分工調整：文字模型列項目與必要性、Jev 只判斷種類

- [x] 7.1 文字模型的 schema 改為 `required_items`、`optional_items`，prompt 改為只列項目與必要性（含醬料寫醬名、同一樣東西只寫一次），解析回傳草稿。驗證 `enrich-parse.test.ts` 涵蓋兩個清單的讀取、同名只留在必備、缺欄位時為空陣列
- [x] 7.2 `classify-items.ts` 改為每個項目一題種類，取最高機率合併成四個清單、omit 移除、缺答案視為失敗；`enrichDish` 失敗時重試一次後拋出錯誤，未設定 `OPENROUTER_DECISION_MODEL` 時拋出錯誤；mock 不變。驗證 `classify-items.test.ts` 涵蓋四種組合、omit、缺答案拋錯，Playwright（mock）補齊與重新判斷測試通過
- [x] 7.3 `compare-text-models.mts` 與 `reclassify-seasonings.mts` 改用新流程，README 的模型段落更新。驗證方式：對麻油雞、涼拌沙拉、蔥爆牛肉、紅燒肉、莎莎醬炒飯、豚汁、蘿蔔魚丸湯實測，確認麻油與沙拉醬是必備調料、蔥爆牛肉的蔥是食材、芹菜是食材、莎莎醬沒有被拆成原料；整理腳本對本機資料庫預覽時資料不變、`--apply` 只改四個清單
- [x] 7.4 `npm run lint`、`tsc --noEmit`、單元測試、db 測試與完整的 Playwright 測試全部通過

## Workflow follow-up

- 第一版已上線（`seasonings` 欄位、Vercel 環境變數）。第二版：正式環境 `supabase db push`（`optional_seasonings`）→ 部署 → 執行整理腳本並預覽 → 確認後加上 `--apply`。
- 部署和整理完成後，執行 archive 並同步 specs。
