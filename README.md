# OpenCode Workbench · Graphite

Graphite 是為 OpenCode Desktop 設計的石墨色主題，包含深色和淺色兩套配色。

![Graphite 主題的深色和淺色示意](preview.png)

圖片為主題示意，使用虛構的專案與文字。

## 安裝

1. 建立 `~/.config/opencode/plugins/workbench-graphite/`。
2. 把 `plugin.toml` 和 `init.ts` 放入該資料夾。
3. 重開 OpenCode Desktop，在外觀設定選取 **Graphite · 石墨**，再切換深色或淺色。
4. 如需調整字體或側欄，參照 `appearance.example.json` 在外觀設定手動套用。

Windows 的 `~` 指 `%USERPROFILE%`。範本可作為設定參考，OpenCode 不會自動載入它。

主題使用 GUI 外掛契約 1.22，原始碼已透過 OpenCode 2.6.7 的 GUI 型別宣告檢查。新版外掛介面請參閱 [OpenCode GUI 外掛文件](https://opencode.ai/docs/build/plugins/gui)。

## 選用額度外掛

Windows 使用者可在解壓後的目錄執行 `python install-usageboard.py`。需要 Python 3.10 以上。已有同名資料夾時，安裝程式會停止。重開 OpenCode Desktop 後，在外掛授權視窗啟用 Usageboard 的 `process` 權限。

- Claude 與 GPT 透過已登入的 Claude Code 與 Codex CLI 主動查詢方案額度。外掛僅發出 CLI 查詢指令，CLI 自行處理網路請求。
- Copilot 讀取 OpenCode 目前連線，向 GitHub 查詢該帳號的額度。GitHub 的回傳格式可能變更。
- Token 統計和最長任務時間從本機 OpenCode 資料庫唯讀計算，需相容的資料庫結構。統計結果留在 OpenCode 顯示。

## 選用代理模式

把 `agent-modes/` 複製到 `~/.config/opencode/plugins/`，再將 `opencode.agents.example.jsonc` 裡的 `agents` 和 `default_agent` 合併到自己的專案設定。重開 OpenCode 後，可用「＋ → 核准模式」或 `/ask-mode` 切換。

「代我核准」範本允許一般專案編輯。「要求核准」要求確認編輯、命令和 MCP 操作。兩種模式都由各專案的權限規則裁決。要保留逐項核准，請關閉桌面設定的「自動接受權限」。若同時安裝了也註冊 `/ask-mode` 的 Workbench 版本，請擇一啟用代理模式外掛。

## 授權

MIT。詳見 [LICENSE](LICENSE)。
