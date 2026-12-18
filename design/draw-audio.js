/* Offline, original Web Audio score. The visual draw calls this score with
   cue names only; it never sees participants, prizes or winning identifiers. */
const stageConfettiReplyDelay=.14;
const stageDrawCueLead=.010;
function drawSoundGraph(ctx,destination){
  const master=ctx.createGain(),music=ctx.createGain(),fx=ctx.createGain(),cats=ctx.createGain();
  const limiter=ctx.createDynamicsCompressor(),trim=ctx.createGain(),voices=new Set();
  music.gain.value=.60;fx.gain.value=.73;cats.gain.value=.68;trim.gain.value=.87;
  limiter.threshold.value=-14;limiter.knee.value=14;limiter.ratio.value=6;
  limiter.attack.value=.004;limiter.release.value=.13;
  [music,fx,cats].forEach(node=>node.connect(master));
  master.connect(limiter);limiter.connect(trim);trim.connect(destination);
  let buffer=null;
  function bed(){
    if(buffer)return buffer;
    buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*1.15),ctx.sampleRate);
    const data=buffer.getChannelData(0);let seed=119535,smooth=0;
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const white=(seed/4294967296)*2-1;
      smooth=.70*smooth+.30*white;data[i]=.68*white+.32*smooth;
    }
    return buffer;
  }
  function filter(type,hz,q=.7){
    const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=hz;n.Q.value=q;return n;
  }
  function panner(lane,pan){
    if(!pan||typeof ctx.createStereoPanner!=="function")return {end:lane,extra:[]};
    const n=ctx.createStereoPanner();n.pan.value=pan;n.connect(lane);return {end:n,extra:[n]};
  }
  function shape(node,at,points){
    const gain=node.gain;
    gain.setValueAtTime(.0001,at);
    for(const [dt,level] of points)gain.exponentialRampToValueAtTime(Math.max(.0001,level),at+dt);
  }
  function wire(source,env,lane,at,duration,others=[],offset){
    const handles=[source,env,...others],record={source,env,lane,at};
    voices.add(record);
    source.onended=()=>{voices.delete(record);for(const node of handles)try{node.disconnect();}catch{}};
    if(offset===undefined)source.start(at);else source.start(at,offset);
    source.stop(at+duration+.014);
  }
  function tone(at,frequency,kind,gain,len,tail=frequency,lane=fx,pan=0,attack=.008){
    const source=ctx.createOscillator(),env=ctx.createGain(),{end,extra}=panner(lane,pan);
    source.type=kind;source.frequency.setValueAtTime(frequency,at);
    if(tail!==frequency)source.frequency.exponentialRampToValueAtTime(tail,at+len);
    shape(env,at,[[attack,gain],[len,.0001]]);source.connect(env);env.connect(end);
    wire(source,env,lane,at,len,extra);
  }
  function noise(at,{amp=.10,duration=.13,frequency=1800,q=1.1,pan=0,kind="bandpass",attack=.006,offset=.03,lane=fx}={}){
    const source=ctx.createBufferSource(),bp=filter(kind,frequency,q),env=ctx.createGain(),{end,extra}=panner(lane,pan);
    source.buffer=bed();shape(env,at,[[attack,amp],[duration*.43,amp*.40],[duration,.0001]]);
    source.connect(bp);bp.connect(env);env.connect(end);wire(source,env,lane,at,duration,[bp,...extra],offset);
  }
  function machine(at){
    // First the latch, then the lower mechanical body. No continuous motor hum.
    noise(at,{amp:.185,duration:.065,frequency:1250,q:1.65,offset:.24});
    tone(at,278,"triangle",.107,.071,156,fx,0,.004);
    tone(at+.014,645,"sine",.061,.049,472,fx,0,.004);
  }
  function glass(at,index){
    const hz=[1430,1695,1512][index%3],pan=[-.15,.16,-.05][index%3],o=[.06,.29,.45][index%3];
    tone(at,hz,"sine",.067,.104,hz*.98,fx,pan,.004);
    tone(at+.003,hz*1.64,"sine",.028,.065,hz*1.60,fx,pan,.003);
    noise(at,{amp:.102,duration:.051,frequency:2460+index*170,q:1.43,offset:o,pan});
  }
  function roll(at,light,second,index){
    const pan=light?.10:.04,variation=(index%4)*35;
    noise(at,{amp:light?.075:second?.113:.145,duration:light?.107:second?.122:.175,
      frequency:(second?1350:970)+variation,q:.94,pan,attack:.014,offset:second?.37:.18});
    tone(at+.014,second?315:254,"sine",light?.021:.051,light?.065:.114,179,fx,pan,.009);
    if(!light)tone(at+.047,second?1370:1160,"sine",.034,.066,970,fx,pan,.004);
  }
  function parked(at,index){
    tone(at,394+(index%3)*20,"triangle",.056,.076,234,fx,.12,.004);
    noise(at,{amp:.069,duration:.050,frequency:1720,q:1.5,offset:.56,pan:.12});
  }
  function revealed(at,index){
    const f=[659.25,698.46,783.99,880,987.77][index%5];
    tone(at,f,"sine",.105,.162,f,fx,.02,.008);
    tone(at+.018,f*1.50,"sine",.033,.096,f*1.49,fx,-.04,.006);
  }
  function batch(at){
    // One short reveal sting instead of a note for every winner.
    [[.00,392,.138,.27],[.086,523.25,.128,.29],[.168,659.25,.114,.33]].forEach(([d,f,v,l])=>{
      tone(at+d,f,"sine",v,l,f,fx,(d-.085)*2.2,.010);
      tone(at+d+.007,f*2,"sine",v*.25,l*.55,f*2,fx,0,.008);
    });
  }
  function confetti(at,right){
    const pan=right?.64:-.64;
    noise(at,{amp:.22,duration:.105,frequency:right?1560:1250,q:1.25,offset:right?.59:.71,pan,attack:.004});
    noise(at+.019,{amp:.095,duration:.068,frequency:2850,q:1.0,offset:right?.82:.39,pan});
    tone(at,right?135:119,"sine",.081,.095,51,fx,pan,.004);
  }
  function cat(at,right){
    // A short upward then downward voiced glide, through two moving vowel
    // formants. The second host is brighter and a little shorter.
    const duration=right?.220:.254,source=ctx.createOscillator(),env=ctx.createGain();
    const low=filter("bandpass",right?960:760,right?1.8:1.6);
    const high=filter("bandpass",right?2170:1690,right?2.7:2.2);
    const blend=ctx.createGain(),body=ctx.createGain(),air=ctx.createGain();
    const pan=right?.46:-.46,{end,extra}=panner(cats,pan);
    source.type=right?"triangle":"sawtooth";source.frequency.setValueAtTime(right?655:500,at);
    const peak=right?876:716;
    source.frequency.exponentialRampToValueAtTime(peak,at+duration*.25);
    source.frequency.exponentialRampToValueAtTime(peak*.92,at+duration*.46);
    source.frequency.exponentialRampToValueAtTime(right?455:363,at+duration);
    low.frequency.exponentialRampToValueAtTime(right?585:475,at+duration*.88);
    high.frequency.exponentialRampToValueAtTime(right?1410:1260,at+duration*.88);
    blend.gain.value=right?.66:.54;body.gain.value=right?.31:.23;air.gain.value=right?.235:.21;
    shape(env,at,[[.012,.09],[duration*.31,right?.255:.217],[duration*.60,right?.174:.153],[duration,.0001]]);
    source.connect(low);source.connect(high);source.connect(body);
    low.connect(blend);high.connect(air);[blend,air,body].forEach(n=>n.connect(env));env.connect(end);
    wire(source,env,cats,at,duration,[low,high,blend,body,air,...extra]);
    noise(at+.008,{amp:.047,duration:duration*.68,frequency:right?2550:2010,q:1.1,offset:right?.52:.09,pan,attack:.018,lane:cats});
  }
  function whisper(at){tone(at,587.33,"sine",.075,.20,587.33,fx,0,.018);}
  function beat(at,index){
    const motif=[110,130.81,123.47,146.83,110,164.81,146.83,123.47],f=motif[index%motif.length],accent=index%4===0;
    tone(at,f,"triangle",accent?.100:.066,.144,f*.97,music,0,.011);
    tone(at+.012,accent?330:384,"sine",.033,.055,155,music,0,.009);
    if(accent)tone(at,96,"sine",.083,.142,39,music,0,.009);
  }
  function quiet(lane){
    const now=ctx.currentTime;
    for(const v of voices)if(!lane||v.lane===lane){
      try{
        if(v.at>now){v.source.stop(now);continue;}
        const gain=v.env.gain;
        if(typeof gain.cancelAndHoldAtTime==="function")gain.cancelAndHoldAtTime(now);
        else gain.cancelScheduledValues(now);
        gain.linearRampToValueAtTime(0,now+.008);
        v.source.stop(now+.010);
      }catch{}
    }
  }
  return {machine,glass,roll,parked,revealed,batch,confetti,cat,whisper,beat,
    volume(value,initial=false){if(initial)master.gain.value=value;else master.gain.setTargetAtTime(value,ctx.currentTime,.009);},
    stopMusic:()=>quiet(music),stop:()=>quiet()};
}
function createDrawSound(onAvailability,initialEnabled=true,initialGain=.58,options={}){
  let ctx=null,graph=null,enabled=initialEnabled,volume=initialGain,phase="silent",next=0,beats=0;
  let generation=0,pending=[],opening=false,quietResult=false,batchPlayed=false;
  const landed=new Set(),rolled=new Set(),parked=new Set(),revealed=new Set();
  const now=()=>ctx?.currentTime??0,hidden=options.hidden??(()=>document.hidden);
  function available(){return enabled&&volume>0&&ctx&&graph&&ctx.state==="running"&&!hidden();}
  function emit(key,offset,args=[],deferrable=false){
    if(!enabled||volume===0||hidden()||!ctx||!graph)return false;
    if(!available()){
      if(deferrable&&ctx.state==="suspended"){
        pending.push({key,offset,args,generation});
      }
      return false;
    }
    const at=now()+stageDrawCueLead+offset;graph[key](at,...args);options.observe?.(key,at,args);return true;
  }
  function flush(){
    if(!available())return;
    const original=pending;pending=[];
    for(const p of original)if(p.generation===generation)emit(p.key,p.offset,p.args);
  }
  function bootFromGesture(){
    if(!enabled)return;
    try{
      if(!ctx){
        const Audio=options.Context??window.AudioContext??window.webkitAudioContext;
        if(!Audio){onAvailability("noAudio");return;}
        ctx=new Audio();graph=(options.graphFactory??drawSoundGraph)(ctx,ctx.destination);graph.volume(volume,true);
      }
      if(ctx.state==="running"){onAvailability("");return;}
      ctx.resume().then(()=>{
        if(ctx?.state==="running"){next=0;onAvailability("");flush();}
      }).catch(()=>{pending=[];onAvailability("audioBlocked");});
    }catch{pending=[];onAvailability("audioFailed");}
  }
  function stop(){
    generation++;pending=[];graph?.stop();next=0;
  }
  function reset(){
    stop();opening=quietResult=batchPlayed=false;landed.clear();rolled.clear();parked.clear();revealed.clear();
    phase="silent";beats=0;
  }
  function start(){
    if(opening)return;opening=true;
    emit("machine",0,[],true);
    [.122,.265,.412].forEach((offset,i)=>emit("glass",offset,[i],true));
  }
  function roll(index,q,batchMode){
    if(batchMode&&index>=2)return;
    const a=index+":in",b=index+":mid";
    if(!rolled.has(a)){rolled.add(a);emit("roll",0,[batchMode,false,index]);}
    else if(!batchMode&&q>=.42&&q<.92&&!rolled.has(b)){rolled.add(b);emit("roll",0,[false,true,index]);}
  }
  function park(index,batchMode){
    if(parked.has(index))return;parked.add(index);
    if(!batchMode)emit("parked",0,[index]);
  }
  function reveal(index){
    if(revealed.has(index))return;revealed.add(index);emit("revealed",0,[index]);
  }
  function result(batchMode,reduced,replyDelay=stageConfettiReplyDelay){
    if(batchPlayed||quietResult)return;
    if(reduced){quietResult=true;emit("whisper",0,[],true);return;}
    batchPlayed=true;
    emit("confetti",0,[false]);emit("confetti",replyDelay,[true]);
    if(batchMode)emit("batch",.042);
  }
  function land(right,offset=0){
    if(!batchPlayed||landed.has(right))return;
    landed.add(right);emit("cat",offset,[right]);
  }
  return {bootFromGesture,start,reset,stop,roll,park,reveal,result,land,
    enable(value,trusted=true){
      enabled=value;if(!enabled)stop();else if(trusted)bootFromGesture();
    },
    volume(value){
      volume=Math.max(0,Math.min(1,value));graph?.volume(volume);
      if(volume===0)stop();
    },
    mode(value){
      if(phase===value)return;
      graph?.stopMusic();phase=value;next=0;beats=0;
    },
    clock(){
      if(!available()||phase!=="spin")return;
      const time=now();
      if(next<time||next>time+.18)next=time+.014;
      while(next<time+.10){graph.beat(next,beats++);next+=.169;}
    },
    suspend:stop,
    close(){stop();const c=ctx;ctx=null;graph=null;c?.close().catch(()=>{});}
  };
}
