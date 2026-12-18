/* Viewer-local animation for the two existing hosts. The stage controller owns
   time, pause state, accessibility preferences and the actual render call. */
const stageHostRigs=new WeakMap();
const stageHostTau=2*Math.PI;
const stageHostBlend=(a,b,u)=>a+(b-a)*u;
function stageHostSmooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}
const originalEyeRims=[
  [
    [50.6,82.8,14.0,11.85,12.0,-.43],
    [103.5,82.85,14.25,12.0,11.8,.50]
  ],
  [
    [201.6,82.65,15.2,12.25,12.9,-.59],
    [254.25,82.8,14.85,12.15,13.1,.46]
  ]
];

// The original portrait is a pair of 152×152 squares in one 304×152 atlas.
// Pull the eyelid colours from the photographed fur around each eye rather than
// drawing opaque cartoon lids. Pixels outside the eye openings stay untouched.
function stageEyeFrame(original,out,w,h,isRight,closure){
  out.set(original);
  if(closure<=0)return;
  for(const [cx,cy,r,up,down,tilt] of originalEyeRims[isRight?1:0]){
    for(let x=Math.floor(cx-r);x<=Math.ceil(cx+r);x++){
      const u=(x+.5-cx)/r;
      if(Math.abs(u)>=1)continue;
      const f=Math.sqrt(Math.max(0,1-u*u)),center=cy+tilt*u;
      const top=center-up*f,bottom=center+down*f,crease=center+(2.7+.35*u)*f;
      const taper=stageHostSmooth(0,.205,1-Math.abs(u));
      const blink=closure*taper;
      const upper=stageHostBlend(top,crease,blink),lower=stageHostBlend(bottom,crease,blink);
      const marginTop=top-6.9*f-3.,marginBottom=bottom+5.6*f+2.2;
      // Compress the eye opening and extend the unmodified fur either side of
      // it to meet. This preserves the local portrait texture and eye highlights
      // that are still visible during the partial closure.
      for(let y=Math.max(0,Math.floor(marginTop));y<=Math.min(h-1,Math.ceil(marginBottom));y++){
        const yy=y+.5;
        if(yy<=marginTop||yy>=marginBottom)continue;
        let sy;
        if(yy<=upper){
          sy=stageHostBlend(marginTop,top-1.05*blink,(yy-marginTop)/(upper-marginTop));
        }else if(yy>=lower){
          sy=stageHostBlend(bottom+1.35*blink,marginBottom,(yy-lower)/(marginBottom-lower));
        }else{
          sy=stageHostBlend(top-.75*blink,bottom+.85*blink,(yy-upper)/(lower-upper));
        }
        sy=Math.max(.5,Math.min(h-.5,sy))-.5;
        const iy=Math.floor(sy),fY=sy-iy,at=4*(y*w+x);
        const i=4*(iy*w+x),j=4*(Math.min(h-1,iy+1)*w+x);
        const contact=stageHostSmooth(.87,1,blink)*(1-stageHostSmooth(.23,1.11,Math.abs(yy-crease)));
        for(let c=0;c<3;c++){
          const fur=stageHostBlend(original[i+c],original[j+c],fY);
          out[at+c]=fur*(1-contact*.49);
        }
      }
    }
  }
}
function stagePhotoBlink(target,base,isRight){
  // Eyes are in the portrait material group of the joined mesh. The throat
  // uses its own photo extension and never changes material during a blink.
  const atlas=base.map?.image;
  if(!target||!atlas||atlas.width!==304||atlas.height!==152)return {set(){},dispose(){}};
  const face=target.mesh,slot=target.slot;
  const w=atlas.width,h=atlas.height;
  let original;
  try{
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(atlas,0,0);
    original=ctx.getImageData(0,0,w,h).data;
  }catch{return {set(){},dispose(){}};}
  const material=base.clone(),maps=[null];
  const steps=[0,.19,.37,.57,.74,.88,1];
  let prev=0;
  function build(i){
    const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d"),data=ctx.createImageData(w,h);
    stageEyeFrame(original,data.data,w,h,isRight,steps[i]);
    ctx.putImageData(data,0,0);
    const tex=new og(canvas),source=base.map;
    tex.colorSpace=source.colorSpace;
    tex.wrapS=source.wrapS;tex.wrapT=source.wrapT;
    tex.magFilter=source.magFilter;tex.minFilter=source.minFilter;
    tex.generateMipmaps=source.generateMipmaps;tex.flipY=source.flipY;
    tex.anisotropy=source.anisotropy;
    return tex;
  }
  // Bake at registration, so the short blink never starts with an atlas read.
  for(let i=1;i<steps.length;i++)maps[i]=build(i);
  return {
    set(closure){
      let best=0;
      for(let i=1;i<steps.length;i++)if(Math.abs(closure-steps[i])<Math.abs(closure-steps[best]))best=i;
      if(best===prev)return;prev=best;
      if(!best){face.material[slot]=base;return;}
      material.map=maps[best];face.material[slot]=material;
    },
    dispose(){
      face.material[slot]=base;
      for(const tex of maps)tex?.dispose();
      material.dispose();
    }
  };
}
function stageJoyTexture(locale){
  const map=Zi(96,48,c=>{
    c.fillStyle="#51374865";c.fillRect(6,8,85,34);
    c.fillStyle="#ffdc9f";c.strokeStyle="#fff0c9";c.lineWidth=1.3;
    c.beginPath();c.moveTo(5,17);c.lineTo(14,6);c.lineTo(83,6);c.lineTo(90,14);
    c.lineTo(90,31);c.lineTo(83,38);c.lineTo(15,38);c.lineTo(5,29);c.closePath();c.fill();c.stroke();
    c.strokeStyle="#a36257";c.lineWidth=1.2;c.strokeRect(15,11,67,22);
    c.fillStyle="#4d2946";
    c.font=locale==="zh-CN"?'700 21px "Stage Han", "Microsoft YaHei", sans-serif':"900 23px Arial, sans-serif";
    c.textAlign="center";c.textBaseline="middle";c.fillText(stageText("joy",{},locale),locale==="zh-CN"?54:52,22,locale==="zh-CN"?52:56);
    c.fillStyle="#b95363";c.beginPath();c.moveTo(20,15);c.lineTo(22,20);c.lineTo(27,22);c.lineTo(22,24);
    c.lineTo(20,29);c.lineTo(18,24);c.lineTo(13,22);c.lineTo(18,20);c.closePath();c.fill();
  });
  map.magFilter=1003;map.minFilter=1003;map.generateMipmaps=false;
  return map;
}
function stageJoyTag(scene,x){
  const tag=en(scene,new Ki(.80,.40),new Ji({map:stageJoyTexture("en"),transparent:true,depthWrite:false,toneMapped:false}),x,3.94,.37);
  tag.name="Joy badge for a celebrating cat host";tag.visible=false;tag.renderOrder=2;
  return tag;
}
const stageCheerLandTime=1.29;
const stageCheerTimings=[{start:.119,length:.98},{start:.212,length:.99}];
function stageCheerLandingTime(right){
  const {start,length}=stageCheerTimings[Number(right)];return start+length;
}
function stageCheerKinetics(time,right){
  const {start,length}=stageCheerTimings[Number(right)];
  const u=Math.min(1,Math.max(0,(time-start)/length));
  const turn=stageHostSmooth(.025,.96,u);
  return {y:(right?.61:.66)*4*u*(1-u),yaw:u===1?0:(right?-1:1)*turn*stageHostTau};
}
function stageHostRoot(cat,cue,still){
  const active=cue?.kind==="cheer"&&cue.complete;
  const move=active&&!still?stageCheerKinetics(cue.time,cat.isRight):{y:0,yaw:0};
  cat.carrier.position.y=cat.floorY+move.y;cat.carrier.rotation.y=cat.frontYaw+move.yaw;
  cat.joy.visible=!!active;cat.joy.position.y=3.94+.75*move.y;
  if(active){
    cat.joyMaps??={en:cat.joy.material.map};
    const locale=stageHanReady?stageLanguage:"en";
    cat.joyMaps[locale]??=stageJoyTexture(locale);
    cat.joy.material.map=cat.joyMaps[locale];
  }
  for(const [m,opacity] of cat.shadows)m.opacity=opacity*(1-.53*move.y);
}
function registerHostMotion(scene,head,body,faceMaterial,isRight){
  if(!body)return;
  let state=stageHostRigs.get(scene);
  if(!state){state={hosts:[],last:-1,energy:0,rested:false};stageHostRigs.set(scene,state);}
  // The carrier includes portrait, headphones, mic and the sewn body. The
  // separate contact-shadow planes stay on the stage while the carrier jumps.
  const carrier=head.parent,base=carrier.parent;
  const shadows=base.children.filter(x=>x!==carrier&&x.material?.transparent).map(x=>[x.material,x.material.opacity]);
  state.hosts.push({
    head,body,carrier,isRight:!!isRight,shadows,
    floorY:carrier.position.y,frontYaw:carrier.rotation.y,joy:stageJoyTag(scene,isRight?2.78:-2.78),
    rest:{x:head.rotation.x,y:head.rotation.y,z:head.rotation.z},
    blink:stagePhotoBlink(body.face,faceMaterial,!!isRight)
  });
}
function stageBlinkAmount(t,isRight){
  // Different irregular rhythms, plus a one-off double blink in each cycle.
  const q=t%19.75;
  const starts=isRight?[1.92,5.38,8.83,9.14,13.75,17.09]:[2.68,6.74,10.28,14.33,14.65,18.49];
  for(const mark of starts){
    const d=q-mark;
    if(d>=0&&d<.199)return stageHostSmooth(0,.066,d)*(1-stageHostSmooth(.102,.199,d));
  }
  return 0;
}
function stageHostPulse(t,start,hold,end,inTime){
  return stageHostSmooth(start,start+inTime,t)*(1-stageHostSmooth(hold,end,t));
}
function stageDemoHosts(state,t,cue){
  const focus=cue.kind==="focus",weight=cue.weight,turn=c=>c.isRight?-1:1;
  for(const cat of state.hosts){
    const {head,body,blink,rest,isRight}=cat, side=turn(cat), phi=isRight?1.53:.21;
    if(focus){
      head.rotation.set(rest.x+.138*weight,rest.y+side*.51*weight,rest.z-side*.082*weight,head.rotation.order);
      body.arms.wave?.(0,0,0);body.arms.mic?.(0,-.065*weight,0);body.arms.hip?.(0,0,0);
      body.tail(.085*Math.sin(t*2.4+phi),.047*Math.sin(t*1.7+phi));
      blink.set(stageBlinkAmount(t,isRight));
    }else{
      const cheer=weight*stageHostSmooth(0,.23,cue.time);
      const bounce=Math.sin(cue.time*7.9+phi),sweep=Math.sin(cue.time*8.4+phi);
      head.rotation.set(rest.x+cheer*(.069*bounce-.062),rest.y+side*.030*cheer,
        rest.z+cheer*.075*sweep,head.rotation.order);
      body.arms.wave?.(cheer*(-1.85+.20*sweep),-.34*cheer,.22*sweep*cheer);
      body.arms.hip?.(cheer*(1.71+.22*sweep),-.30*cheer,-.22*sweep*cheer);
      body.arms.mic?.(side*.14*cheer,cheer*(-.66+.16*bounce),.13*cheer);
      body.tail(.27*sweep*cheer,side*.18*bounce*cheer);
      blink.set(Math.max(stageBlinkAmount(t,isRight),cheer*.42*Math.max(0,sweep)));
    }
    body.followHead();
  }
}
function hostMotion(scene,elapsed,active,reduced,cue=null){
  const state=stageHostRigs.get(scene);
  if(!state)return;
  const t=Math.max(0,Number.isFinite(elapsed)?elapsed:0);
  const dt=state.last>=0?Math.min(.1,Math.max(0,t-state.last)):0;
  state.last=t;
  for(const cat of state.hosts)stageHostRoot(cat,cue,reduced);
  if(reduced){
    if(state.rested)return;
    state.rested=true;state.energy=0;
    for(const {head,body,blink,rest} of state.hosts){
      head.rotation.set(rest.x,rest.y,rest.z,head.rotation.order);
      body.followHead();
      blink.set(0);
      body.arms.wave?.(0,0,0);body.arms.mic?.(0,0,0);body.arms.hip?.(0,0,0);body.tail(0,0);
    }
    return;
  }
  state.rested=false;
  if(cue){stageDemoHosts(state,t,cue);return;}
  state.energy=stageHostBlend(state.energy,active?1:0,1-Math.exp(-dt*6.2));
  const easeIn=stageHostSmooth(0,.72,t);
  if(easeIn===0)return;
  const amplitude=(.74+.26*state.energy)*easeIn;
  for(const {head,body,blink,rest,isRight} of state.hosts){
    const phi=isRight?1.53:.21;
    const greeting=t%11.30,answer=t%10.4;
    const wave=stageHostPulse(greeting,3.35,4.63,5.18,.53);
    const talk=stageHostPulse(answer,5.35,6.69,7.18,.46);
    const sweep=Math.sin(stageHostTau*1.65*(greeting-3.70));
    const gesture=.90+.10*state.energy;
    if(isRight){
      const impulse=talk*(.88+.12*Math.sin((answer-5.35)*6.1));
      body.arms.mic?.(.27*impulse*gesture,-1.18*impulse*gesture,.112*talk*gesture);
      body.arms.hip?.(.012*Math.sin(t*1.38+phi)*amplitude,.025*talk*amplitude,-.015*talk*amplitude);
    }else{
      body.arms.wave?.(wave*(-2.13+.123*sweep)*gesture,-.30*wave*gesture,.17*wave*sweep*gesture);
      body.arms.mic?.(.015*Math.sin(t*1.02)*amplitude,-.27*wave*amplitude,-.032*wave*amplitude);
    }
    const turn=isRight?-1:1;
    head.rotation.set(
      rest.x+amplitude*(.022*Math.sin(t*1.46+phi)+.035*(isRight?talk:wave*.67)),
      rest.y+amplitude*(.037*Math.sin(t*.86+phi)+turn*.023*(isRight?talk:wave)),
      rest.z+amplitude*(.041*Math.sin(t*1.10+phi)+turn*.024*(isRight?talk:wave*.77)),
      head.rotation.order
    );
    body.followHead();
    body.tail(amplitude*(.20*Math.sin(t*1.83+phi)+.045*Math.sin(t*3.18+phi)),
      amplitude*turn*(.115*Math.sin(t*2.06+phi*.78)+.070*(isRight?talk:wave)));
    blink.set(stageBlinkAmount(t,isRight));
  }
}
function disposeHostMotion(scene){
  const state=stageHostRigs.get(scene);
  if(!state)return;
  for(const host of state.hosts){
    host.blink.dispose();
    for(const map of Object.values(host.joyMaps??{}))if(map!==host.joy.material.map)map.dispose();
  }
  stageHostRigs.delete(scene);
}
