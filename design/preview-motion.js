/* Controls usable without a WebGL renderer (for example when showing its static fallback). */
function installPresenterChrome(view){
  const menu=view.querySelector(".host-console"),summary=menu.querySelector("summary");
  const full=view.querySelector("[data-stage-fullscreen]"),note=view.querySelector("[data-stage-fullscreen-status]");
  const target=document.documentElement;
  const allowed=()=>document.fullscreenEnabled&&typeof target.requestFullscreen==="function";
  let failed=false;
  function refresh(){
    const enabled=allowed(),on=Boolean(document.fullscreenElement);
    full.disabled=!enabled;
    full.textContent=stageText(on?"exitFullscreen":"fullscreen");
    full.setAttribute("aria-pressed",String(on));
    note.textContent=stageText(!enabled?"fullscreenUnsupported":failed?"fullscreenFailed":"");
    note.hidden=enabled&&!failed;
  }
  full.addEventListener("click",async()=>{
    if(!allowed())return;
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await target.requestFullscreen();
      failed=false;refresh();
    }catch{
      failed=true;refresh();
    }
  });
  document.addEventListener("fullscreenchange",refresh);
  view.addEventListener(stageLocaleEvent,refresh);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&menu.open&&!event.defaultPrevented){
      menu.open=false;summary.focus({preventScroll:true});
    }
  });
  refresh();
}
/* Playback-only stage director. Phase 2 remains available beside the
   independent Phase 3 sample demonstration, never at the same time. */
function playStagePreview(canvas,renderer,scene,camera,ballMeshes){
  const ui=canvas.closest(".show");
  const pause=ui.querySelector("[data-stage-pause]");
  const mix=ui.querySelector("[data-stage-mix]");
  const status=ui.querySelector("[data-stage-status]");
  const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused=preference.matches,mixTime=0,elapsed=0,previous=null,frame=0,settling=false;
  const stepDrum=newDrumMotion(ballMeshes),cueSeconds=5.8;
  const cameraRest=camera.position.clone();
  let demo,holdDrawFrame=false;
  function renderCues(cue,mixing=false){
    const still=preference.matches;
    stageDrawCamera(canvas,camera,cameraRest,cue);
    const prize=cue?.roundName??stagePrizeText(cue?.round);
    stageRoundScreen(scene,prize,cue?.ledView);
    if(cue?.ledView){
      const layout=cue.ledView.batch?"batch":"individual",page=String(cue.ledView.page),rows=String(cue.ledView.rows.length);
      if(canvas.dataset.ledLayout!==layout)canvas.dataset.ledLayout=layout;
      if(canvas.dataset.ledPage!==page)canvas.dataset.ledPage=page;
      if(canvas.dataset.ledRows!==rows)canvas.dataset.ledRows=rows;
    }else if(canvas.dataset.ledLayout){
      delete canvas.dataset.ledLayout;delete canvas.dataset.ledPage;delete canvas.dataset.ledRows;
    }
    if(prize)canvas.dataset.screenRound=prize;else delete canvas.dataset.screenRound;
    hostMotion(scene,elapsed,mixing,still,cue);
    stageLightMotion(scene,elapsed,mixing,still,cue);
    renderer.render(scene,camera);
  }
  function reflect(){
    const inDemo=demo?.active()??false;
    pause.textContent=stageText(paused?"resume":"pause");
    pause.setAttribute("aria-pressed",String(paused));
    pause.disabled=inDemo;
    mix.disabled=inDemo||paused||mixTime>0||settling;
    mix.setAttribute("aria-busy",String(inDemo||mixTime>0||settling));
    status.textContent=stageText(inDemo?"demoRunning":paused?"motionPaused":mixTime>0?
      "testMixing":settling?"testSettling":"motionReady");
    canvas.dataset.previewState=inDemo?"demo":paused?"paused":mixTime>0?"mixing":settling?"settling":"idle";
    demo?.availability();
  }
  function setPaused(){
    if(demo.active())return;
    paused=!paused;previous=null;reflect();
  }
  function startMix(){
    if(demo.active()||paused||mixTime>0||settling)return;
    mixTime=cueSeconds;reflect();
  }
  function reducedMotion(event){
    if(!event.matches)return;
    paused=true;mixTime=0;settling=false;previous=null;
    if(demo.active())demo.reduce();else stepDrum(0,false,true);
    renderCues(demo.currentCue());reflect();
  }
  function resetClock(){previous=null;}
  function reflectLanguage(){reflect();renderCues(demo.currentCue(),mixTime>0);}
  demo=installDemoDraw(canvas,scene,ballMeshes,{
    available:()=>mixTime===0&&!settling,reduced:()=>preference.matches,
    screenChanged(){renderCues(demo?.currentCue());},
    changed(){
      reflect();
      if(!demo?.active())renderCues(null);
    }
  });
  function render(now){
    frame=requestAnimationFrame(render);
    if(document.hidden||paused&&!demo.active()){previous=null;return;}
    if(previous!==null&&now-previous<30)return;
    const seconds=previous===null?0:(now-previous)/1000;previous=now;
    if(demo.active()){
      const dt=Math.min(.24,seconds);elapsed+=dt;
      const cue=demo.tick(dt);
      if(!cue?.hold||!holdDrawFrame)renderCues(cue);
      holdDrawFrame=!!cue?.hold;
      return;
    }
    holdDrawFrame=false;
    const dt=Math.min(.10,seconds);elapsed+=dt;
    const oldMix=mixTime>0,oldSettle=settling;
    if(oldMix)mixTime=Math.max(0,mixTime-dt);
    settling=!!stepDrum(dt,oldMix,false);
    if(oldMix!==(mixTime>0)||oldSettle!==settling)reflect();
    renderCues(null,mixTime>0);
  }
  ui.dataset.motionReady="true";
  pause.addEventListener("click",setPaused);
  mix.addEventListener("click",startMix);
  preference.addEventListener("change",reducedMotion);
  document.addEventListener("visibilitychange",resetClock);
  ui.addEventListener(stageLocaleEvent,reflectLanguage);
  reflect();
  frame=requestAnimationFrame(render);
  return ()=>{
    cancelAnimationFrame(frame);demo.dispose();disposeRoundScreen(scene);
    pause.removeEventListener("click",setPaused);mix.removeEventListener("click",startMix);
    preference.removeEventListener("change",reducedMotion);
    document.removeEventListener("visibilitychange",resetClock);
    ui.removeEventListener(stageLocaleEvent,reflectLanguage);
  };
}
