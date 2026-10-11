# Tasks

## 1. 資料庫

- [ ] 1.1 新增 migration：`create_household_sauce`（不連結菜）、`create_sauce` 改為呼叫它再 `link_sauce`、`create_sauce_version` 的 `p_dish` 預設為 null 且為 null 時不改連結；重新產生型別。驗證 `supabase db reset` 成功、`tsc --noEmit` 通過
- [ ] 1.2 在 `tests/db/sauces.test.ts` 新增測試並驗證 `npm run test:db` 通過：`create_household_sauce` 建立通用版且沒有任何連結、同名被拒絕、其他家庭不能建立到這個家庭；`create_sauce_version` 不指定菜時不改任何連結；既有的 `create_sauce` 測試仍通過

## 2. 醬料分頁的資料

- [ ] 2.1 新增 `lib/sauces/library.ts` 的 `groupSauceLibrary`，驗證單元測試涵蓋：同一類別多份醬料、一份醬料在多個類別、同名連結自成一類、同一類別多道菜只列一次醬料、沒有菜在用放最後、類別與醬料依名稱排序、使用數為不重複的菜數
- [ ] 2.2 新增 `listSauceLibrary` 查詢（醬料含版本、未刪除菜的連結），驗證 db 測試確認已刪除的菜不出現在任何類別

## 3. 共用的選單畫面

- [ ] 3.1 把版本清單、新增版本（`dishId` 可選）、編輯版本、改名、刪除確認抽到 `sauce-screens.tsx`，加入醬料兩步驟抽成 `AddSauceFlow`（`immediate`／`deferred` 模式），菜頁面的 `SauceDrawer` 改用它們。驗證 `e2e/sauces.spec.ts` 全部通過
- [ ] 3.2 拆出「同名檢查＋AI 產生通用版」，新增 `createLibrarySauce(name)` action。驗證 db 測試：AI 失敗時仍建立空白通用版且不連結任何菜，同名時回傳既有醬料的 id

## 4. 醬料分頁

- [ ] 4.1 菜單頁加上「菜／醬料」分段切換（`?tab=sauces`，`aria-current` 標示目前分頁）與醬料列表：依類別分組，每份醬料顯示名稱、預設版本摘要與使用菜數，最後是「還沒有菜在用」。驗證 Playwright 測試：
  - 和風醬、油醋醬 A 都列在「沙拉醬」底下
  - 和風醬同時出現在「沾醬」底下
  - 同名連結的莎莎醬自成一類
  - 沒有菜在用的黑胡椒汁在最後一組
  - 已刪除的菜不計入
- [ ] 4.2 分頁的醬料選單（`LibraryDrawer`）：版本清單（可展開看內容）、哪些菜在用（連到菜頁面）、新增版本（不改任何菜的連結）、編輯版本、設為預設、刪除版本、改名、刪除醬料，不提供只屬於菜的操作。驗證 Playwright 測試：
  - 點和風醬看到在用的兩道菜，點其中一道進入它的頁面
  - 在分頁編輯通用版加入「芝麻」後，連到它的菜頁面顯示芝麻
  - 在分頁新增「少鹽版」後，原本連通用版的菜仍是通用版
  - 選單中沒有「換成其他醬料」與「移除醬料」
- [ ] 4.3 分頁的「新增醬料」：輸入名稱後建立（AI 通用版，不連結），同名時提示。驗證 Playwright 測試（mock）：
  - 新增「黑胡椒汁」後出現在「還沒有菜在用」並顯示 mock 內容
  - 再新增「黑胡椒汁」時提示已有同名醬料、沒有建立重複的醬料

## 5. 點調料文字加入醬料

- [ ] 5.1 菜頁面的調料文字改為可點的按鈕（不改變文字外觀，只多一條細虛線底線），點了開啟加入醬料並預先選好取代這一項。驗證 Playwright 測試：在涼拌沙拉點「沙拉醬」、選和風醬並加入後顯示「沙拉醬 → 和風醬」

## 6. 編輯頁加入醬料

- [ ] 6.1 `IngredientInput` 新增 `struck` 參數；`DishForm` 新增 `pendingSauces` 與「加入醬料」（`AddSauceFlow` 的 `deferred` 模式），pending 的醬料顯示「儲存後連結」，被取代的文字加刪除線。驗證 Playwright 測試：加入和風醬並取代「沙拉醬」後看到「儲存後連結」與刪除線，資料庫還沒有連結
- [ ] 6.2 `updateDish` 接受 `links`，在更新菜（與 `clearSauces`）之後依序 `link_sauce`；送出前若被取代的文字已不在表單中，改為不取代。驗證 Playwright 測試：
  - 儲存後涼拌沙拉顯示「沙拉醬 → 和風醬」
  - 不儲存就離開時沒有連結
  - 在編輯頁新增全新的「油醋醬 A」並儲存後，菜頁面顯示它且醬料分頁的「沙拉醬」底下有它

## 7. 整合檢查

- [ ] 7.1 `npm run lint`、`tsc --noEmit`、單元測試、db 測試與完整的 Playwright 測試全部通過
