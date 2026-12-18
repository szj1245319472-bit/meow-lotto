/* Phase 3. The sample names belong to the physical, numbered scene balls.
   Nothing here reads a real list or can change the formal draw controls. */
const demoNames=new Map([
  [9,"Maya Chen"],[5,"Leo Park"],[12,"Nora Lin"],[23,"Eli Hale"],
  [2,"Jamie Reed"],[16,"Avery Shaw"],[7,"Riley Hart"],[20,"Robin Kim"],
  [4,"Sam Silva"],[26,"Alex Vale"],[18,"Taylor Moss"]
]);
const demoRampLine=[
  [0,.428,2.040,.423],[.009,.398,2.195,.416],[.112,.295,2.430,.386],
  [.263,.185,2.635,.358],[.350,.145,2.758,.336],[.350,.145,2.837,.336]
];
const demoEase=t=>t*t*(3-2*t);
const demoClamp=t=>Math.max(0,Math.min(1,t));
function demoOutlet(hardware){
  const {root,gatePieces,iron,brass,dark}=hardware;
  const ramp=ce(root);ramp.name="Demo visible exit ramp";
  const ring=ce(root);ring.name="Demo drum selection collar";
  const points=demoRampLine.map(([x,y,z,w])=>[[x-w,y,z],[x+w,y,z]]);
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1];
    yn(ramp,dark,[a[0],a[1],b[1],b[0]],quadIX,quadUV);
    for(let j=0;j<2;j++){
      const p=a[j],q=b[j];
      tn(ramp,brass,[p[0],p[1]+.054,p[2]],[q[0],q[1]+.054,q[2]],.034,.033,6);
    }
  }
  retroBox(ramp,iron,.350,.126,2.866,.716,.095,.065);
  retroBox(ramp,dark,.350,.072,2.753,.66,.139,.26);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    tn(ring,brass,[.274*Math.cos(a),1.668,drumOrigin[2]+.274*Math.sin(a)],
      [.274*Math.cos(b),1.668,drumOrigin[2]+.274*Math.sin(b)],.023,.023,5);
  }
  ramp.visible=ring.visible=false;
  return {ramp,ring,gate(open){for(const part of gatePieces)if(part)part.visible=!open;}};
}
function demoShuffle(list){
  const copy=list.slice();
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
function demoPath(points){
  const starts=[0];
  for(let i=1;i<points.length;i++)starts[i]=starts[i-1]+points[i].distanceTo(points[i-1]);
  const length=starts.at(-1);
  return t=>{
    const d=demoClamp(t)*length;
    let i=1;while(i<starts.length-1&&starts[i]<d)i++;
    return points[i-1].clone().lerp(points[i],(d-starts[i-1])/Math.max(1e-9,starts[i]-starts[i-1]));
  };
}
function demoFindBall(candidates){
  const {walls,inner}=roundDrum(),[cx,cy,cz]=drumOrigin;
  // Ball meshes are only removed after their own trip. Route a physically
  // accessible sample first so a name card can never precede its actual ball.
  for(const item of candidates){
    const {mesh,r}=item,others=candidates.filter(e=>e!==item);
    function pointClear(p,inGlass){
      const x=p.x-cx,y=p.y-cy,z=p.z-cz;
      if(inGlass&&x*x+y*y+z*z>(inner-r)**2)
        for(const [nx,ny,nz,w] of walls)if(nx*x+ny*y+nz*z+w<r-.008)return false;
      for(const b of others)if(p.distanceToSquared(b.mesh.position)<(r+b.r-.007)**2)return false;
      return true;
    }
    function lineClear(a,b,inGlass){
      const count=Math.max(2,Math.ceil(a.distanceTo(b)/.047)),p=a.clone();
      for(let i=1;i<=count;i++)if(!pointClear(p.copy(a).lerp(b,i/count),inGlass))return false;
      return true;
    }
    const start=mesh.position.clone();
    for(const dz of [0,-.09,.09,-.17,.17]){
      const end=new L(0,1.846,cz+dz),below=new L(0,1.438,cz+dz);
      if(!lineClear(end,below,false))continue;
      if(lineClear(start,end,true))return {item,path:[start,end]};
      for(const h of [2.36,2.62,2.91]){
        for(const [f,z] of [[1,1],[.72,.85],[.88,.55],[.59,.78]]){
          const p=new L(start.x*f,Math.max(start.y+.27,h),cz+(start.z-cz)*z);
          const q=new L(0,Math.max(2.57,h),cz+dz);
          if(lineClear(start,p,true)&&lineClear(p,q,true)&&lineClear(q,end,true))return {item,path:[start,p,q,end]};
        }
      }
    }
  }
  return null;
}
function installDemoDraw(canvas,scene,ballMeshes,hooks){
  const view=canvas.closest(".show"),panel=view.querySelector(".host-console");
  const summary=panel.querySelector("summary"),start=view.querySelector("[data-demo-start]");
  const qty=view.querySelector("[data-demo-count]"),prize=view.querySelector("[data-demo-prize]");
  const roster=view.querySelector("[data-demo-roster]"),toggle=view.querySelector("[data-demo-sound]");
  const soundStatus=view.querySelector("[data-demo-sound-status]");
  const hud=view.querySelector("[data-demo-hud]"),progress=hud.querySelector("[data-demo-progress]");
  const round=hud.querySelector("[data-demo-round]");
  const cards=hud.querySelector("[data-demo-results]"),confirm=hud.querySelector("[data-demo-confirm]");
  const ledPager=hud.querySelector("[data-led-pager]"),ledInput=hud.querySelector("[data-led-page]");
  const ledPrev=hud.querySelector("[data-led-prev]"),ledNext=hud.querySelector("[data-led-next]");
  const ledPages=hud.querySelector("[data-led-page-count]"),ledStatus=hud.querySelector("[data-led-page-status]");
  const cancel=hud.querySelector("[data-live-cancel]"),volumeControl=view.querySelector("[data-live-volume]"),formal=stageFormal;
  const confetti=view.querySelector("[data-demo-confetti]"),hardware=demoMachineHardware.get(scene);
  if(!hardware)throw Error("Demo outlet could not be initialized");
  let soundKey="";
  function reflectSound(){soundStatus.textContent=stageText(soundKey);soundStatus.hidden=!soundKey;}
  const pipe=demoOutlet(hardware),audio=createDrawSound(key=>{soundKey=key;reflectSound();},toggle.checked,formal.volume());
  const balls=ballMeshes.map(mesh=>{
    const number=Number(mesh.name.replace("Numbered ball ",""));
    return {mesh,number,name:demoNames.get(number),r:mesh.geometry.parameters.radius,
      p:mesh.position.clone(),q:mesh.quaternion.clone()};
  });
  const completeRoster=balls.every(ball=>ball.name)&&new Set(balls.map(x=>x.number)).size===balls.length;
  let state="ready",phaseClock=0,total=0,batch=false,reduced=false,tries=0;
  let pool=[],revealed=[],selected=null,mixer=null,elapsed=0,currentRound="",completed=false;
  let focusShot=0,railLift=0,wideFrom=0,wideLift=0,progressKey="",progressData={};
  let liveDraw=null,launching=false,deciding=false,restored=false,livePicks=[];
  let ledPage=1,ledView=null;
  const showCount=()=>liveDraw&&batch?Math.min(6,total):total;
  const chooseCard=item=>liveDraw?livePicks[revealed.length]:item;
  const isBusy=()=>state!=="ready"||launching||deciding;
  const pullSeconds=.48;
  const axis=new L(),next=new L(),turn=balls[0].q.clone(),forward=balls[0].q.clone().set(0,0,0,1);
  function reflectProgress(){
    const n=progressData.n;
    const winners=stageText(liveDraw?(n===1?"liveCountOne":"liveCount"):(n===1?"sampleWin":"sampleWins"),{n});
    progress.textContent=stageText(progressKey,{...progressData,winners});
  }
  function setProgress(key,data={}){
    progressKey=key;progressData=data;reflectProgress();
  }
  function reflectLocale(){
    roster.textContent=stageText("entrantCount",{n:balls.length});
    const prize=liveDraw?.prize.name??stagePrizeText(currentRound);
    round.textContent=prize;
    hud.setAttribute("aria-label",stageText(liveDraw?"liveResults":prize?"roundResults":"results",{prize}));
    cards.setAttribute("aria-label",stageText(liveDraw?"liveWinnerList":"sampleWinners"));
    confirm.textContent=stageText(liveDraw?"liveConfirm":"reset");
    for(const li of cards.children)li.firstElementChild.setAttribute("aria-label",stageText(liveDraw?"liveOrder":"ball",{n:li.dataset.ballNumber}));
    reflectSound();reflectProgress();reflectLedPager();
  }
  function reflectLedPager(){
    const pages=ledView?.pages??1;
    ledPager.hidden=pages<=1;ledInput.max=String(pages);ledInput.value=String(ledPage);
    ledPrev.disabled=ledPage<=1;ledNext.disabled=ledPage>=pages;
    ledPages.textContent=stageText("ledPages",{pages});
    const note=pages>1?stageText("ledPageStatus",{page:ledPage,pages}):"";
    if(note!==ledStatus.textContent)ledStatus.textContent=note;
  }
  function publishLed(){
    ledView=stageLedOutcome(revealed,batch,ledPage,total);ledPage=ledView?.page??1;
    reflectLedPager();
  }
  function clearLed(){ledPage=1;ledView=null;reflectLedPager();}
  function turnLed(page){
    if(!ledView?.batch||state!=="results"||deciding)return;
    const next=stageLedPage(page,ledView.pages);
    if(next===ledPage){reflectLedPager();return;}
    ledPage=next;publishLed();
    hooks.screenChanged?.();
  }
  const prevLed=()=>turnLed(ledPage-1),nextLed=()=>turnLed(ledPage+1),jumpLed=e=>{e.preventDefault();turnLed(ledInput.value);};
  function enter(phase,key,data){
    if(phase==="wide"){wideFrom=focusShot;wideLift=railLift;}
    state=phase;phaseClock=0;canvas.dataset.demoState=state;hud.dataset.state=state;
    if(key!==undefined)setProgress(key,data);
    hooks.changed();formal.updateStage();
  }
  function restore(){
    for(const ball of balls){ball.mesh.visible=true;ball.mesh.position.copy(ball.p);ball.mesh.quaternion.copy(ball.q);}
    pipe.ramp.visible=pipe.ring.visible=false;pipe.gate(false);
    delete canvas.dataset.outletBall;
  }
  function availability(){
    const busy=isBusy();
    start.disabled=busy||!completeRoster||!hooks.available()||(formal.isLive()&&!formal.ready());
    qty.disabled=prize.disabled=busy;
    start.setAttribute("aria-busy",String(busy));
  }
  function appendCard(item,collection=cards){
    const li=document.createElement("li"),tag=document.createElement("span"),name=document.createElement("span");
    li.dataset.ballNumber=String(item.number);
    tag.className="demo-number";tag.textContent=String(item.number).padStart(2,"0");tag.setAttribute("aria-label",stageText(liveDraw?"liveOrder":"ball",{n:item.number}));
    name.className="demo-name";name.dir="auto";if(!liveDraw)name.lang="en";name.textContent=item.name;
    if(liveDraw){
      const person=document.createElement("span"),info=document.createElement("small");
      person.className="demo-card-person";info.textContent=[item.id,item.department].filter(Boolean).join(" · ");
      person.append(name,info);li.append(tag,person);
    }else li.append(tag,name);
    collection.append(li);
  }
  function celebrate(){
    confetti.replaceChildren();
    if(reduced)return;
    const colors=["#ffdba5","#ffa07b","#fff0cc","#e0809e","#bdd0ff","#f1a980"];
    for(let i=0;i<62;i++){
      const p=document.createElement("i"),edge=i%2?-1:1,u=((i*61)%53)/53,v=((i*17+3)%61)/61;
      p.style.setProperty("--start",edge<0?"10.5%":"89.5%");
      p.style.setProperty("--dx",-edge*(-3+u*31)+"vw");
      p.style.setProperty("--dy",(-27-v*39)+"vh");
      p.style.setProperty("--drop",(5+(i*11)%18)+"vh");
      p.style.setProperty("--spin",((i%8+2)*edge*165)+"deg");
      p.style.setProperty("--t",(1.47+u*.81)+"s");
      p.style.setProperty("--d",((Math.floor(i/2)%11)*.022+(edge>0?stageConfettiReplyDelay:0))+"s");
      p.style.setProperty("--c",colors[i%colors.length]);
      confetti.append(p);
    }
  }
  function letConfirm(){
    confirm.disabled=cancel.disabled=false;
    if(!liveDraw&&(document.activeElement===progress||document.activeElement===summary||!view.contains(document.activeElement)))
      confirm.focus({preventScroll:true});
  }
  function results(key,data){
    if(liveDraw)revealed=livePicks.slice();
    const visibleBefore=cards.childElementCount,tail=document.createDocumentFragment();
    for(const item of revealed.slice(visibleBefore))appendCard(item,tail);
    cards.append(tail);publishLed();
    hud.dataset.large=String(revealed.length>8);
    if(batch)cards.tabIndex=0;else cards.removeAttribute("tabindex");
    completed=revealed.length===total;
    focusShot=railLift=0;
    if(completed&&!restored){
      if(!batch&&!reduced&&visibleBefore<total&&key!=="liveEffectsPaused")audio.reveal(total-1);
      audio.result(batch,reduced);celebrate();
    }
    pipe.gate(false);
    confirm.hidden=false;cancel.hidden=!liveDraw;
    confirm.disabled=cancel.disabled=completed&&!reduced&&!restored;
    enter("results",key??(liveDraw?"liveReadyResult":"readyResult"),data??{n:revealed.length});
    if(window.gsap&&liveDraw&&!reduced&&!restored)window.gsap.fromTo(cards,{opacity:.45},{duration:.32,opacity:1,clearProps:"opacity",ease:"power1.out"});
    if(!confirm.disabled)letConfirm();
  }
  function currentCue(){
    if(state==="ready")return null;
    if(state==="results"){
      return {kind:completed&&!restored?"cheer":"focus",complete:completed&&!restored,hold:reduced||restored||phaseClock>3.45,time:phaseClock,elapsed,round:currentRound,roundName:liveDraw?.prize.name,ledView,
        weight:reduced||!completed||restored?0:1-demoEase(demoClamp((phaseClock-2.0)/1.20)),scan:0,push:0,lift:0};
    }
    const pulling=state==="wide";
    // The final ejection is followed by a short, exact return to the original
    // framing before the result and the two full-body victory turns appear.
    const settleBack=pulling?1-demoEase(demoClamp(phaseClock/pullSeconds)):1;
    const intensity=demoEase(demoClamp(elapsed/.71))*settleBack;
    const scan=intensity*(state==="spin"||state==="nudge"?1:.67);
    return {kind:"focus",time:elapsed,elapsed,round:currentRound,roundName:liveDraw?.prize.name,ledView,weight:intensity,scan,
      push:focusShot,lift:railLift,protectRail:state==="exit"||state==="reveal"};
  }
  function stepCamera(dt){
    if(reduced||state==="ready"||state==="results"){focusShot=railLift=0;return;}
    if(state==="wide"){
      const left=1-demoEase(demoClamp(phaseClock/pullSeconds));
      focusShot=wideFrom*left;railLift=wideLift*left;return;
    }
    const roll=state==="exit"||state==="reveal",mix=state==="spin";
    const d=1-Math.exp(-dt*(mix?4.3:6.6));
    focusShot+=( (mix?demoEase(demoClamp(phaseClock/1.04)):roll?.29:.55)-focusShot)*d;
    railLift+=( (mix?.53:roll?1:.84)-railLift)*d;
  }
  function finishReduced(){
    if(!liveDraw){
      if(selected&&!revealed.includes(selected.item)){
        revealed.push(selected.item);if(!batch)appendCard(selected.item);
      }
      for(const item of pool){
        if(revealed.length>=total)break;
        if(revealed.includes(item))continue;
        revealed.push(item);if(!batch)appendCard(item);
      }
    }
    mixer?.dispose?.();audio.stop();audio.mode("silent");restore();
    results(liveDraw?(restored?"liveRestored":"liveReadyResult"):"stillResult");
  }
  function startSequence(draw=null,recover=false){
    const quantity=draw?draw.winners.length:Number(qty.value);
    if(!Number.isInteger(quantity)||quantity<1||!draw&&quantity>balls.length)return;
    audio.reset();clearLed();
    liveDraw=draw;restored=recover;
    livePicks=draw?draw.winners.map((p,i)=>({...p,number:i+1})): [];
    total=quantity;reduced=recover||hooks.reduced();batch=total>5;revealed=[];selected=null;tries=0;elapsed=0;
    focusShot=railLift=wideFrom=wideLift=0;completed=false;
    pool=demoShuffle(balls);restore();
    cards.replaceChildren();cards.scrollTop=0;confetti.replaceChildren();confirm.hidden=cancel.hidden=true;hud.hidden=false;
    hud.dataset.mode=batch?"batch":"individual";hud.dataset.kind=liveDraw?"live":"demo";
    currentRound=draw?draw.prize.id:prize.value;reflectLocale();
    panel.open=false;setProgress(draw?"liveStart":"startSample");progress.focus({preventScroll:true});
    if(reduced){finishReduced();return;}
    mixer=liveDraw?newFormalMixer(balls.map(x=>x.mesh),canvas):newDrumMotion(balls.map(x=>x.mesh),true);
    pipe.ring.visible=true;
    audio.mode("spin");audio.start();enter("spin",draw?"liveMix":"mixing");
  }
  async function begin(event){
    if(!event.isTrusted||start.disabled||isBusy()||!completeRoster||!hooks.available())return;
    audio.bootFromGesture();
    if(!formal.isLive()){startSequence();return;}
    launching=true;formal.updateStage();hooks.changed();
    let draw=null;
    try{draw=await formal.begin();}finally{launching=false;}
    if(draw)startSequence(draw);else{formal.updateStage();hooks.changed();}
  }
  function startExit(result){
    const {item,path}=result,gate=path.at(-1),r=item.r;
    pool=pool.filter(b=>b!==item);
    const across=demoRampLine.map(([x,y,z])=>new L(x,y+r,z));
    selected={item,approach:demoPath(path),interior:demoPath([gate,new L(0,1.416,gate.z),
      new L(0,1.04,.47),new L(0,.669,1.09),new L(0,.661,1.621)]),
      roll:demoPath([new L(0,.661,1.621),across[0],...across.slice(1,-1)])};
    pipe.ramp.visible=true;
    canvas.dataset.outletBall=String(item.number);
    enter("exit",liveDraw?(batch?"liveCollect":"livePick"):(batch?"collecting":"drawingBall"),{n:revealed.length+1,total});
  }
  function choose(){
    const result=demoFindBall(pool);
    if(result){tries=0;startExit(result);return;}
    if(++tries<=2){
      mixer=newDrumMotion(pool.map(x=>x.mesh),true);
      enter("nudge","aligning");
      return;
    }
    results(liveDraw?"liveEffectsPaused":revealed.length?"chutePartial":"chutePaused");
  }
  function put(position,optical=0){
    const ball=selected.item,mesh=ball.mesh,r=ball.r;
    next.copy(position).sub(mesh.position);
    const length=Math.hypot(next.x,next.z);
    if(length>1e-5){
      axis.set(next.z,0,-next.x).normalize();
      turn.setFromAxisAngle(axis,length/r);mesh.quaternion.premultiply(turn);
    }
    mesh.position.copy(position);
    if(optical>0)mesh.quaternion.slerp(forward,optical);
  }
  async function resolveResult(event,decision){
    const ctl=decision==="confirm"?confirm:cancel;
    if(!event.isTrusted||state!=="results"||ctl.disabled||deciding)return;
    const resetFocus=document.activeElement===ctl;
    audio.stop();
    if(liveDraw){
      deciding=true;confirm.disabled=cancel.disabled=true;formal.updateStage();
      let accepted=false;
      try{accepted=await formal.end(liveDraw,decision);}finally{deciding=false;}
      if(!accepted){letConfirm();return;}
    }
    restore();audio.reset();clearLed();confetti.replaceChildren();cards.replaceChildren();hud.hidden=true;confirm.hidden=cancel.hidden=true;
    pool=[];revealed=[];selected=null;mixer?.dispose?.();mixer=null;currentRound="";liveDraw=null;livePicks=[];restored=false;completed=false;focusShot=railLift=0;
    if(window.gsap)window.gsap.killTweensOf(cards);cards.style.removeProperty("opacity");
    enter("ready","");reflectLocale();
    if(resetFocus)start.focus({preventScroll:true});
  }
  const approve=event=>void resolveResult(event,"confirm"),reject=event=>void resolveResult(event,"cancel");
  function space(event){
    if(event.code!=="Space"||event.repeat||event.defaultPrevented||start.disabled||panel.open||formal.editing())return;
    const target=event.target;
    if(target instanceof HTMLElement&&target.closest("button,input,select,textarea,summary,a,[contenteditable]"))return;
    event.preventDefault();void begin(event);
  }
  function soundChanged(event){audio.enable(toggle.checked,event.isTrusted);}
  function volumeChanged(){audio.volume(formal.volume());}
  function hideAudio(){if(document.hidden)audio.suspend();}
  start.addEventListener("click",begin);confirm.addEventListener("click",approve);cancel.addEventListener("click",reject);
  toggle.addEventListener("change",soundChanged);volumeControl.addEventListener("input",volumeChanged);
  document.addEventListener("keydown",space);document.addEventListener("visibilitychange",hideAudio);
  view.addEventListener(stageLocaleEvent,reflectLocale);
  ledPrev.addEventListener("click",prevLed);ledNext.addEventListener("click",nextLed);ledPager.addEventListener("submit",jumpLed);
  canvas.dataset.demoState="ready";reflectLocale();
  formal.setBridge({busy:isBusy,resume:draw=>{if(!isBusy())startSequence(draw,true);},reflect:availability});
  return {
    availability,active:()=>state!=="ready",currentCue,
    reduce(){
      if(state==="ready")return;
      reduced=true;audio.stop();confetti.replaceChildren();focusShot=railLift=0;
      if(state==="results"){if(!deciding)letConfirm();return;}
      finishReduced();
    },
    tick(rawDt){
      if(state==="ready")return null;
      const dt=Math.min(.24,Math.max(0,rawDt)),was=phaseClock;elapsed+=dt;phaseClock+=dt;
      if(state==="spin"||state==="nudge"){
        mixer(Math.min(.19,dt*1.22),true,false);
        audio.clock();
        if(phaseClock>=(state==="spin"?3.12:.58)){
          audio.mode("silent");enter("settle",liveDraw?"liveSettle":"settling");
        }
      }else if(state==="settle"){
        const moving=mixer(dt,false,false);
        if(!moving||phaseClock>3.25)choose();
      }else if(state==="exit"){
        const t=phaseClock,a=batch?.31:.46,b=batch?.24:.35,c=batch?.53:.82;
        if(t<a)put(selected.approach(demoEase(demoClamp(t/a))));
        else if(t<a+b){
          pipe.gate(true);put(selected.interior(demoClamp((t-a)/b)));
        }else{
          pipe.gate(false);
          const q=demoClamp((t-a-b)/c),index=revealed.length;
          if(q<1)audio.roll(index,q,batch);
          put(selected.roll(1-(1-q)**1.37),q>.78?demoClamp((q-.78)*.80):0);
          if(q>=1){
            const item=selected.item;item.mesh.quaternion.copy(forward);
            const card=chooseCard(item);
            audio.park(index,batch);revealed.push(card);delete canvas.dataset.outletBall;
            if(revealed.length>=showCount())enter("wide",liveDraw?"liveReveal":"revealing");
            else{
              if(!batch){appendCard(card);publishLed();audio.reveal(index);}
              enter("reveal",liveDraw?(batch?"liveCollect":"liveRevealed"):(batch?"collecting":"revealed"),{n:card.number,name:card.name});
            }
          }
        }
      }else if(state==="reveal"&&phaseClock>=(batch?.15:.66)){
        selected.item.mesh.visible=false;selected=null;
        choose();
      }else if(state==="wide"&&phaseClock>=pullSeconds)results();
      else if(state==="results"){
        if(completed&&!reduced&&!restored&&!deciding){
          const left=was<stageCheerLandingTime(false)&&phaseClock>=stageCheerLandingTime(false);
          const right=was<stageCheerLandingTime(true)&&phaseClock>=stageCheerLandingTime(true);
          if(left)audio.land(false);
          if(right)audio.land(true,left?.105:0); // Still distinct if one slow frame crosses both landings.
        }
        if(confirm.disabled&&!deciding&&phaseClock>=stageCheerLandTime)letConfirm();
      }
      stepCamera(dt);
      return currentCue();
    },
    dispose(){
      mixer?.dispose?.();restore();audio.close();
      start.removeEventListener("click",begin);confirm.removeEventListener("click",approve);cancel.removeEventListener("click",reject);
      toggle.removeEventListener("change",soundChanged);volumeControl.removeEventListener("input",volumeChanged);
      document.removeEventListener("keydown",space);document.removeEventListener("visibilitychange",hideAudio);
      view.removeEventListener(stageLocaleEvent,reflectLocale);
      ledPrev.removeEventListener("click",prevLed);ledNext.removeEventListener("click",nextLed);ledPager.removeEventListener("submit",jumpLed);
    }
  };
}
