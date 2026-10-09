# app-shell Specification

## Purpose

讓同一份 app 在電腦瀏覽器與手機上都好用：可安裝到手機主畫面、繁體中文介面、行動裝置優先的版面。

## Requirements

### Requirement: 可安裝為 PWA
系統 SHALL 提供 web app manifest 與圖示，讓使用者在 iOS Safari 與 Android Chrome 上加入主畫面，並以全螢幕（standalone）模式開啟。

#### Scenario: 加入主畫面
- **WHEN** 使用者在手機瀏覽器選擇「加入主畫面」
- **THEN** 主畫面出現 app 圖示，點擊後以不含瀏覽器網址列的模式開啟

### Requirement: 繁體中文介面
所有介面文字、日期與錯誤訊息 SHALL 使用繁體中文（zh-TW），日期以台北時區計算「今天」。

#### Scenario: 跨午夜的今天
- **WHEN** 使用者在台北時間 00:30 打開 app
- **THEN** 系統把「今天」視為新的一天

### Requirement: 行動裝置優先的版面
介面 SHALL 在寬度 360px 的手機上完整可用、沒有水平捲動，主要操作 MUST 能以單手點擊完成；在桌面寬度下版面仍可正常使用。

#### Scenario: 手機上操作
- **WHEN** 使用者在 360px 寬的螢幕上使用首頁、菜單、歷史與新增菜
- **THEN** 所有內容與按鈕都可見且可點擊，不需要水平捲動

### Requirement: 主要導覽
系統 SHALL 提供固定的主要導覽，包含：今晚（推薦）、菜單、紀錄、新增。

#### Scenario: 切換頁面
- **WHEN** 使用者點擊導覽中的「菜單」
- **THEN** 系統顯示菜單頁，且導覽標示目前所在頁面
