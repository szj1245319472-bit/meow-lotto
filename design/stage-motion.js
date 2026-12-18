/* Stage 2: subtle stage cues. Each scene owns its light state. */
const motionLighting=new WeakMap();
function motionRig(scene){
  let rig=motionLighting.get(scene);
  if(!rig){rig={bulbs:[],spots:[],stars:[]};motionLighting.set(scene,rig);}
  return rig;
}
function motionBulb(scene,mesh,halo,top){
  mesh.material=mesh.material.clone();
  motionRig(scene).bulbs.push({mesh,halo,top,color:mesh.material.color.clone(),glow:halo?.material.opacity??0});
}
function motionSpot(scene,light,beam,pool,sign,inner,home,aim){
  motionRig(scene).spots.push({light,beam,pool,sign,inner,home,aim,
    power:light.intensity,shaft:beam.uniforms.strength.value,opacity:pool.opacity,angle:light.angle});
}
function addStageStars(scene,coords){
  const glow=Zi(48,48,c=>{
    const g=c.createRadialGradient(24,24,0,24,24,23);
    g.addColorStop(0,"#fff7e8");g.addColorStop(.35,"#fff0dc77");g.addColorStop(1,"#ffdcab00");
    c.fillStyle=g;c.fillRect(0,0,48,48);
    c.fillStyle="#ffebdba8";
    c.beginPath();c.moveTo(24,2);c.lineTo(27,20);c.lineTo(46,24);c.lineTo(27,28);
    c.lineTo(24,46);c.lineTo(21,28);c.lineTo(2,24);c.lineTo(21,20);c.closePath();c.fill();
  });
  const marks=[[.24,.72,.25],[.385,.65,.19],[.32,.42,.17],[.47,.81,.22],[.57,.72,.18],[.62,.52,.23],[.67,.85,.17],[.72,.38,.24],[.57,.32,.20]];
  marks.forEach(([u,v,size],index)=>{
    const material=new Ji({color:"#ffe4cb",map:glow,side:We,transparent:true,depthWrite:false,blending:Ka,opacity:0});
    let x=(u-.5)*2.44,y=1.44+4.67*v,d=size*.5,da=d/10;
    const sprite=yn(scene,material,[coords(x-da,y-d,.053),coords(x+da,y-d,.053),coords(x+da,y+d,.053),coords(x-da,y+d,.053)],[[0,1,2],[0,2,3]],[[0,0],[1,0],[1,1],[0,1]]);
    sprite.name="Backdrop twinkle "+(index+1);
    motionRig(scene).stars.push(material);
  });
}
function stageLightMotion(scene,t,mix,still,cue=null){
  const rig=motionLighting.get(scene);if(!rig)return;
  let row=[0,0];
  const focus=cue?.kind==="focus"?cue.weight:0,cheer=cue?.kind==="cheer"?cue.weight:0;
  const scan=still?0:cue?.scan??0,clock=cue?.elapsed??0;
  for(const lamp of rig.bulbs){
    const j=row[lamp.top?0:1]++,period=lamp.top?9:6,phase=(t*(mix?1.9:1)+j*(lamp.top?.92:.62))%period;
    const chase=.48+.52*Math.cos(2*Math.PI*phase/period);
    const level=still?1:lamp.top?.89+.14*chase:.59+.46*chase*chase;
    lamp.mesh.material.color.copy(lamp.color).multiplyScalar(level*(1-.33*focus+.16*cheer));
    if(lamp.halo)lamp.halo.material.opacity=lamp.glow*(still?1:.57+.51*chase)*(1-.43*focus+.13*cheer);
  }
  for(const lamp of rig.spots){
    const drift=.5+.5*Math.sin(t*.75+lamp.sign*.57+(lamp.inner?1.3:0));
    const flick=still?1:.89+(mix?.18:.11)*drift;
    const center=lamp.sign===0;
    const emphasis=center?1+.25*focus+.19*cheer:1-.30*focus+.13*cheer;
    if(scan>0){
      const phase=clock*(2*Math.PI/2.82)+(lamp.inner?.75:0)+lamp.sign*.45;
      const travel=.5-.5*Math.cos(phase),reach=scan*(.49+.51*travel);
      const destination=center?.33*Math.sin(clock*2.23):lamp.sign*(.43+.16*Math.sin(phase));
      const ahead=center?1.96:1.53+.50*Math.sin(phase-.6);
      lamp.aim(lamp.home.x+(destination-lamp.home.x)*reach,lamp.home.z+(ahead-lamp.home.z)*reach);
    }else lamp.aim(lamp.home.x,lamp.home.z);
    lamp.light.intensity=lamp.power*flick*emphasis;
    lamp.light.angle=lamp.angle*(center?1-.15*focus:1-.11*scan);
    lamp.beam.uniforms.strength.value=lamp.shaft*flick*(center?1+.38*focus:1-.16*focus+.48*scan+.13*cheer);
    lamp.beam.uniforms.constrict.value=center?1+.28*focus:1+.19*scan;
    lamp.pool.opacity=lamp.opacity*flick*emphasis;
  }
  rig.stars.forEach((mat,i)=>{
    const twinkle=.5+.5*Math.cos(t*(.83+(i%3)*.20)+i*2.54);
    mat.opacity=still?0:.66*twinkle**6;
  });
}


/* Paint onto the existing UV-mapped curved LED, not onto the page. */
const roundScreens=new WeakMap();
function registerRoundScreen(scene,panel){
  roundScreens.set(scene,{panel,standby:panel.map,stills:new Map(),shown:"",winnerMap:null,winnerView:null,winnerLocale:""});
}
function roundScreenTexture(original,name){
  const map=Zi(768,320,c=>{
    c.imageSmoothingEnabled=false;c.drawImage(original.image,0,0,768,320);
    c.translate(384,71);
    c.fillStyle="#141b4b";c.strokeStyle="#ad986b";c.lineWidth=1;
    c.beginPath();c.moveTo(-84,-23);c.lineTo(-79,-30);c.lineTo(79,-30);c.lineTo(84,-23);
    c.lineTo(84,23);c.lineTo(79,30);c.lineTo(-79,30);c.lineTo(-84,23);c.closePath();c.fill();c.stroke();c.clip();
    const glow=c.createLinearGradient(0,-29,0,30);
    glow.addColorStop(0,"#2a438b");glow.addColorStop(.48,"#263575");glow.addColorStop(1,"#1a1e54");
    c.fillStyle=glow;c.fillRect(-80,-26,160,52);
    c.fillStyle="#d6948a";c.fillRect(-82,-1,6,2);c.fillRect(76,-1,6,2);
    c.save();c.scale(.47,1);
    c.textAlign="center";c.textBaseline="middle";
    c.font=/[㐀-鿿]/.test(name)?'700 42px "Stage Han", "Microsoft YaHei", sans-serif':"900 34px Arial, sans-serif";
    c.fillStyle="#151b49";c.fillText(name.toUpperCase(),0,4,305);
    c.fillStyle="#fff0ca";c.fillText(name.toUpperCase(),0,0,305);c.restore();
    c.fillStyle="#171d493e";for(let y=-29;y<=28;y+=3)c.fillRect(-84,y,168,1);
    c.fillStyle="#342b6342";for(let x=-83;x<84;x+=3)c.fillRect(x,-30,1,60);
  });
  map.magFilter=1003;map.minFilter=1003;map.generateMipmaps=false;return map;
}
function stageRoundScreen(scene,name="",outcome=null){
  const rig=roundScreens.get(scene);if(!rig)return;
  if(stageLanguage==="zh-CN"&&!stageHanReady&&(name||outcome))return;
  if(outcome){
    if(rig.winnerView===outcome&&rig.shown===name&&rig.winnerLocale===stageLanguage)return;
    if(!rig.winnerMap){
      rig.winnerMap=Zi(1536,640,()=>{});
      rig.winnerMap.magFilter=1003;rig.winnerMap.minFilter=1003;rig.winnerMap.generateMipmaps=false;
    }
    drawStageResults(rig.winnerMap.image.getContext("2d"),rig.standby,name,outcome);
    rig.winnerMap.needsUpdate=true;rig.panel.map=rig.winnerMap;
    rig.winnerView=outcome;rig.winnerLocale=stageLanguage;rig.shown=name;
    return;
  }
  if(rig.winnerView===null&&name===rig.shown)return;
  rig.winnerView=null;
  if(!name){rig.panel.map=rig.standby;rig.shown="";return;}
  if(!rig.stills.has(name))rig.stills.set(name,roundScreenTexture(rig.standby,name));
  rig.panel.map=rig.stills.get(name);rig.shown=name;
}
function disposeRoundScreen(scene){
  const rig=roundScreens.get(scene);if(!rig)return;
  stageRoundScreen(scene);for(const map of rig.stills.values())map.dispose();
  rig.winnerMap?.dispose();roundScreens.delete(scene);
}
function stageDrawCamera(canvas,camera,rest,cue){
  const push=cue?.push??0,lift=cue?.lift??0;
  camera.position.copy(rest);camera.position.y-=.29*lift;camera.position.z-=2.25*push;
  if(cue?.protectRail){
    // A rolling ball and the brass end stop must both clear the actual dock,
    // including when the page rotates, resizes or goes fullscreen mid-draw.
    const surface=canvas.getBoundingClientRect();
    const dock=canvas.closest(".show")?.querySelector(".draw-dock")?.getBoundingClientRect();
    if(dock&&surface.height){
      camera.updateMatrixWorld(true);
      const end=new L(.30,.065,2.46).project(camera);
      const py=(1-end.y)*surface.height*.5;
      const limit=dock.top-surface.top-8;
      if(py>limit){
        const k=surface.height*.5*camera.projectionMatrix.elements[5]/(camera.position.z-2.46);
        camera.position.y-=Math.min(.68,(py-limit)/k);
      }
    }
  }
  canvas.dataset.drawShot=cue?.protectRail?"outlet":push>.045?"push":"wide";
}
