import { ledger, eligible, remaining } from "./ledger.ts";
import type { Person, Prize, Draw, State } from "./ledger.ts";
import { readRosterXlsx, templateXlsx, historyFromDraws, downloadXlsx } from "./excel.ts";

type Text = (key:string, values?:Record<string,string|number>)=>string;
type Bridge = {busy:()=>boolean, resume:(draw:Draw)=>void, reflect:()=>void};
const liveKey="stage-formal-mode", audioKey="stage-sound-preferences";
const getPref=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const savePref=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{}};
const qId=(prefix:string)=>prefix+"-"+Array.from(crypto.getRandomValues(new Uint32Array(3))).map(x=>x.toString(36)).join("-");
const pageSize=20;

export function mount(view:HTMLElement,t:Text,language:()=>string,localeEvent:string){
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>{const e=view.querySelector<T>(s);if(!e)throw Error("Missing formal draw UI: "+s);return e;};
  const nodes=<T extends HTMLElement=HTMLElement>(s:string)=>Array.from(view.querySelectorAll<T>(s));
  const mode=get<HTMLSelectElement>("[data-live-mode]"), prize=get<HTMLSelectElement>("[data-live-prize]"), count=get<HTMLInputElement>("[data-live-count]");
  const volume=get<HTMLInputElement>("[data-live-volume]"),sound=get<HTMLInputElement>("[data-demo-sound]");
  const panel=get("[data-event-panel]"),title=get("[data-event-title]"),menu=get<HTMLDetailsElement>(".host-console");
  const confirm=get<HTMLDialogElement>("[data-event-confirm]"),askTitle=get("[data-ask-title]"),askNote=get("[data-ask-note]"),askApply=get<HTMLButtonElement>("[data-ask-apply]");
  const pageNote=get("[data-event-note]"),dockNote=get("[data-live-note]");
  const search=get<HTMLInputElement>("[data-person-search]"),peopleTable=get("[data-person-table]");
  const files=get<HTMLInputElement>("[data-roster-file]"),preview=get("[data-roster-preview]");
  const personForm=get<HTMLFormElement>("[data-person-form]"), personId=get<HTMLInputElement>("[data-person-id]");
  const personName=get<HTMLInputElement>("[data-person-name]"),personDept=get<HTMLInputElement>("[data-person-dept]"),personSubmit=get("[data-person-save]");
  const prizeForm=get<HTMLFormElement>("[data-prize-form]"),prizeName=get<HTMLInputElement>("[data-prize-name]");
  const prizeLimit=get<HTMLInputElement>("[data-prize-capacity]"),pBatch=get<HTMLInputElement>("[data-prize-batch]");
  const pBonus=get<HTMLInputElement>("[data-prize-bonus]"),prizesTable=get("[data-prize-table]"),historyTable=get("[data-history-table]");
  let state:State|null=null,bridge:Bridge|null=null,working=false,failed="",isLive=getPref(liveKey)==="live";
  let activeTab="people",peoplePage=0,historyPage=0,editingPerson="",editingPrize="",lastOpener:HTMLElement|null=null;
  let importRows:Person[]|null=null,importIssues:string[]=[],importLoading=false,importName="",ack:((answer:boolean)=>void)|null=null;
  let notice:{key:string,data?:Record<string,string|number>}|null=null,liveChoice="",lastModeSelect=isLive;
  try{
    const saved=JSON.parse(getPref(audioKey)||"{}");
    if(typeof saved.enabled==="boolean")sound.checked=saved.enabled;
    if(Number.isFinite(saved.volume))volume.value=String(Math.round(Math.max(0,Math.min(1,saved.volume))*100));
  }catch{}
  function saveAudio(){
    savePref(audioKey,JSON.stringify({enabled:sound.checked,volume:Number(volume.value)/100}));
    get("[data-volume-value]").textContent=volume.value+"%";
  }
  sound.addEventListener("change",saveAudio);volume.addEventListener("input",saveAudio);
  get("[data-volume-value]").textContent=volume.value+"%";
  function setNotice(key:string,data?:Record<string,string|number>){notice=key?{key,data}:null;paintNote();}
  function paintNote(){pageNote.textContent=notice?t(notice.key,notice.data):"";pageNote.hidden=!notice;}
  function fail(error:any){
    setNotice(error?.code&&typeof error.code==="string"?"err_"+error.code:"err_STORAGE");
    if(!panel.hidden)return;
    dockNote.textContent=t(notice?.key||"err_STORAGE");dockNote.hidden=false;
  }
  function say(key:string,data:Record<string,string|number>={}){setNotice(key,data);}
  function showDockMessage(){
    if(!isLive){dockNote.hidden=true;return;}
    const limit=liveLimit(), selected=prize.value;
    let key=working?"liveWorking":failed?"err_"+failed:!state?"liveLoading":state.pending?"livePending":!state.people.length?"liveNeedPeople":
      !state.prizes.length?"liveNeedPrize":!selected?"liveNeedPrize":limit===0?"liveNone":"";
    if(notice&&notice.key.startsWith("err_")&&!key&&panel.hidden)key=notice.key;
    dockNote.textContent=key?t(key):"";dockNote.hidden=!key;
  }
  function liveLimit(){return state&&prize.value?Math.min(eligible(state).length,remaining(state,prize.value)):0;}
  function ready(){const n=Number(count.value);return !!(state&&!working&&!failed&&!state.pending&&prize.value&&Number.isInteger(n)&&n>=1&&n<=liveLimit());}
  function updateStage(){
    view.dataset.drawMode=isLive?"live":"demo";mode.value=isLive?"live":"demo";
    mode.disabled=working||Boolean(state?.pending)||Boolean(bridge?.busy());
    get("[data-live-roster]").textContent=state?t("liveEligible",{n:eligible(state).length}):t("liveLoading");
    for(const b of nodes<HTMLButtonElement>("[data-live-edit]"))b.disabled=!state||working||Boolean(state.pending)||Boolean(bridge?.busy());
    bridge?.reflect();showDockMessage();
  }
  function paintPrizeOptions(resetCount=false){
    const pick=state?.pending?.prize.id||liveChoice||prize.value;
    const all=state?.prizes??[],hasPick=all.some(x=>x.id===pick);
    prize.replaceChildren();
    if(!all.length)prize.append(new Option(t("liveChoosePrize"),""));
    for(const p of all)prize.append(new Option(p.name,p.id,false,hasPick?p.id===pick:!prize.options.length));
    liveChoice=prize.value;
    const limit=liveLimit();
    count.max=String(limit);count.disabled=!limit||!!state?.pending||working;
    prize.disabled=!all.length||!!state?.pending||working;
    if(state?.pending){count.value=String(state.pending.winners.length);return;}
    const row=all.find(x=>x.id===prize.value);
    if(resetCount||!count.value||Number(count.value)>limit)count.value=String(Math.max(1,Math.min(limit,row?.batchSize??1)));
  }
  function showState(next:State,hint=false){
    const changed=!state||next.revision!==state.revision;state=next;failed="";
    if(state.pending)isLive=true;
    if(changed||hint){
      paintPrizeOptions();paintPanels();
    }
    updateStage();
    if(state.pending&&!bridge?.busy())bridge?.resume(state.pending);
  }
  async function refresh(){
    if(working||bridge?.busy())return;
    try{showState(await ledger.read(),true);}catch(error:any){failed=error?.code||"STORAGE";updateStage();fail(error);}
  }
  async function transact(job:(state:State)=>Promise<State>,ok="",data?:Record<string,string|number>){
    if(!state||working||state.pending||bridge?.busy())return false;
    setNotice("");working=true;updateStage();paintPanels();
    try{
      showState(await job(state),true);if(ok)say(ok,data);
      return true;
    }catch(error){
      try{showState(await ledger.read(),true);}catch{}
      fail(error);return false;
    }finally{working=false;paintPrizeOptions();updateStage();paintPanels();}
  }
  function manager(tab:string,opener?:HTMLElement){
    activeTab=tab;lastOpener=opener??lastOpener;menu.open=false;panel.hidden=false;
    if(tab==="people"&&opener?.dataset.managerFocus==="import")files.focus({preventScroll:true});
    else if(tab==="prizes"&&opener?.dataset.managerFocus==="bonus"){resetPrize();pBonus.checked=true;prizeName.focus();}
    else title.focus({preventScroll:true});
    paintPanels();
  }
  function closeManager(){panel.hidden=true;lastOpener?.focus({preventScroll:true});if(lastOpener?.closest(".host-panel"))menu.querySelector<HTMLElement>("summary")?.focus();}
  const managerLinks=nodes<HTMLButtonElement>("[data-manager-tab]");
  managerLinks.forEach(b=>b.addEventListener("click",()=>manager(b.dataset.managerTab!,b)));
  get("[data-event-close]").addEventListener("click",closeManager);
  function question(title:string,note:string,apply:string){
    if(ack)return Promise.resolve(false);
    askTitle.textContent=t(title);askNote.textContent=t(note);askApply.textContent=t(apply);
    return new Promise<boolean>(resolve=>{
      ack=resolve;confirm.returnValue="no";confirm.showModal();
      get<HTMLElement>("[data-ask-back]").focus();
    });
  }
  confirm.addEventListener("close",()=>{const cb=ack;ack=null;cb?.(confirm.returnValue==="yes");});
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!panel.hidden&&!confirm.open){event.preventDefault();closeManager();}
  });
  function item(tag:string,text:string,attrs:Record<string,string>={}){
    const node=document.createElement(tag);node.textContent=text;
    for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
    return node;
  }
  function action(key:string,cb:()=>void,disabled=false){
    const b=item("button",t(key),{type:"button"}) as HTMLButtonElement;
    b.disabled=disabled;b.addEventListener("click",cb);return b;
  }
  function columns(row:HTMLElement,data:(string|HTMLElement)[]){
    for(const value of data){const td=document.createElement("td");if(typeof value==="string")td.textContent=value;else td.append(value);row.append(td);}
  }
  function blocked(){return working||!state||!!state.pending||!!bridge?.busy();}
  function page(section:"people"|"history",total:number){
    let p=section==="people"?peoplePage:historyPage;
    const max=Math.max(0,Math.ceil(total/pageSize)-1);
    p=Math.min(max,p);
    if(section==="people")peoplePage=p;else historyPage=p;
    const nav=get("[data-"+section+"-pages]");
    nav.replaceChildren(action("prevPage",()=>{if(section==="people")peoplePage--;else historyPage--;paintPanels();},p===0),
      item("span",t("pageCount",{page:p+1,pages:max+1})),action("nextPage",()=>{if(section==="people")peoplePage++;else historyPage++;paintPanels();},p===max));
    nav.hidden=total<=pageSize;
    return p;
  }
  function paintPeople(){
    const term=search.value.trim().toLocaleLowerCase();
    const all=(state?.people??[]).filter(p=>!term||(p.name+" "+p.id+" "+(p.department||"")).toLocaleLowerCase().includes(term));
    const p=page("people",all.length);
    peopleTable.replaceChildren();
    const winners=new Set(state?.history.flatMap(d=>d.winners.map(w=>w.id)));
    for(const person of all.slice(p*pageSize,(p+1)*pageSize)){
      const row=document.createElement("tr"),ops=document.createElement("div");ops.className="event-row-actions";
      ops.append(action("edit",()=>{editingPerson=person.id;personId.value=person.id;personName.value=person.name;personDept.value=person.department||"";paintPanels();personName.focus();},blocked()),
        action("remove",async()=>{if(await question("removePerson","removePersonNote","remove"))await transact(s=>ledger.deletePerson(person.id,s.revision),"removed");},blocked()||winners.has(person.id)));
      columns(row,[person.id,person.name,person.department||"—",ops]);peopleTable.append(row);
    }
    get("[data-people-count]").textContent=t("peopleCount",{n:all.length});
    get("[data-people-empty]").hidden=all.length!==0;
    personId.readOnly=!!editingPerson;personSubmit.textContent=t(editingPerson?"saveChanges":"addPerson");
    get("[data-person-actions]").hidden=!editingPerson;
  }
  function paintPrizes(){
    const all=state?.prizes??[];prizesTable.replaceChildren();
    get("[data-prizes-empty]").hidden=all.length>0;get("[data-add-default-prizes]").hidden=all.length>0;
    for(const p of all){
      const n=(state?.history??[]).filter(d=>d.prize.id===p.id).reduce((total,d)=>total+d.winners.length,0);
      const row=document.createElement("tr"),ops=document.createElement("div");ops.className="event-row-actions";
      ops.append(action("edit",()=>{editingPrize=p.id;prizeName.value=p.name;prizeLimit.value=String(p.capacity??"");pBatch.value=String(p.batchSize??1);pBonus.checked=!!p.bonus;paintPanels();prizeName.focus();},blocked()),
        action("remove",async()=>{if(await question("removePrize","removePrizeNote","remove"))await transact(s=>ledger.deletePrize(p.id,s.revision),"removed");},blocked()||n>0));
      columns(row,[p.name+(p.bonus?" · "+t("bonusLabel"):""),p.capacity===undefined?t("unlimited"):String(p.capacity),String(n),String(p.batchSize??1),ops]);prizesTable.append(row);
    }
    get("[data-prize-save]").textContent=t(editingPrize?"saveChanges":"addPrize");get("[data-prize-actions]").hidden=!editingPrize;
  }
  function paintHistory(){
    const all=[...(state?.history??[])].reverse().flatMap(d=>d.winners.map((w,i)=>({d,w,i})));
    const p=page("history",all.length);historyTable.replaceChildren();
    for(const {d,w,i} of all.slice(p*pageSize,(p+1)*pageSize)){
      const row=document.createElement("tr"),ts=d.confirmedAt?new Date(d.confirmedAt):null;
      columns(row,[d.prize.name,String(i+1),w.id,w.name,w.department||"—",ts&&!Number.isNaN(ts.valueOf())?ts.toLocaleString(language()):"—"]);
      historyTable.append(row);
    }
    get("[data-history-empty]").hidden=all.length!==0;
    get("[data-history-count]").textContent=t("historyCount",{n:all.length});
    get<HTMLButtonElement>("[data-export-history]").disabled=!all.length;
  }
  function paintImport(){
    preview.hidden=!importName;preview.replaceChildren();
    if(!importName)return;
    preview.append(item("strong",importName));
    if(importLoading){preview.append(item("p",t("importReading")));return;}
    if(importIssues.length){
      preview.append(item("p",t("importInvalid")));
      const list=document.createElement("ul");list.className="event-list";
      for(const error of importIssues.slice(0,25))list.append(item("li",error));preview.append(list);
      return;
    }
    if(!importRows)return;
    preview.append(item("p",t("importReview",{n:importRows.length})));
    const list=document.createElement("ul");list.className="event-list";
    for(const row of importRows.slice(0,6))list.append(item("li",[row.id,row.name,row.department].filter(Boolean).join(" · ")));
    preview.append(list);
    const ops=document.createElement("div");ops.className="event-row-actions";
    if(state?.people.length)ops.append(action("importAdd",()=>void commitImport(false),blocked()));
    ops.append(action(state?.people.length?"importReplace":"importApply",()=>void commitImport(true),blocked()||!!state?.history.length));
    preview.append(ops);
  }
  function paintPanels(){
    for(const pane of nodes("[data-event-section]"))pane.hidden=pane.dataset.eventSection!==activeTab;
    for(const tab of nodes("[data-event-tab]"))tab.setAttribute("aria-pressed",String(tab.dataset.managerTab===activeTab));
    for(const form of nodes<HTMLFieldSetElement>("[data-event-edit-fields]"))form.disabled=blocked();
    paintNote();
    // Avoid rebuilding all tables during motion or when managing on one tab.
    if(panel.hidden)return;
    if(activeTab==="people"){paintPeople();paintImport();}
    if(activeTab==="prizes")paintPrizes();
    if(activeTab==="history")paintHistory();
  }
  function resetPerson(){editingPerson="";personForm.reset();paintPanels();}
  function resetPrize(){editingPrize="";prizeForm.reset();paintPanels();}
  get("[data-person-reset]").addEventListener("click",resetPerson);
  get("[data-prize-reset]").addEventListener("click",resetPrize);
  search.addEventListener("input",()=>{peoplePage=0;paintPanels();});
  personForm.addEventListener("submit",async event=>{
    event.preventDefault();
    const p:Person={id:personId.value.trim(),name:personName.value.trim(),department:personDept.value.trim()};
    if(await transact(s=>editingPerson?ledger.savePerson(p,s.revision):ledger.addPeople([p],s.revision),"saved"))resetPerson();
  });
  prizeForm.addEventListener("submit",async event=>{
    event.preventDefault();
    let entry:Prize;
    try{entry={id:editingPrize||qId("prize"),name:prizeName.value.trim(),capacity:prizeLimit.value?Number(prizeLimit.value):undefined,
      batchSize:Number(pBatch.value),bonus:pBonus.checked};}
    catch(error){fail(error);return;}
    if(await transact(s=>ledger.savePrize(entry,s.revision),"saved"))resetPrize();
  });
  get("[data-add-default-prizes]").addEventListener("click",()=>{
    void transact(async s=>{
      if(s.prizes.length)return s;
      for(const [key,target,chunk] of [["first",1,1],["second",3,3],["third",5,5]] as const)
        s=await ledger.savePrize({id:qId("prize"),name:t(key),capacity:target,batchSize:chunk},s.revision);
      return s;
    },"saved");
  });
  get("[data-roster-template]").addEventListener("click",()=>downloadXlsx(templateXlsx(language()),"roster-template.xlsx"));
  get("[data-export-history]").addEventListener("click",()=>{
    if(!state?.history.length)return;
    try{downloadXlsx(historyFromDraws(state.history,language()),"confirmed-winners.xlsx");}catch(error){fail(error);}
  });
  let importTurn=0,importFile:File|null=null;
  async function parseFile(f:File){
    const turn=++importTurn;importName=f.name;importLoading=true;importRows=null;importIssues=[];paintPanels();
    try{
      const parsed=await readRosterXlsx(f,language());
      if(turn!==importTurn)return;
      importIssues=parsed.errors;importRows=parsed.rows.length?parsed.rows:null;
      if(!importRows&&!importIssues.length)importIssues=[t("importEmpty")];
    }catch{if(turn===importTurn)importIssues=[t("importInvalid")];}
    finally{if(turn===importTurn){importLoading=false;paintPanels();}}
  }
  files.addEventListener("change",()=>{
    const f=files.files?.[0];if(!f)return;
    importFile=f;void parseFile(f);
  });
  async function commitImport(replace:boolean){
    if(blocked()||!importRows)return;
    const rows=importRows;
    if(replace&&state?.people.length&&!await question("importReplace","replaceCaution","importReplace"))return;
    if(await transact(s=>replace?ledger.replacePeople(rows,s.revision):ledger.addPeople(rows,s.revision),"imported",{n:rows.length})){
      files.value="";importName="";importRows=null;importIssues=[];importFile=null;peoplePage=0;paintPanels();
    }
  }
  mode.addEventListener("change",async()=>{
    const chosen=mode.value==="live";
    if(working||state?.pending||bridge?.busy()){updateStage();return;}
    if(chosen&&!state)await refresh();
    if(chosen&&(!state||failed)){isLive=false;updateStage();return;}
    isLive=chosen;lastModeSelect=chosen;savePref(liveKey,chosen?"live":"demo");setNotice("");paintPrizeOptions(true);updateStage();
  });
  prize.addEventListener("change",()=>{liveChoice=prize.value;setNotice("");paintPrizeOptions(true);updateStage();});
  count.addEventListener("input",()=>{setNotice("");updateStage();});
  view.addEventListener(localeEvent,()=>{
    paintPrizeOptions();updateStage();if(importIssues.length&&importFile)void parseFile(importFile);paintPanels();
  });
  window.addEventListener("focus",()=>void refresh());
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refresh();});
  async function begin(){
    if(!state||!ready())return null;
    working=true;setNotice("");updateStage();
    try{const latest=await ledger.begin(prize.value,Number(count.value),state.revision);showState(latest,true);return latest.pending;}
    catch(error){try{showState(await ledger.read(),true);}catch{}fail(error);return null;}
    finally{working=false;paintPrizeOptions();updateStage();}
  }
  async function end(draw:Draw,decision:"confirm"|"cancel"){
    if(working)return false;
    if(decision==="cancel"&&!await question("cancelDraw","cancelDrawNote","cancelDraw"))return false;
    working=true;setNotice("");updateStage();
    try{
      const next=await ledger[decision](draw.id);showState(next,true);
      isLive=lastModeSelect||isLive;return true;
    }catch(error){
      try{const latest=await ledger.read();showState(latest,true);if(latest.pending?.id!==draw.id){fail(error);return true;}}catch{}
      fail(error);return false;
    }finally{working=false;paintPrizeOptions();updateStage();}
  }
  updateStage();void refresh();
  return {setBridge(value:Bridge){bridge=value;updateStage();if(state?.pending&&!bridge.busy())bridge.resume(state.pending);},
    isLive:()=>isLive,ready,begin,end,updateStage,editing:()=>!panel.hidden||confirm.open,
    volume:()=>Number(volume.value)/100};
}
