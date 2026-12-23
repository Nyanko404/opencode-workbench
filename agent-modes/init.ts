import plugin from "@opencode/plugin"

export default plugin.defineWindow((ctx) => {
  const composer = ctx.GetService("Composer")
  const dialog = ctx.GetService("Dialog")
  const tabs = ctx.GetService("Tabs")
  const toast = ctx.GetService("Toast")
  const activeTab = () => tabs.List().find(tab => tab.active)?.id

  function chooseMode() {
    const tab = activeTab()
    if (!tab || !composer.Active()) return
    task.spawn(async () => {
      const mode = await dialog.SelectAsync({
        title: "核准模式",
        value: composer.Agent() || undefined,
        body: "先將範本中的代理合併到專案設定。核准行為以該專案的權限規則為準。",
        options: [
          {value: "代我核准", label: "代我核准", description: "允許設定中的例行操作"},
          {value: "要求核准", label: "要求核准", description: "需要核准的操作會先詢問"}
        ]
      })
      if (mode && tab === activeTab() && !composer.SetAgent(mode)) {
        toast.Info("無法切換代理", "請檢查專案是否已設定這個模式。")
      }
    })
  }

  ctx.AddMenuItem({menu: "composer.add", id: "choose-approval", title: "核准模式", icon: "shield", run: chooseMode})
  ctx.AddCommand({id: "choose-approval", title: "切換核准模式", group: "工作台", slash: {name: "ask-mode"}, run: chooseMode})
})
