import plugin from "@opencode/plugin"

export default plugin.defineWindow((ctx) => {
  ctx.AddTheme({id:"graphite", name:"Graphite · 石墨",
 dark:{palette:{neutral:"#202020",ink:"#F1F1F0",primary:"#EDEDED",accent:"#9DC9FF",interactive:"#92C2FF",success:"#67CF9D",warning:"#F5B85F",error:"#FF8181",info:"#88BAFF",diffAdd:"#48B88A",diffDelete:"#EB7777"}},
 light:{palette:{neutral:"#FAFAF9",ink:"#202123",primary:"#202123",accent:"#255EA6",interactive:"#245FA7",success:"#147951",warning:"#996211",error:"#BE3842",info:"#326EC1",diffAdd:"#168461",diffDelete:"#BC404B"}}})
})
