/* The language preference is independent of the current draw and its roster. */
const stageLanguageKey="stage-preview-language";
let stageLanguage="en",stageHanReady=false;
const stageLocaleEvent="stage-language-change";
function stageText(key,data={},locale=stageLanguage){
  return (stageMessages[locale]?.[key]??stageMessages.en[key]??"").replace(/\{(\w+)\}/g,(_,word)=>String(data[word]??""));
}
function stageCountText(n){
  return stageText(n===1?"oneWinner":n>5?"batch":"winners",{n});
}
function stagePrizeText(id){
  return ["first","second","third"].includes(id)?stageText(id):"";
}
function installStageLanguage(view){
  const picker=view.querySelector("[data-stage-language]");
  function translate(){
    document.documentElement.lang=stageLanguage;
    document.title=stageText("page");
    picker.value=stageLanguage;
    view.querySelectorAll("[data-stage-text]").forEach(node=>{node.textContent=stageText(node.dataset.stageText);});
    view.querySelectorAll("[data-stage-aria]").forEach(node=>{node.setAttribute("aria-label",stageText(node.dataset.stageAria));});
    view.querySelectorAll("[data-stage-count-text]").forEach(node=>{node.textContent=stageCountText(Number(node.value));});
    view.dispatchEvent(new Event(stageLocaleEvent));
  }
  try{
    if(localStorage.getItem(stageLanguageKey)==="zh-CN")stageLanguage="zh-CN";
  }catch{stageLanguage="en";}
  picker.addEventListener("change",()=>{
    stageLanguage=picker.value==="zh-CN"?"zh-CN":"en";
    try{localStorage.setItem(stageLanguageKey,stageLanguage);}catch{}
    translate();
  });
  translate();
  // Warm the embedded glyphs before the LED needs the Canvas font. If a
  // browser rejects the embedded face, the local system fonts still work.
  if(document.fonts){
    const sample=stageMessages["zh-CN"].first+stageMessages["zh-CN"].second+stageMessages["zh-CN"].third+stageMessages["zh-CN"].joy;
    document.fonts.load('700 34px "Stage Han"',sample).catch(()=>{}).then(()=>{
      stageHanReady=true;
      if(stageLanguage==="zh-CN")view.dispatchEvent(new Event(stageLocaleEvent));
    });
  }else stageHanReady=true;
}
