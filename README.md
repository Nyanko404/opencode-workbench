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

## 授權

MIT。詳見 [LICENSE](LICENSE)。
