/* Production draw state machine + score, with deterministic stage/DOM stubs.
 * This verifies cue timing/counts without opening browser storage or using names. */
const fs=require("node:fs"),p=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
const base=p.join(__dirname,"../.."),source=name=>fs.readFileSync(p.join(base,name),"utf8");
const cat=source("cat-motion.js"),timing=cat.slice(cat.indexOf("const stageCheerLandTime"),cat.indexOf("function stageCheerKinetics"));
const realAudio=source("draw-audio.js"),realDraw=source("demo-draw.js");
const file=[timing,realAudio,source("led-results.js"),realDraw,`
const nativeScore=createDrawSound;
createDrawSound=(cb,on,vol)=>nativeScore(cb,on,vol,{Context:TestContext,hidden:()=>document.hidden,graphFactory:mockGraph,
  observe:(key,at,args)=>seen.push({key,at,args,cards:cardList.childElementCount,state:canvas.dataset.demoState})});
demoOutlet=()=>({gate(){},ramp:{},ring:{}});
demoFindBall=pool=>pool.length?{item:pool[0],path:[pool[0].mesh.position.clone(),new L(0,1.8,.1)]}:null;
controller=installDemoDraw(canvas,{},meshes,{changed(){},available:()=>true,reduced:()=>reduce,screenChanged:()=>signal.push("led-redraw")});
`].join("\n");
class V{
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){Object.assign(this,{x,y,z});return this;}
  clone(){return new V(this.x,this.y,this.z);}
  copy(q){return this.set(q.x,q.y,q.z);}
  lerp(v,t){return this.set(this.x+(v.x-this.x)*t,this.y+(v.y-this.y)*t,this.z+(v.z-this.z)*t);}
  sub(v){return this.set(this.x-v.x,this.y-v.y,this.z-v.z);}
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}
  normalize(){return this;}
}
class Q{
  clone(){return new Q();} set(){return this;} copy(){return this;} setFromAxisAngle(){return this;}
  premultiply(){return this;} slerp(){return this;}
}
function harness(options={}){
  const seen=[],signal=[],time={t:0},doc={hidden:false,activeElement:null},events=new Map;
  function el(fragment=false){
    return {fragment,dataset:{},style:{setProperty(){},removeProperty(){}},children:[],textContent:"",
      hidden:false,disabled:false,checked:true,value:"",
      get firstElementChild(){return this.children[0];},get childElementCount(){return this.children.length;},
      querySelector(s){return get(s);},closest(){return get(".show");},contains(){return true;},
      append(...nodes){for(const n of nodes)if(n.fragment)this.children.push(...n.children);else this.children.push(n);},
      replaceChildren(){this.children=[];},setAttribute(){},removeAttribute(){},focus(){doc.activeElement=this;},
      listeners:new Map,addEventListener(k,cb){this.listeners.set(k,cb);},removeEventListener(){},
      fire(k,e={isTrusted:true}){return this.listeners.get(k)?.(e);}
    };
  }
  function get(s){if(!events.has(s))events.set(s,el());return events.get(s);}
  const canvas=get("canvas"),start=get("[data-demo-start]"),cardList=get("[data-demo-results]");
  const qty=get("[data-demo-count]"),toggle=get("[data-demo-sound]"),confirm=get("[data-demo-confirm]"),cancel=get("[data-live-cancel]");
  const ledNext=get("[data-led-next]"),ledPrev=get("[data-led-prev]"),ledPager=get("[data-led-pager]"),ledInput=get("[data-led-page]");
  qty.value=String(options.count??3);toggle.checked=options.on??true;
  class TestContext{
    constructor(){signal.push("context");this.state=options.suspend?"suspended":"running";}
    get currentTime(){return time.t;}
    resume(){return new Promise(r=>{this.unpause=()=>{this.state="running";r();};options.unpause=this.unpause;});}
    close(){this.state="closed";return Promise.resolve();}
  }
  const graph=new Proxy({stop(){signal.push("cleared");},volume(v){signal.push("gain:"+v);}},
    {get(o,k){return o[k]??(()=>{});}});
  const staff=Array.from({length:options.count??3},(_,i)=>({id:"synthetic-"+i,name:"Synthetic "+i}));
  const formal={isLive:()=>Boolean(options.live),volume:()=>options.volume??.58,
    ready:()=>true,editing:()=>false,begin:async()=>({id:"synthetic-draw",prize:{id:"sample",name:"Sample"},winners:staff}),
    end:async(_,decision)=>{signal.push(decision);return true;},
    updateStage(){this.bridge?.reflect();},setBridge(b){this.bridge=b;b.reflect();}
  };
  const sandbox={window:{},document:{
    get hidden(){return doc.hidden;},get activeElement(){return doc.activeElement;},
    addEventListener:(...x)=>get("document").addEventListener(...x),removeEventListener(){},
    createElement:()=>el(),createDocumentFragment:()=>el(true)
  },L:V,stageLocaleEvent:"locale",stageText:(k)=>k,stagePrizeText:()=>"Sample",stageFormal:formal,
  demoMachineHardware:{get:()=>({})},newFormalMixer:()=>()=>false,newDrumMotion:()=>()=>false,
  canvas,cardList,seen,signal,controller:null,reduce:Boolean(options.reduced),TestContext,mockGraph:()=>graph,
  meshes:[9,5,12,23,2,16,7,20,4,26,18].map(number=>({name:"Numbered ball "+number,position:new V(0,2,.1),
    quaternion:new Q(),geometry:{parameters:{radius:.22}}}))};
  vm.runInNewContext(file,sandbox);
  const step=(n=1,dt=.05)=>{for(let i=0;i<n;i++){time.t+=dt;sandbox.controller.tick(dt);}};
  const until=(predicate,max=1600,dt=.05)=>{for(let i=0;i<max&&!predicate();i++)step(1,dt);assert.ok(predicate());};
  return {canvas,start,confirm,cancel,cardList,toggle,seen,signal,step,until,sandbox,formal,ledNext,ledPrev,ledPager,ledInput,
    hide(){doc.hidden=true;get("document").fire("visibilitychange");},show(){doc.hidden=false;get("document").fire("visibilitychange");},
    cues:key=>seen.filter(x=>x.key===key)};
}
function count(h,key,n){assert.equal(h.cues(key).length,n,key);}
function near(a,b,eps=.003){assert.ok(Math.abs(a-b)<=eps,a+" != "+b);}
function runEnd(h,dt=.05){
  h.until(()=>h.canvas.dataset.demoState==="results",1600,dt);
  h.step(35,.05);
}
(async()=>{
  for(const test of [{count:1},{count:3},{count:5},{count:4,live:true}]){
    const h=harness(test);
    assert.equal(h.signal.length,0);
    await h.start.fire("click",{isTrusted:false});count(h,"machine",0);
    await h.start.fire("click");await h.start.fire("click");
    assert.equal(h.sandbox.controller.currentCue().ledView,null);
    if(test.count>1){
      h.until(()=>h.cardList.childElementCount===1);
      assert.equal(h.sandbox.controller.currentCue().ledView.rows.length,1,"LED must not pre-reveal");
    }
    runEnd(h);
    assert.equal(h.cardList.childElementCount,test.count);
    assert.equal(h.sandbox.controller.currentCue().ledView.rows.length,test.count);
    count(h,"machine",1);count(h,"glass",3);count(h,"roll",test.count*2);
    count(h,"parked",test.count);count(h,"revealed",test.count);count(h,"batch",0);count(h,"confetti",2);count(h,"cat",2);
    h.cues("roll").forEach(c=>assert.equal(c.state,"exit"));
    h.cues("revealed").forEach((c,i)=>assert.equal(c.cards,i+1));
    h.cues("glass").forEach((c,i)=>near(c.at-h.cues("machine")[0].at,[.122,.265,.412][i]));
    near(h.cues("confetti")[1].at-h.cues("confetti")[0].at,.14);
    const at=h.cues("confetti")[0].at;
    near(h.cues("cat")[0].at-at,1.099,.056);near(h.cues("cat")[1].at-at,1.202,.056);
    assert.deepEqual(h.cues("cat").map(x=>x.args[0]),[false,true]);
    h.confirm.fire("click");await new Promise(setImmediate);assert.equal(h.canvas.dataset.demoState,"ready");assert.equal(h.sandbox.controller.currentCue(),null);
  }
  for(const test of [{count:6},{count:8},{count:13,live:true}]){
    const h=harness(test);await h.start.fire("click");
    h.until(()=>h.canvas.dataset.demoState==="exit");assert.equal(h.cardList.childElementCount,0);assert.equal(h.sandbox.controller.currentCue().ledView,null);
    runEnd(h);assert.equal(h.cardList.childElementCount,test.count);
    const a=h.sandbox.controller.currentCue().ledView;
    assert.equal(a.rows.length,6);assert.equal(a.page,1);
    if(test.count>6){
      const cueCount=h.seen.length;
      h.ledNext.fire("click");const b=h.sandbox.controller.currentCue().ledView;
      assert.equal(b.page,2);assert.equal(b.rows[0].number,test.live?7:h.cardList.children[6].dataset.ballNumber*1);
      h.ledInput.value=String(a.pages);h.ledPager.fire("submit",{preventDefault(){}});const c=h.sandbox.controller.currentCue().ledView;
      assert.equal(c.page,a.pages);assert.equal(c.rows.length,test.count-(a.pages-1)*6);assert.equal(h.cardList.childElementCount,test.count);
      assert.equal(h.seen.length,cueCount);assert.ok(h.signal.includes("led-redraw"));
    }
    count(h,"machine",1);count(h,"glass",3);count(h,"roll",2);
    count(h,"parked",0);count(h,"revealed",0);count(h,"batch",1);count(h,"confetti",2);count(h,"cat",2);
    if(test.live){
      const prior=h.signal.length;h.cancel.fire("click");await new Promise(setImmediate);
      assert.equal(h.signal[prior],"cleared");assert.ok(h.signal.includes("cancel"));
    }
  }
  const reduced=harness({count:6,reduced:true});await reduced.start.fire("click");runEnd(reduced);
  assert.deepEqual(reduced.seen.map(x=>x.key),["whisper"]);
  const muted=harness({count:3,on:false});await muted.start.fire("click");runEnd(muted);
  assert.equal(muted.seen.length,0);assert.ok(!muted.signal.includes("context"));
  const zero=harness({count:3,volume:0});await zero.start.fire("click");runEnd(zero);
  assert.equal(zero.seen.length,0);
  const tucked=harness({count:2});await tucked.start.fire("click");tucked.hide();
  const before=tucked.seen.length;runEnd(tucked);assert.equal(tucked.seen.length,before);assert.ok(tucked.signal.includes("cleared"));
  const off=harness({count:2});await off.start.fire("click");off.toggle.checked=false;off.toggle.fire("change");
  const mutedAt=off.seen.length;runEnd(off);assert.equal(off.seen.length,mutedAt);assert.ok(off.signal.includes("cleared"));
  const reloaded=harness({count:3,live:true});
  reloaded.formal.bridge.resume(await reloaded.formal.begin());runEnd(reloaded);assert.equal(reloaded.seen.length,0);assert.equal(reloaded.sandbox.controller.currentCue().ledView.rows.length,3);
  const pausedOptions={count:3,suspend:true};const paused=harness(pausedOptions);
  await paused.start.fire("click");count(paused,"machine",0);pausedOptions.unpause();
  await Promise.resolve();count(paused,"machine",1);runEnd(paused);
  console.log("PASS: individual (1/3/5 demo and 4 live), 6/8 demo and 13 live batch, exact cue counts, on-camera timing, mute, zero volume, hidden cleanup, cancel, reset, restored silence, reduced motion and blocked-until-gesture contexts.");
})().catch(error=>{console.error(error);process.exitCode=1;});
