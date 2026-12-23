import plugin from "@opencode/plugin"
import ui from "@opencode/ui"
type Account={label:string,name?:string,active:boolean,used:string,amount?:string,shared?:string,reset?:string}
type ApiTotals={total:number,count:number,reported:number,missing:number,input:number,output:number,reasoning:number,read:number,write:number}
type Stats={asOf:string,year:number,api:[string,ApiTotals][],apiTotal:number,unknown:number,other:number,inferred:number,missing:number,models:[string,number][],active:string,byAccount:Record<string,number>,total:number,peak:number,duration:number,durationMs:number,completedTurns:number,best:number,run:number,today:number,month:number,providers:[string,number][],dates:string[],series:number[][]}
// 尚無完整一輪與不足一秒的回覆分開顯示。
function longestTask(d:Stats){
 if(!d.completedTurns)return "尚無紀錄"
 if(d.durationMs<1000)return "不到 1 秒"
 const sec=d.duration
 const part=(n:number)=>(n<10?"0":"")+String(n)
 if(sec>=3600)return Math.floor(sec/3600)+":"+part(Math.floor(sec/60)%60)+":"+part(sec%60)
 return sec<60?sec+" 秒":Math.floor(sec/60)+" 分 "+sec%60+" 秒"
}
const compact=(n:number)=>n>=1e8?Math.round(n/1e7)/10+" 億":n>=1e4?Math.round(n/1000)/10+" 萬":String(n)
export default plugin.defineWindow(ctx=>{
 const D=ctx.GetService("Dialog"),P=ctx.GetService("Process")
 let data:Stats|undefined,mode=0,status="讀取中",quota=["查詢中","查詢中","查詢中"]
 let accounts:Account[]=[],gitState='查詢中'
 let splitModels=false,apiMode=false
 const checked=["—","—","—"]
 const busy=[false,false,false]
 let queryGeneration=0
 async function read(i:number){
  if(busy[i])return
  busy[i]=true
  try{
   const r=await P.RunAsync({program:"__PYTHON__",cwd:"__CWD__",args:["-I","__SCRIPT__",i===2?"--copilot":i?"--quota":"--stats"],timeout:25})
   if(!r.ok)throw Error()
   const result=JSON.parse(r.stdout);checked[i]=result.checked
   if(i===2){accounts=result.value;gitState='無連線'}
   else if(i){
    quota=result.value
    const rev=++queryGeneration
    // 視窗到期時先移除舊值，等下次主動查詢再顯示。
    for(const [idx,times] of (result.ttl as number[][]).entries()){
     times.forEach((seconds,j)=>{
      if(seconds>0)task.delay(seconds,()=>{
       if(rev!==queryGeneration)return
       const parts=quota[idx].split(" / ")
       parts[j]="—";quota[idx]=parts.join(" / ")
      })
     })
    }
   }
   else {data=result.value;for(const a of accounts)a.active=a.label===data?.active}
  }catch{
   checked[i]='失敗'
   if(i===2){accounts=[];gitState="未取得"}
   else if(i){queryGeneration++;quota=["未取得","未取得"]}
   else {status="無法讀取";data=undefined}
  }finally{busy[i]=false}
 }
 function refresh(){task.spawn(()=>read(0));task.spawn(()=>read(1));task.spawn(()=>read(2))}
 refresh()
 ctx.GetService("Server").OnEvent("credential.").Connect(()=>{task.delay(0.4,()=>{task.spawn(()=>read(0));task.spawn(()=>read(2))})})
 setInterval(()=>task.spawn(()=>read(1)),1800000)
 setInterval(()=>task.spawn(()=>read(2)),600000)
 // 回覆完成後合併連續事件，沒有事件時也會跨日更新。
 let pending=false
 ctx.GetService("Sessions").Changed.Connect(s=>{
  if(s.busy||pending)return
  pending=true
  task.delay(0.8,()=>{pending=false;task.spawn(()=>read(0))})
 })
 setInterval(()=>task.spawn(()=>read(0)),30000)
 const names=["Claude","GPT"]
 function show(){apiMode=false;task.spawn(()=>read(0));D.Open("activity")}
 function toggle(){
  D.Open("copilots")
  task.spawn(()=>read(2))
 }
 ctx.AddDialog({id:"copilots",size:"medium",radius:18,render:v=>ui.frame({w:"full",gap:7,pad:18},[
  ui.frame({direction:"row",w:"full",align:"center",justify:"between"},[ui.text("GitHub Copilot   ·   "+checked[2],{weight:"semibold",size:18}),ui.button({icon:"close",variant:"ghost-muted",label:"關閉",onPress:v.Handler(()=>D.Close())})]),
  ui.frame({direction:"row",w:"full",px:10,justify:"between"},[ui.text("帳號與本機 Token",{size:12,color:"text-weak"}),ui.text("聊天已用 / 總額度",{color:"text-weak",size:12})]),
  !accounts.length&&ui.text(gitState),
  ...accounts.map((a,i)=>ui.frame({direction:"row",w:"full",align:"center",justify:"between",gap:18,radius:10,pad:10,fill:a.active?(v.dark?"#243932":"#E0F4EC"):v.dark?"#2A2A2A":"#F5F5F5"},[
   ui.frame({gap:4,grow:1,w:1,shrink:true,clip:true},[ui.text((i+1)+"    "+(a.name||a.label),{weight:"semibold",size:14,wrap:true}),ui.text((a.active?"使用中    ":"")+(a.shared?"共用 "+a.shared+"    ":"")+(data?.byAccount[a.label]||0)+" Token",{size:12,color:"text-weak"})]),
   ui.frame({w:115,align:"end",gap:4},[ui.text(a.amount||"—",{size:14,weight:"medium"}),ui.text(a.used,{size:12,color:"text-weak"})])])),
  ui.frame({w:"full",direction:"row",align:"center",justify:"between",pt:4},[ui.text(accounts[0]?.reset?"重設日期  "+accounts[0].reset:"共用帳號的額度相同",{size:12,color:"text-weak"}),
  ui.button({text:"管理供應商",icon:"settings-gear",variant:"ghost-muted",onPress:v.Handler(()=>{D.Close();ctx.GetService("Layout").OpenSettings("providers")})})])
 ])})
 function current(v:View){
  const i=accounts.findIndex(a=>a.active),a=accounts[i]
  return ui.frame({key:"copilot-current",w:"full",gap:5,py:6,radius:8,hover:v.dark?"#303030":"#EEEEEE",cursor:"pointer",onPress:v.Handler(toggle)},[
   ui.frame({direction:"row",w:"full",justify:"between",align:"center"},[ui.text("GitHub Copilot  ·  聊天已用",{size:12,color:"text-weak"}),ui.icon("chevron-right",{size:14})]),
   ui.frame({direction:"row",w:"full",justify:"between"},[ui.text(a?"●  帳號 "+(i+1):accounts.length?"未選擇帳號":gitState,{size:13,color:v.dark?"#69CFAC":"#147951"}),ui.text(a?(a.amount||"")+"    "+a.used:"",{size:13})])])
 }
 ctx.AddSlot({id:"quota",at:"sidebar.footer",order:1,render:v=>ui.frame({w:"full",gap:1,px:10,py:1},[
  ui.frame({w:"full",h:21,direction:"row",justify:"between",align:"center"},[
   ui.text("CLI 剩餘  ·  5 小時 / 7 天",{size:12,color:"text-weak"}),ui.button({icon:"refresh",label:"透過本機 CLI 重新查詢額度",size:"small",variant:"ghost-muted",onPress:v.Handler(refresh)})]),
  ...names.map((name,i)=>ui.frame({direction:"row",align:"center",justify:"between",w:"full"},[
   ui.text(name,{size:13}),ui.text(busy[1]?"查詢中…":quota[i],{size:13,weight:"medium",color:parseFloat(quota[i].replace("約 ",""))<15?"#F5799C":"text-weak"})])),

  current(v),
  ui.button({text:"全部 Token   "+(data?compact(data.total):status),icon:"dot-grid",variant:"ghost-muted",onPress:v.Handler(show)})])})
 ctx.AddCommand({id:"activity",title:"全部 Token 統計",group:"工作台",slash:{name:"tokens"},run:show})
 // 週一至週日由上到下，未來日期留白。
 function board(v:View){
  const d=data
  if(!d)return ui.text(status)
  const vals=d.series[mode],max=Math.max(1,...vals)
  const ramp:ui.Color[]=[v.dark?"#404040":"#E7E7E7","#69314C","#9D3965","#BF497E","#F66DA5","#FFA8CF"]
  const labels=["每日","每週","累計"]
  const metrics=[["累計 Token",compact(d.total)],["單日最高",compact(d.peak)],["最長任務",longestTask(d)],["最長連續",d.best+" 天"],["目前連續",d.run+" 天"]]
  return ui.frame({w:"full",gap:8,pad:12},[
   ui.frame({w:"full",direction:"row",justify:"between",align:"center"},[
    ui.text("Token 活動",{size:20,weight:"semibold"}),ui.text(d.dates[0]+"  —  "+d.asOf+"   ·   近 53 週",{size:13,color:"text-weak"}),ui.button({icon:"refresh",text:"更新",variant:"ghost-muted",onPress:v.Handler(refresh)})]),
   ui.frame({direction:"row",w:"full",justify:"between",gap:5,radius:16,border:v.dark?"#404040":"#DDDDDD",borderWidth:1,py:16,px:8},metrics.map(m=>ui.frame({align:"center",grow:1,gap:6},[ui.text(m[1],{weight:"semibold",size:16}),ui.text(m[0],{size:12,color:"text-weak"})]))),
   ui.frame({w:"full",direction:"row",align:"center",justify:"between"},[
    ui.text("今日 "+d.today+"    本月 "+compact(d.month)+"    今年 "+compact(d.year),{size:13}),ui.frame({direction:"row",gap:2},labels.map((s,i)=>ui.button({text:s,variant:i===mode?"ghost":"ghost-muted",size:"small",onPress:v.Handler(()=>{mode=i})}))) ]),
   ui.frame({w:"full",gap:3},Array.from({length:mode===1?1:7},(_,r)=>ui.frame({w:"full",direction:"row",gap:3},Array.from({length:53},(_,c)=>{
    const j=mode===1?c:c*7+r,n=vals[j],date=d.dates[mode===1?c*7:j]
    const fill=n<=0?0:Math.ceil(5*Math.sqrt(n/max))
    return ui.tooltip({grow:1,w:1,side:"top"},[ui.frame({w:"full",h:mode===1?92:13,radius:3,border:mode!==1&&date===d.asOf?"#F186B0":undefined,borderWidth:mode!==1&&date===d.asOf?1:0,fill:n<0?"#00000000":ramp[fill]}),ui.text(n<0?date:date+(mode===1?" 當週":"")+" · "+n+" Token")])
   })))),
   ui.frame({direction:"row",justify:"between",w:"full"},Array.from({length:12},(_,i)=>ui.text((d.dates[Math.floor(i*371/12)+14].slice(5,7)==="01"?d.dates[Math.floor(i*371/12)+14].slice(0,4)+" / ":"")+Number(d.dates[Math.floor(i*371/12)+14].slice(5,7))+"月",{size:11,color:"text-weak"}))),
   ui.text("Copilot 聊天已用    ·    帳號 / 額度 / 本機 Token",{weight:"semibold"}),
   ...accounts.map((a,i)=>ui.frame({direction:"row",w:"full",justify:"between"},[
    ui.text((i+1)+"   "+(a.name||a.label)+(a.active?"  ·  使用中":"")+(a.shared?"  ·  共用 "+a.shared:""),{size:13}),
    ui.text((a.amount||"")+"   "+a.used+"    ·    "+(d.byAccount[a.label]||0)+" Token",{size:13})])),
   ui.frame({direction:"row",w:"full",align:"center",justify:"between"},[ui.text("全部供應商   "+d.total+" Token",{weight:"semibold"}),ui.button({text:splitModels?"依供應商":"依模型",icon:"sliders",size:"small",variant:"ghost",onPress:v.Handler(()=>{splitModels=!splitModels})})]),
   ui.text("本機每 30 秒 · "+checked[0]+"  ·  CLI 查詢 · "+checked[1]+"  ·  Copilot 每 10 分鐘 "+checked[2],{size:12,wrap:true,color:"text-weak"}),
   ui.text("啟動時及每 30 分鐘由Claude Code 與 Codex CLI 查詢，按更新可立即重查。— 代表已重設或未取得。",{size:12,color:"text-weak",wrap:true}),
   ...(splitModels?d.models:d.providers).map(p=>ui.frame({direction:"row",justify:"between",w:"full"},[ui.text(p[0],{grow:1,w:1,wrap:true}),ui.text(String(p[1]))])),
   ui.text(d.completedTurns?"已計時 "+d.completedTurns+" 輪，從提問計至同輪最後一則已完成的回覆，無 Token 也計時。":"尚無可計時的完整回覆。收到回覆後會自動更新。",{size:13,wrap:true,color:"text-weak"}),
   ui.text("統計本機 OpenCode 保留的對話，含封存。已刪除的對話及其他應用程式不計入。",{size:12,wrap:true,color:"text-weak"})])
 }
 function apiView(v:View,d:Stats){
  const names:Record<string,string>={"amd-radeon":"Radeon Cloud","radeon-cloud":"Radeon Cloud","zro":"Moonmath","uedu":"Uedu_Code","cloudflare-workers-ai":"Cloudflare Workers AI","google":"Google","nvidia":"NVIDIA","groq":"Groq"}
  const card=v.dark?"#2B2B2B":"#F3F4F5"
  const tile=([pid,a]:[string,ApiTotals])=>ui.frame({grow:1,w:1,fill:card,radius:11,pad:11,gap:4},[
    ui.frame({direction:"row",w:"full",align:"center",justify:"between",gap:8},[
     ui.text(names[pid]||pid,{weight:"medium",w:1,grow:1,wrap:true}),
     ui.text(a.reported?a.total+" Token":a.missing?"未回報":"尚無紀錄",{size:14,weight:"semibold",color:a.reported?(v.dark?"#87DDBB":"#137655"):"text-weak"})]),
    ui.text(pid+"   ·   "+a.count+" 筆金鑰   ·   "+a.reported+" 步有用量   ·   "+a.missing+" 步無數值",{size:12,wrap:true,color:"text-weak"}),
    !!a.reported&&ui.text("輸入 "+a.input+"   輸出 "+a.output+"   推理 "+a.reasoning+"   快取讀取 "+a.read+"   寫入 "+a.write,{size:13,wrap:true})])
  return ui.frame({w:"full",gap:10,pad:12,scrollY:true},[
   ui.frame({w:"full",direction:"row",align:"center",justify:"between"},[
    ui.text("API 用量",{weight:"semibold",size:19}),ui.button({icon:"refresh",text:"重新偵測",variant:"ghost",onPress:v.Handler(()=>task.spawn(()=>read(0)))})]),
   ui.frame({w:"full",gap:5,pad:14,radius:12,fill:card},[
    ui.text(d.apiTotal+" Token",{size:22,weight:"semibold"}),
    ui.text(d.api.length+" 組供應商設定  ·  "+d.api.reduce((s,p)=>s+p[1].count,0)+" 筆金鑰  ·  本機 "+checked[0],{size:13,wrap:true}),
    ui.text("含推定 "+d.inferred+"  ·  其他登入 "+d.other+"  ·  無法歸類 "+d.unknown+"  ·  未回報或全零 "+d.missing+" 步",{size:12,color:"text-weak",wrap:true})]),
   ui.text("依本機 OpenCode 回報累計。金鑰數只代表已儲存，不驗證有效性，也不代表剩餘額度。",{size:12,color:"text-weak",wrap:true}),
   ...Array.from({length:Math.ceil(d.api.length/2)},(_,i)=>ui.frame({w:"full",direction:"row",gap:10,align:"stretch"},[tile(d.api[2*i]),d.api[2*i+1]?tile(d.api[2*i+1]):ui.frame({grow:1,w:1})])),
   ui.text("若缺少憑證編號，僅在該供應商目前只有金鑰登入時推定為 API。其他程式的用量與已刪除的對話不計入。",{size:12,wrap:true,color:"text-weak"})])
 }
 function page(v:View){
  return ui.frame({w:"full",gap:3},[
   ui.frame({direction:"row",w:"full",gap:6,px:12,align:"center"},[
    ui.button({text:"全部 Token",icon:"dot-grid",variant:apiMode?"ghost-muted":"ghost",onPress:v.Handler(()=>{apiMode=false})}),
    ui.button({text:"API 用量",icon:"providers",variant:apiMode?"ghost":"ghost-muted",onPress:v.Handler(()=>{apiMode=true;task.spawn(()=>read(0))})})]),
   apiMode&&data?apiView(v,data):board(v)])
 }
 ctx.AddCommand({id:"api-usage",title:"偵測 API Token 用量",group:"工作台",slash:{name:"api-usage"},run:()=>{apiMode=true;task.spawn(()=>read(0));D.Open("activity")}})
 ctx.AddSettingsPage({id:"usage",title:"Token 統計",icon:"dot-grid",render:page})
 ctx.AddDialog({id:"activity",size:"x-large",radius:20,render:v=>ui.frame({w:"full",pad:10},[ui.frame({direction:"row",justify:"end",w:"full"},[ui.button({icon:"close",variant:"ghost-muted",onPress:v.Handler(()=>D.Close())})]),page(v)])})
})
