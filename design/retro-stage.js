/* Retro stage art. Cat host geometry and materials still use the original su(). */
const retroMaps=new Map();
function retroMap(kind,repeatX=1,repeatY=1){
  const id=[kind,repeatX,repeatY].join(":");
  if(retroMaps.has(id))return retroMaps.get(id);
  const palette={
    brick:[[139,82,68],[68,54,58]],stone:[[123,127,139],[54,59,71]],
    tile:[[178,145,128],[87,74,78]],metal:[[126,151,161],[54,67,77]],
    oxide:[[132,92,100],[55,44,54]],brass:[[176,142,101],[92,70,59]],
    rubber:[[77,82,95],[28,35,48]]
  };
  const [ink,seam]=palette[kind];
  const map=Zi(128,128,ctx=>{
    const rand=dS(1589+kind.charCodeAt(0));
    const pix=ctx.createImageData(128,128);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const row=y>>4, xx=(x+(row%2)*16)%32, yy=y%16;
      const mortar=kind==="brick"?xx<2||yy<2:kind==="tile"?(x%32<2||y%32<2):false;
      const block=Math.sin(Math.floor(x/8)*19.47+Math.floor(y/8)*11.61)*13+Math.sin(Math.floor(x/4)*12.2+Math.floor(y/4)*5.31)*8;
      const tile=(kind==="brick"||kind==="tile"||kind==="stone")?Math.sin(Math.floor((x+(row%2)*16)/32)*8.19+row*9.17)*11:0;
      let wear=block+tile+(rand()-.5)*24;
      if(kind==="metal"||kind==="brass"||kind==="oxide"){
        const scratch= Math.sin(y*4.353)*4 + ((x+y*5)%127===0?45:0);
        const chipped=(x<4||x>123||y<3||y>124)?22:0;
        wear=wear*.6+scratch+chipped;
      }
      if(kind==="stone"&&((x+y*3)%89===0))wear-=28;
      const tint=mortar?seam:ink;
      const j=(y*128+x)*4;
      for(let c=0;c<3;c++)pix.data[j+c]=tint[c]+wear*(mortar?.45:1);
      pix.data[j+3]=255;
    }
    ctx.putImageData(pix,0,0);
    if(kind==="metal"||kind==="oxide"||kind==="brass"){
      ctx.fillStyle="#26364675";ctx.fillRect(2,2,124,1);ctx.fillRect(2,125,124,1);
      ctx.fillStyle="#f4e6c570";
      for(const [x,y] of [[7,7],[119,7],[7,119],[119,119]]){ctx.fillRect(x,y,4,3);ctx.fillStyle="#242b3860";ctx.fillRect(x,y+2,4,2);ctx.fillStyle="#f4e6c570"}
    }
  });
  map.wrapS=map.wrapT=1000;map.repeat.set(repeatX,repeatY);
  map.magFilter=1003;map.minFilter=1003;map.generateMipmaps=false;
  retroMaps.set(id,map);return map;
}
function retroMat(color,kind=null,rx=1,ry=1) {
  return new Fo({color,map:kind?retroMap(kind,rx,ry):null,flatShading:true,shininess:kind==="metal"?18:7,specular:kind==="metal"?0x464a53:0x1d1b1d,side:We});
}
// Focused warm-white keys keep the cats bright without flooding the blue set.
function stageSpot(scene,from,to,color,intensity,angle){
  // Spot light class is stripped from the original self-contained viewer;
  // the renderer retains spot uniforms. This local key casts no live shadows.
  const light=new Vh(color,intensity);
  light.type="SpotLight";light.isSpotLight=true;
  light.distance=10;light.decay=2;light.angle=angle;light.penumbra=.69;
  light.target=ce(scene,...to);light.position.set(...from);
  light.shadow={matrix:new Me()};scene.add(light);return light;
}
function studioKeys(scene){
  const light=(color,intensity,position,target)=>{const key=new Ra(color,intensity);key.position.set(...position);key.target=ce(scene,...target);scene.add(key)};
  light("#fff0e5",1.54,[-4.7,6.2,5.2],[0,1.5,0]);
  light("#fff5ed",.69,[4.9,3.8,6.4],[0,1.7,0]);
  light("#c6d6fa",1.64,[.4,4.8,-3.4],[0,1.2,0]);
  scene.add(new Tg("#d4daef","#756b7a",.79));
  stageSpot(scene,[-4.46,3.04,5.10],[-3.61,1.48,.34],"#fff2e7",45,.44);
  stageSpot(scene,[3.15,2.86,5.19],[3.62,1.49,.31],"#fff3e9",44,.43);
  stageSpot(scene,[1.58,4.74,5.02],[0,1.77,.21],"#ffede0",31,.37);
}
function retroPool(n,x,z,w,d,color,opacity){
  const tex=Zi(80,80,c=>{const g=c.createRadialGradient(40,40,1,40,40,39);g.addColorStop(0,"#ffffff");g.addColorStop(.42,"#ffffff9c");g.addColorStop(1,"#ffffff00");c.fillStyle=g;c.fillRect(0,0,80,80)});
  const plane=en(n,new Ki(w,d),new Ji({color,map:tex,transparent:true,opacity,blending:Ka,depthWrite:false}),x,.033,z);
  plane.rotation.x=-Math.PI/2;plane.renderOrder=-1;
}

function retroBox(parent, mat, x,y,z, w,h,d) {
  return en(parent,new Es(w,h,d),mat,x,y,z);
}
function retroBackground(){return new Ji({color:"#11162c"}).color;}
function broadcastDisplay(){
  const map=Zi(384,160,c=>{
    const g=c.createLinearGradient(0,0,0,160);
    g.addColorStop(0,"#101a49");g.addColorStop(.52,"#254a9a");g.addColorStop(1,"#35326d");
    c.fillStyle=g;c.fillRect(0,0,384,160);
    c.save();c.translate(178,93);c.rotate(-.12);
    c.strokeStyle="#c68b9390";c.lineWidth=6;c.beginPath();c.ellipse(0,0,147,38,0,.06,Math.PI*1.51);c.stroke();
    c.strokeStyle="#ffdacd";c.lineWidth=2;c.beginPath();c.ellipse(0,0,146,34,0,.18,Math.PI*1.37);c.stroke();c.restore();
    function star(x,y,w){c.fillStyle="#ffe4c5";c.beginPath();c.moveTo(x,y-w);c.lineTo(x+w*.27,y-w*.24);c.lineTo(x+w,y);c.lineTo(x+w*.27,y+w*.24);c.lineTo(x,y+w);c.lineTo(x-w*.27,y+w*.24);c.lineTo(x-w,y);c.lineTo(x-w*.27,y-w*.24);c.fill()}
    for(const [x,y,w] of [[61,35,10],[235,47,8],[329,115,8],[124,13,4],[195,122,4],[27,92,5]])star(x,y,w);
    for(const [x,y,z] of [[119,48,14],[273,92,8],[92,100,7]]){
      c.fillStyle="#d47c91";c.beginPath();c.arc(x,y,z,0,7);c.fill();
      c.fillStyle="#ffc6ae";c.beginPath();c.arc(x-3,y-3,z*.63,0,7);c.fill();
    }
    c.save();c.translate(273,42);c.rotate(-.40);
    c.fillStyle="#ffdbac";c.fillRect(-27,-13,54,26);c.fillRect(-23,-16,46,32);
    c.strokeStyle="#845971";c.lineWidth=2;c.strokeRect(-21,-10,42,20);
    c.fillStyle="#845971";c.fillRect(-4,-5,8,10);c.fillRect(-7,-2,14,4);c.restore();
    const rand=dS(1704);
    for(let i=0;i<3700;i++){c.fillStyle=i%2?"#ddcbff24":"#1011275e";c.fillRect(rand()*384|0,rand()*160|0,1,1)}
    c.fillStyle="#101a3830";for(let j=1;j<160;j+=2)c.fillRect(0,j,384,1);
  });map.magFilter=1003;map.minFilter=1003;map.generateMipmaps=false;return map;
}
// A paired set of theatre cans, with actual cone lights and softly feathered
// atmospheric shafts. Beam, lens and floor footprint share the same aim point.
function stageBeamMaterial(strength){
  return new si({
    side:We,transparent:true,depthWrite:false,forceSinglePass:true,
    blending:Ka,uniforms:{tint:{value:new qt("#ffe8d7")},strength:{value:strength},constrict:{value:1}},
    vertexShader:`
      varying vec2 beam;
      void main(){
        beam=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float strength,constrict;
      varying vec2 beam;
      void main(){
        float rim=abs(beam.x*2.-1.)*constrict;
        float profile=(1.-smoothstep(.28,1.,rim))*(.55+.45*exp(-4.5*rim*rim));
        float along=smoothstep(0.,.065,beam.y)
          *mix(1.,.57,beam.y)*(1.-smoothstep(.82,1.,beam.y));
        gl_FragColor=vec4(tint,profile*along*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
function stageFocus(scene){
  const casing=retroMat("#4a4555","rubber"),rear=retroMat("#383747","metal"),edge=retroMat("#777082","metal");
  const iris=new Ji({color:"#fff2d4"}),lens=new Ji({color:"#fff9ed"});
  const poolMap=Zi(112,112,c=>{
    const g=c.createRadialGradient(56,56,0,56,56,56);
    g.addColorStop(0,"#fff6e5f1");g.addColorStop(.25,"#ffe8c9c7");g.addColorStop(.56,"#ffdfc77b");
    g.addColorStop(.82,"#ffd2bd34");g.addColorStop(1,"#ffd2bd00");c.fillStyle=g;c.fillRect(0,0,112,112);
  });
  const focus=[
    {x:5.49,y:5.62,z:-2.34,hx:3.48,hz:1.06,power:46,strength:.237,spread:1.24,pool:.34},
    {x:2.64,y:5.62,z:-2.58,hx:1.78,hz:1.02,power:25,strength:.173,spread:.86,pool:.25}
  ];
  // Keep the original four cans and add one axis key over the draw drum.
  // It sits forward of the host cans: same screen row, but aimed through
  // the front acrylic rather than lighting the machine only from behind.
  const drumKey={x:0,y:5.08,z:.29,hx:0,hz:1.20,power:9.8,strength:.208,spread:.84,pool:.22,center:true};
  const positions=[...[-1,1].flatMap(sign=>focus.map(lamp=>[sign,lamp])),[0,drumKey]];
  for(const [sign,lamp] of positions){
    const from=new L(sign*lamp.x,lamp.y,lamp.z),hit=new L(sign*lamp.hx,.014,lamp.hz);
    const beam=stageBeamMaterial(lamp.strength);
    const poolMat=new Ji({color:"#fff7ed",map:poolMap,side:We,transparent:true,depthWrite:false,blending:Ka,opacity:lamp.pool});
    const axis=hit.clone().sub(from).normalize();
    const barrel=ce(scene,...from.toArray());barrel.name=lamp.center?"Centered lotto-machine spotlight":"Suspended warm-white stage spotlight";
    barrel.quaternion.setFromUnitVectors(new L(0,0,1),axis);
    const can=ie(barrel,casing,0,0,-.265,.273,.320,.54,8);can.rotation.x=Math.PI/2;
    pi(barrel,rear,0,0,-.510,.282,.099,8);
    for(const x of [-.136,0,.136])retroBox(barrel,edge,x,.23,-.319,.052,.08,.25);
    pi(barrel,edge,0,0,-.015,.333,.094,8);
    pi(barrel,rear,0,0,.035,.283,.060,8);
    pi(barrel,iris,0,0,.069,.241,.035,10);
    pi(barrel,lens,0,0,.091,.205,.026,10);
    // Low-poly shaping flaps around the light opening.
    for(const j of [-1,1]){
      const side=retroBox(barrel,casing,j*.330,0,.124,.062,.457,.229);side.rotation.y=j*.33;
      const flap=retroBox(barrel,rear,0,j*.276,.114,.467,.055,.190);flap.rotation.x=-j*.26;
      pi(barrel,edge,j*.223,0,-.24,.092,.063,6).rotation.y=Math.PI/2;
    }
    const mount=from.clone().addScaledVector(axis,-.42);
    const anchor=[from.x,from.y+.746,from.z-.35],half=.36;
    tn(scene,rear,anchor,[mount.x,mount.y+.37,mount.z],.069,.056,6);
    retroBox(scene,edge,anchor[0],anchor[1]+.046,anchor[2],.38,.11,.285);
    for(const k of [-1,1]){
      tn(scene,casing,[mount.x,mount.y+.372,mount.z],[mount.x+k*half,mount.y+.283,mount.z],.045,.045,4);
      tn(scene,casing,[mount.x+k*half,mount.y+.283,mount.z],[mount.x+k*half,mount.y-.014,mount.z],.048,.053,4);
    }
    const opening=from.clone().addScaledVector(axis,.106);
    _s(scene,opening.x,opening.y,opening.z+.04,lamp.center?.69:.64,lamp.center?"#ffe9d2":"#ffdeb6",.37);
    const flare=scene.children.at(-1);
    const localKey=stageSpot(scene,opening.toArray(),hit.toArray(),lamp.center?"#fff5e9":"#fff2e7",lamp.power,Math.atan(lamp.spread/(lamp.center?5.12:6.4)));
    // View-facing translucent cone through the static, orthogonal-pitch camera.
    const side=new L().crossVectors(axis,new L(0,0,1)).normalize();
    const end=hit.clone().addScaledVector(axis,-.003);
    const fan=yn(scene,beam,[
      opening.clone().addScaledVector(side,-.194).toArray(),opening.clone().addScaledVector(side,.194).toArray(),
      end.clone().addScaledVector(side,lamp.spread).toArray(),end.clone().addScaledVector(side,-lamp.spread).toArray()
    ],[[0,1,2],[0,2,3]],[[0,0],[1,0],[1,1],[0,1]]);
    fan.name="Warm white spotlight shaft";fan.renderOrder=1;
    const tilt=new L(axis.x,0,axis.z).normalize(),across=new L(-tilt.z,0,tilt.x);
    const center=hit.clone().addScaledVector(tilt,.132);
    const footprint=yn(scene,poolMat,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
      center.clone().addScaledVector(across,lamp.spread*u).addScaledVector(tilt,lamp.spread*1.225*v).toArray()
    ),[[0,1,2],[0,2,3]],[[0,0],[1,0],[1,1],[0,1]]);
    footprint.name="Warm spotlight on checkered stage floor";footprint.renderOrder=-1;
    const fanPos=fan.geometry.attributes.position, poolPos=footprint.geometry.attributes.position;
    const target=localKey.target.position, axes=new L(),lateral=new L(),lean=new L(),width=new L(),lensCenter=new L(),land=new L(),v=new L();
    const front=new L(0,0,1), corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
    let oldX=hit.x,oldZ=hit.z;
    function aim(x,z){
      if(x===oldX&&z===oldZ)return;oldX=x;oldZ=z;
      target.set(x,hit.y,z);axes.copy(target).sub(from).normalize();
      barrel.quaternion.setFromUnitVectors(front,axes);
      lensCenter.copy(from).addScaledVector(axes,.106);
      localKey.position.copy(lensCenter);flare.position.copy(lensCenter);flare.position.z+=.04;
      lateral.crossVectors(axes,front).normalize();
      for(let i=0;i<4;i++){
        v.copy(i<2?lensCenter:target).addScaledVector(lateral,[-.194,.194,lamp.spread,-lamp.spread][i]);
        if(i>=2)v.addScaledVector(axes,-.003);
        fanPos.setXYZ(i,v.x,v.y,v.z);
      }
      lean.set(axes.x,0,axes.z).normalize();width.set(-lean.z,0,lean.x);
      land.copy(target).addScaledVector(lean,.132);
      corners.forEach(([u,vv],i)=>{
        v.copy(land).addScaledVector(width,lamp.spread*u).addScaledVector(lean,lamp.spread*1.225*vv);
        poolPos.setXYZ(i,v.x,v.y,v.z);
      });
      fanPos.needsUpdate=poolPos.needsUpdate=true;
      fan.geometry.computeBoundingSphere();footprint.geometry.computeBoundingSphere();
    }
    motionSpot(scene,localKey,beam,poolMat,sign,lamp.x<4,hit,aim);
  }
}
function retroStage(scene){
  const gold=retroMat("#ffcc86","brass",2,1), navy=retroMat("#3a4270","metal",2,1), red=retroMat("#e95677","oxide",1,3);
  const glow=new Ji({color:"#ffe3ac"}), frost=new Ji({color:"#fff3df"});
  const size=34,checker=Zi(128,128,c=>{
    const ran=dS(382),d=c.createImageData(128,128);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const i=(y*128+x)*4,q=((x>=64)===(y>=64)?[117,91,122]:[64,64,104]);
      const v=(ran()-.5)*12+Math.sin((x>>2)*11.13+(y>>2)*1.88)*4-(x%64===0||y%64===0?16:0);
      for(let j=0;j<3;j++)d.data[i+j]=q[j]+v;d.data[i+3]=255;
    }c.putImageData(d,0,0);
  });checker.wrapS=checker.wrapT=1000;checker.repeat.set(10,8);checker.magFilter=1003;
  const floor=en(scene,new Ki(size,25),new Fo({color:"#d7c6dd",map:checker,specular:0x645369,shininess:37}),0,-.008,4);
  floor.rotation.x=-Math.PI/2;
  const panel=new Ji({map:broadcastDisplay(),side:We});
  registerRoundScreen(scene,panel);
  const coords=(a,y,d=0)=>[11.5*Math.sin(a),y,-5.4+5.5*(1-Math.cos(a))+d];
  for(let k=0;k<28;k++){
    const a=(k/28-.5)*2.44,b=((k+1)/28-.5)*2.44;
    for(const [lo,hi,material,d] of [[0,1.44,navy,0],[1.44,6.11,panel,0],[6.11,8.2,navy,0],[.15,.27,gold,.12],[1.06,1.22,gold,.08],[1.40,1.52,gold,.07],[6.09,6.27,gold,.15],[7.09,7.20,gold,.11]]){
      yn(scene,material,[coords(a,lo,d),coords(b,lo,d),coords(b,hi,d),coords(a,hi,d)],[[0,1,2],[0,2,3]],[[k/28,0],[(k+1)/28,0],[(k+1)/28,1],[k/28,1]]);
    }
    if(k%3===1){const [x,y,z]=coords((a+b)/2,6.53,.24);
      retroBox(scene,navy,x,y,z,.40,.24,.20);
      const bulb=retroBox(scene,frost,x,y-.01,z+.10,k%2?.29:.39,.172,.03);
      _s(scene,x,y,z+.16,.91,"#ffb778",.63);motionBulb(scene,bulb,scene.children.at(-1),true);
    }
    if(k%2===0){const [x,y,z]=coords((a+b)/2,1.31,.11);
      const bulb=retroBox(scene,glow,x,y,z,.17,.115,.07);_s(scene,x,y,z+.12,.37,"#ffbd7b",.45);motionBulb(scene,bulb,scene.children.at(-1),false);
      if(k%4===0)retroPool(scene,x,-3.0,1.03,2.1,"#ffb07c",.20);
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){const [x,,z]=coords(side*(.64+j*.019),0,.15);
      retroBox(scene,red,x,3.73,z,.26,7.46,.27+j*.13);
    }
    const [x,,z]=coords(side*.77,0,.17);
    retroBox(scene,navy,x,3.65,z,.78,7.3,.35);
    retroBox(scene,gold,x,5.51,z+.26,.34,.82,.17);
    retroBox(scene,frost,x,5.51,z+.37,.16,.60,.08);
    _s(scene,x,5.51,z+.45,.88,"#ffb673",.54);
    const tile=retroMat("#917691","stone");
    for(let j=0;j<3;j++){
      const y=2.05+j*.61,zz=z+.19;
      yn(scene,tile,[[x-.31,y-.31,zz],[x+.31,y-.31,zz],[x+.31,y+.27,zz],[x-.31,y+.27,zz],[x,y,zz+.28]],[[0,1,4],[1,2,4],[2,3,4],[3,0,4]],[[0,0],[1,0],[1,1],[0,1],[.5,.5]]);
    }
    retroPool(scene,side*3.7,.71,3.46,2.42,"#ffc695",.29);
    retroPool(scene,side*3.45,1.24,.81,1.62,"#ffd3a9",.24);
    retroPool(scene,side*5.7,.89,1.28,2.68,"#ffb585",.19);
  }
  retroPool(scene,0,1.69,1.23,2.54,"#ffca9b",.29);
  retroPool(scene,0,.05,5.0,3.22,"#a095fb",.11);
  stageFocus(scene);addStageStars(scene,coords);
}
// View-dependent reflection with cool transmission through the clear acrylic.
function drumGlass(tint,opacity,reflectivity){
  return new si({
    side:We,transparent:true,forceSinglePass:true,depthWrite:false,
    uniforms:{tint:{value:new qt(tint)},density:{value:opacity},polish:{value:reflectivity}},
    vertexShader:`
      varying vec3 paneNormal, toEye;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        toEye=-p.xyz;
        paneNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float density, polish;
      varying vec3 paneNormal, toEye;
      float softbox(vec3 r,vec3 center,vec2 size,float edge){
        vec3 u=normalize(cross(vec3(0.,1.,0.),center)), v=cross(center,u);
        vec2 p=abs(vec2(dot(r,u),dot(r,v)));
        return max(0.,smoothstep(.08,.75,dot(r,center)))*
          (1.-smoothstep(size.x,size.x+edge,p.x))*(1.-smoothstep(size.y,size.y+edge,p.y));
      }
      void main(){
        vec3 eye=normalize(toEye), n=normalize(paneNormal);
        if(dot(eye,n)<0.)n=-n;
        vec3 r=reflect(-eye,n);
        float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),2.0);
        float rig=softbox(r,normalize(vec3(.05,.77,-.64)),vec2(.58,.080),.12)
          +.77*softbox(r,normalize(vec3(-.69,.30,-.65)),vec2(.14,.25),.09)
          +.64*softbox(r,normalize(vec3(.68,.46,-.58)),vec2(.12,.24),.10);
        float bounce=smoothstep(.12,.93,-r.y)*.31;
        float reflected=min(1.,(rig+bounce)*polish);
        vec3 hue=mix(tint,vec3(1.,.81,.65),reflected);
        gl_FragColor=vec4(hue,density+.31*fresnel*polish+.45*reflected);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
const quadUV=[[0,0],[1,0],[1,1],[0,1]],quadIX=[[0,1,2],[0,2,3]];
function softboxPlate(){
  const texture=Zi(96,48,c=>{
    const edge=c.createLinearGradient(0,0,0,48);
    for(const [i,a] of [[0,0],[.12,.12],[.27,.58],[.41,.98],[.57,.84],[.74,.42],[.92,.09],[1,0]])edge.addColorStop(i,`rgba(255,255,255,${a})`);
    c.fillStyle=edge;c.fillRect(0,0,96,48);
    c.globalCompositeOperation="destination-in";
    const ends=c.createLinearGradient(0,0,96,0);ends.addColorStop(0,"#ffffff0c");ends.addColorStop(.18,"#fff");ends.addColorStop(.79,"#fff");ends.addColorStop(1,"#ffffff08");
    c.fillStyle=ends;c.fillRect(0,0,96,48);
  });texture.magFilter=1003;return texture;
}
// The machine body keeps its original nonuniform scale. Divide a true
// world-space sphere by that scale only for the acrylic's local vertices.
const drumMachineScale=[.85,.9605,.85],drumOrigin=[0,2.80,.10],drumWorldRadius=1.231;
const drumRadius=drumMachineScale.map(scale=>drumWorldRadius/scale);
const drumCuts=[-.81,-.55,-.27,.27,.55,.81];
const drumTrayHeight=x=>{
  const v=Math.min(.81,Math.abs(x));
  // Lift only the outer ends enough to clear the new curved lower wall.
  return 1.647+.113*(v/.81)**2.2+.102*Math.max(0,(v-.44)/.37)**1.35;
};
function drumTraySurface(x){
  let i=1;
  while(i<drumCuts.length-1&&x>drumCuts[i])i++;
  const a=drumCuts[i-1],b=drumCuts[i],t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return drumTrayHeight(a)*(1-t)+drumTrayHeight(b)*t;
}
let roundDrumData;
const demoMachineHardware=new WeakMap();
function roundDrum(){
  if(roundDrumData)return roundDrumData;
  const n=24,latitudes=[-90,-72,-54,-36,-18,0,18,36,54,72,90];
  const disk=(degrees,k)=>{
    const t=degrees*Math.PI/180,a=k*Math.PI*2/n,c=Math.cos(t);
    return [drumRadius[0]*c*Math.cos(a),drumRadius[1]*c*Math.sin(a),drumRadius[2]*Math.sin(t)];
  };
  const bands=latitudes.map(d=>d===90||d===-90?[[0,0,Math.sign(d)*drumRadius[2]]]:
    Array.from({length:n},(_,k)=>disk(d,k)));
  const panels=[],walls=[];
  function add(raw,near,port){
    const p=raw.slice();
    const normal=(a,b,c)=>{
      const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);
      return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    };
    let n=normal(p[0],p[1],p[2]);
    if(n.reduce((v,x,i)=>v+x*p[0][i],0)<0){p.reverse();n=n.map(x=>-x);}
    const length=Math.hypot(...n);
    n=n.map(x=>x/length);
    const plane=n.reduce((v,x,i)=>v+x*p[0][i],0);
    // Same panels for visible glass and physical contacts, inset by the
    // acrylic thickness so the spinning numbers do not cut the glass.
    walls.push([-n[0],-n[1],-n[2],plane-.012]);
    panels.push({points:p.map(v=>v.map((x,i)=>x+drumOrigin[i])),near,port});
  }
  for(let b=0;b<bands.length-1;b++)for(let j=0;j<n;j++){
    const p=bands[b],q=bands[b+1],k=(j+1)%n,near=latitudes[b]>=0;
    const port=b>=3&&b<=6&&(j===17||j===18);
    if(p.length===1)add([p[0],q[j],q[k]],near,port);
    else if(q.length===1)add([p[j],q[0],p[k]],near,port);
    else add([p[j],q[j],q[k],p[k]],near,port);
  }
  return roundDrumData={panels,walls,inner:Math.min(...walls.map(p=>p[3])),
    hoop:bands[5].map(v=>v.map((x,i)=>x+drumOrigin[i]))};
}
function drumTraySpan(x){
  // Trim the old tray's corners where the former flat-sided case was wider.
  const open=1-(x/drumRadius[0])**2-((drumTrayHeight(x)-drumOrigin[1])/drumRadius[1])**2;
  const rim=drumRadius[2]*Math.sqrt(Math.max(0,open))-.045;
  return [Math.max(-.506,drumOrigin[2]-rim),Math.min(.556,drumOrigin[2]+rim)];
}
function drumTray(root,metal,lining,gatePieces){
  const tray=ce(root);
  for(let i=0;i<drumCuts.length-1;i++){
    const x=drumCuts[i],xx=drumCuts[i+1],y=drumTrayHeight(x),yy=drumTrayHeight(xx);
    const [back,front]=drumTraySpan(x),[bb,ff]=drumTraySpan(xx);
    const plate=yn(tray,lining,[[x,y,front],[xx,yy,ff],[xx,yy,bb],[x,y,back]],quadIX,quadUV);
    const frontRail=tn(tray,metal,[x,y-.02,front],[xx,yy-.02,ff],.027,.027,4);
    const backRail=tn(tray,metal,[x,y-.026,back],[xx,yy-.026,bb],.023,.023,4);
    if(i===2)gatePieces.push(plate,frontRail,backRail);
  }
}
function drumRoundGlass(root,gatePieces){
  const chamber=roundDrum(),rear=drumGlass("#566897",.066,.21),front=drumGlass("#8eabd8",.040,.53);
  for(const near of [false,true])for(const port of [false,true]){
    const points=[],faces=[],uv=[];
    for(const pane of chamber.panels){
      if(pane.near!==near||pane.port!==port)continue;
      const k=points.length;points.push(...pane.points);uv.push(...quadUV.slice(0,pane.points.length));
      faces.push([k,k+1,k+2]);if(pane.points.length===4)faces.push([k,k+2,k+3]);
    }
    const glass=yn(root,near?front:rear,points,faces,uv);
    glass.name=near?"Spherical acrylic front, low-poly facets":"Spherical acrylic rear, low-poly facets";
    glass.renderOrder=near?4:2;
    if(port)gatePieces.push(glass);
  }
  return chamber.hoop;
}
function roundDrumFront(x,y){
  const n=1-(x/drumRadius[0])**2-((y-drumOrigin[1])/drumRadius[1])**2;
  return drumOrigin[2]+drumRadius[2]*Math.sqrt(Math.max(0,n));
}
function drumRail(root,mat,x,y,xx,yy,n,r){
  let p=[x,y,roundDrumFront(x,y)+.040];
  for(let i=1;i<=n;i++){
    const u=i/n,a=x+(xx-x)*u,b=y+(yy-y)*u,q=[a,b,roundDrumFront(a,b)+.040];
    tn(root,mat,p,q,r,r,5);p=q;
  }
}
function globeTopReflection(root,texture){
  const material=new Ji({color:"#fff6e6",map:texture,side:We,transparent:true,depthWrite:false,opacity:.72});
  // Reflection of the center lamp across the upper curved acrylic. It
  // stays on the glass and leaves the numbered lower half unobstructed.
  const points=[],faces=[],uv=[];
  for(let i=0;i<=5;i++){
    const s=i/5,x=(s-.5)*1.08,y=3.952-.123*Math.pow(2*s-1,2);
    for(const [dy,v] of [[-.077,0],[.029,1]]){
      const h=y+dy;points.push([x,h,roundDrumFront(x,h)+.018]);uv.push([s,v]);
    }
    if(i){const k=2*i;faces.push([k-2,k,k+1],[k-2,k+1,k-1]);}
  }
  yn(root,material,points,faces,uv).renderOrder=5;
}
function drumBall(root,ball,j){
  const {x,y,z,r,num,color}=ball;
  const map=Zi(192,96,c=>{
    c.fillStyle=color;c.fillRect(0,0,192,96);
    const rand=dS(4589+num);
    for(let k=0;k<970;k++){
      c.fillStyle=k%2?"#58618021":"#fff2dc35";
      c.fillRect(rand()*192|0,rand()*96|0,k%4===0?2:1,1);
    }
    for(const u of [48,144]){
      c.beginPath();c.arc(u,49,12.5,0,Math.PI*2);
      c.fillStyle="#f6e8d5";c.fill();
      c.font="800 15px monospace";c.fillStyle="#282338";c.textAlign="center";c.textBaseline="middle";
      c.fillText(String(num),u,50);
    }
  });map.magFilter=1003;
  const mat=new Fo({map,flatShading:true,specular:0x938390,shininess:29});
  const mesh=en(root,new $i(r,11,7),mat,x,y,z);
  mesh.rotation.set((j%4-1.5)*.20,((j*7)%9-4)*.085,(j%5-2)*.17);
  mesh.name="Numbered ball "+num;return mesh;
}
function stageBallStack(root){
  // Settle each ball on the shallow tray or on balls already placed below it.
  const stack=[];
  const positions=[
    [-.632,.295,.224,9,"#de575e"],[-.179,.408,.228,5,"#eabe70"],[.275,.390,.220,12,"#ebdbcb"],[.690,.261,.219,23,"#e88393"],
    [-.586,-.183,.227,2,"#e6d7c8"],[-.126,-.130,.220,16,"#db6274"],[.327,-.185,.229,7,"#e3a860"],[.757,-.193,.213,20,"#e8cfc4"],
    [-.402,.168,.210,4,"#eaa874"],[.033,.156,.222,26,"#e5859c"],[.481,.082,.219,18,"#da606d"]
  ];
  for(const [x,z,r,num,color] of positions){
    let y=drumTraySurface(x)+r-.002;
    for(const other of stack){
      const tangent=(r+other.r-.005)**2-(x-other.x)**2-(z-other.z)**2;
      if(tangent>0)y=Math.max(y,other.y+Math.sqrt(tangent));
    }
    stack.push({x,y,z,r,num,color});
  }
  return stack.map((ball,j)=>drumBall(root,ball,j));
}
function retroMachine(scene){
  const root=ce(scene,0,0,.02);root.name="Lotto draw machine";root.scale.set(...drumMachineScale);
  const slate=retroMat("#c9c5d0","metal"),dark=retroMat("#4f354e","stone"),iron=retroMat("#ffc977","brass",1,2),rust=retroMat("#fa3c55","oxide",2,1),brass=retroMat("#ffca7f","brass");
  ss(root,0,.012,.05,4.8,3.4,.66);
  const plinth=ie(root,dark,0,.19,0,1.62,1.77,.38,8);plinth.rotation.y=Math.PI/8;
  const body=ie(root,rust,0,.70,0,1.27,1.54,.74,8);body.rotation.y=Math.PI/8;
  const cap=ie(root,iron,0,1.14,0,1.35,1.29,.17,8);cap.rotation.y=Math.PI/8;
  const shoe=ie(root,iron,0,.33,0,1.61,1.65,.14,8);shoe.rotation.y=Math.PI/8;
  for(const [x,w,z,angle] of [[-.96,.49,1.30,-.76],[.96,.49,1.30,.76]]){
    const grate=ce(root,x,.72,z);grate.rotation.y=angle;
    retroBox(grate,slate,0,0,0,w,.31,.055);
    for(const y of [-.083,0,.083])retroBox(grate,dark,0,y,.033,w-.12,.043,.018);
    for(const j of [-1,1])for(const y of [-.11,.11])en(grate,new $i(.023,5,3),brass,j*(w*.5-.037),y,.041);
  }
  // Static ball outlet: a dark inset throat, low-poly brass surround and return tray.
  const outletDark=new Ji({color:"#131022",side:We});
  const journal=ce(root,0,.40,1.54);journal.name="Mechanical ball outlet (static)";
  const arch=[[-.44,.02],[-.44,.32],[-.30,.53],[-.12,.60],[.12,.60],[.30,.53],[.44,.32],[.44,.02]];
  const mouth=arch.map(([x,y])=>[x*.72,.035+y*.76]);
  yn(journal,outletDark,mouth.map(([x,y])=>[x,y,.085]),[[0,1,2],[0,2,3],[0,3,4],[0,4,5],[0,5,6],[0,6,7]],mouth.map(([x,y])=>[x+.5,y]));
  for(let j=0;j<arch.length-1;j++){
    const [a,b]=[arch[j],arch[j+1]], [c,d]=[mouth[j],mouth[j+1]];
    yn(journal,iron,[[...a,.13],[...b,.13],[...d,.13],[...c,.13]],quadIX,quadUV);
    yn(journal,brass,[[...a,-.04],[...b,-.04],[...b,.13],[...a,.13]],quadIX,quadUV);
  }
  yn(journal,dark,[[-.32,.021,.08],[.32,.021,.08],[.42,-.025,.52],[-.42,-.025,.52]],quadIX,quadUV);
  for(const j of [-1,1])tn(journal,brass,[j*.32,.066,.13],[j*.43,.025,.52],.044,.053,5);
  tn(journal,iron,[-.43,.025,.52],[.43,.025,.52],.053,.053,5);
  for(const side of [-1,1]){
    tn(root,iron,[side*1.19,1.16,.36],[side*1.42,2.70,.23],.19,.23,4);
    tn(root,brass,[side*1.47,1.13,-.10],[side*1.42,2.70,.20],.15,.19,4);
    pi(root,brass,side*1.42,2.68,.32,.26,.36,8);
  }
  const thinRail=retroMat("#a38169","brass",1,2);
  const gatePieces=[],hoop=drumRoundGlass(root,gatePieces);
  for(let j=0;j<hoop.length;j++){
    const edge=tn(root,thinRail,hoop[j],hoop[(j+1)%hoop.length],.018,.018,5);
    if(j===17||j===18)gatePieces.push(edge);
  }
  globeTopReflection(root,softboxPlate());
  // Retain the old external frame and hub height. Only the bail and
  // its narrow retaining strips now follow the curved face of the glass.
  drumRail(root,brass,-1.42,2.68,1.42,2.68,20,.048);
  drumRail(root,iron,.017,2.75,.53,3.832,8,.040);
  drumRail(root,thinRail,-.31,1.64,-.047,2.52,8,.029);
  const hub=roundDrumFront(0,2.68)+.040;
  pi(root,iron,0,2.68,hub+.042,.292,.144,8);
  pi(root,brass,0,2.68,hub+.132,.205,.049,8);
  drumTray(root,thinRail,retroMat("#5e4d5f","metal"),gatePieces);
  demoMachineHardware.set(scene,{root,gatePieces,brass,iron,dark});
  return stageBallStack(root);
}
