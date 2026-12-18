/* The main head, throat, chest and paws are one continuous surface.
   Photo material changes across a welded UV edge, not a geometry gap. */
const kittenTau=2*Math.PI,kittenFurWidth=256,kittenFurHeight=512;
const kittenJawWidth=20,kittenJawRows=8,kittenBodyHeight=.94;
const kittenMaps={
  torso:[3,3,122,120], armLeft:[131,3,60,120], armRight:[195,3,58,120],
  footLeft:[3,132,60,119], footRight:[67,132,60,119], tail:[131,132,122,119], throat:[3,258,249,129]
};
const kittenLerp=(a,b,t)=>a+(b-a)*t;
function kittenFade(a,b,t){
  const s=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return s*s*(3-2*s);
}
function kittenUV(region,u,v){
  const [x,y,w,h]=kittenMaps[region];
  return [(x+.5+u*(w-1))/kittenFurWidth,1-(y+.5+v*(h-1))/kittenFurHeight];
}
function kittenFurSampler(face,right){
  const raw=face?.map?.image, W=304,H=152;
  let atlas;
  try{
    if(raw?.width===W&&raw.height===H){
      const c=document.createElement("canvas");c.width=W;c.height=H;
      const ctx=c.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(raw,0,0);
      atlas=ctx.getImageData(0,0,W,H).data;
    }
  }catch{}
  const throat=right?[210,126,37,14]:[57,123,39,11];
  const crown=right?[192,40,58,19]:[30,34,27,30];
  // The tuxedo's previous "dark cheek" swatch actually crossed much of the
  // white muzzle. Two black forehead swatches keep the dark fur charcoal.
  const cheek=right?[260,106,19,14]:[106,43,22,25];
  const plain={white:right?[203,186,160]:[197,179,169],top:right?[190,125,73]:[29,22,21],side:right?[170,102,59]:[30,23,22]};
  const mirror=t=>1-Math.abs(1-((t%2)+2)%2);
  function patch(rect,u,v,k,def){
    if(!atlas)return def[k];
    const [x,y,w,h]=rect, sx=x+mirror(u)*(w-1),sy=y+mirror(v)*(h-1);
    const ix=Math.floor(sx),iy=Math.floor(sy),p=4*(iy*W+ix),fx=sx-ix,fy=sy-iy;
    return kittenLerp(kittenLerp(atlas[p+k],atlas[p+4+k],fx),kittenLerp(atlas[p+4*W+k],atlas[p+4*W+4+k],fx),fy);
  }
  function diffuse(p,kind,v,pixel,i){
    const [x,y,z]=p;
    // These coordinates share a spatial domain through shoulders and haunches.
    // The photo crops avoid all eyes, ears, nose and mouth pixels.
    const u=.54+x*.86+z*.36+.058*Math.sin(y*3.7);
    const q=.23+y*.76-z*.36+.044*Math.sin(x*3.6);
    const front=kittenFade(.07,.40,z),nearChin=kittenFade(1.60,1.98,y);
    const brokenEdge=.021*Math.sin(11.5*y+5.7*z)+.015*Math.sin(24*x-15*y);
    const edge=right?.34+.047*nearChin:.183+.147*kittenFade(.49,1.47,y)+.042*kittenFade(1.47,1.93,y);
    const softness=right?.089:.064;
    const breadth=1-kittenFade(edge-softness,edge+softness,Math.abs(x+.021+brokenEdge));
    const littleBib=front*breadth*kittenFade(.40,.91,y);
    const napU=.21+1.62*x+.41*z+.070*Math.cos(y*4.0);
    const napV=.27+1.48*y-.53*z+.046*Math.sin(x*5.2);
    const feet=kind.includes("foot")?kittenFade(.28,.88,v):0;
    const paw=kind.includes("arm")?kittenFade(.46,.91,v):0;
    const tail=kind==="tail"?v:0;
    const rung=Math.cos(kittenTau*(y*2.17+.12*Math.sin(x*5.4)+z*.19+.018*Math.sin(x*12+y*9)));
    const ring=Math.cos(kittenTau*(v*4.3+.06*Math.sin(x*5.4+z*6)));
    const sideBand=kittenFade(.19,.65,Math.abs(x))*(1-.55*nearChin);
    const stripe=tail?kittenFade(.12,.88,ring)*.72:kittenFade(.28,.92,rung)*sideBand*.65;
    for(let k=0;k<3;k++){
      const white=patch(throat,u,q,k,plain.white);
      const hair=patch(crown,u,q,k,plain.top);
      const strand=patch(crown,.21+x*1.46+z*.23,.14+y*1.38+x*.14,k,plain.top);
      const rich=patch(cheek,u*.76+.11,q*.83+.12,k,plain.side);
      // Two offset reads from the real photo supply fur detail at the torso's
      // scale rather than introducing procedural speckle or textile patterns.
      const velvet=patch(crown,napU,napV,k,plain.top)-patch(crown,napU+.158,napV+.106,k,plain.top);
      const chinGrain=patch(throat,napU*.84+.15,napV*.79,k,plain.white)-patch(throat,napU*.84+.240,napV*.79+.19,k,plain.white);
      let rgb;
      if(right){
        // A pale golden belly, warm flank fur, and softened tabby bands.
        const gold=[202,139,84][k];
        const latte=[195,134,84][k];
        const fur=kittenLerp(gold,.68*hair+.32*rich,.59);
        const orangeDark=kittenLerp([145,84,47][k],strand,.40);
        const flank=kittenLerp(fur,orangeDark,stripe);
        const tummy=kittenLerp(latte,white,.44);
        const apron=littleBib*.52+front*nearChin*.32;
        rgb=kittenLerp(flank,tummy,apron);
        rgb=kittenLerp(rgb,kittenLerp(tummy,white,.24),Math.max(feet*.68,paw*.71));
        rgb+=velvet*(.215-.08*apron)+chinGrain*(.05+.17*apron);
        if(tail>0)rgb=kittenLerp(rgb,kittenLerp(tummy,white,.26),kittenFade(.77,.99,tail)*.60);
      }else{
        const darkFur=.64*hair+.36*rich;
        const headCoat=kittenLerp([30,23,23][k],Math.min(darkFur,61)+Math.max(0,darkFur-61)*.19,.67);
        // The previous flank read much lighter than the unlit cheek, while
        // the long arm turned almost black. Keep the same photographed hue
        // and balance the two actual receiving surfaces independently.
        const rolloff=kind==="torso"?.74-.04*kittenFade(.30,.59,Math.abs(x)):
          kind==="tail"?.89:kind.includes("arm")?1.16:kind.includes("foot")?.92:.81;
        const coat=headCoat*rolloff*[.94,1.00,1.04][k];
        const photoWhite=white+[-13,-10,-6][k];
        const bibBase=front*(.78*breadth+.22)*nearChin*.69;
        const chest=Math.max(littleBib,bibBase,feet*.91,paw*.90,tail?kittenFade(.81,.99,tail)*.70:0);
        rgb=kittenLerp(coat,photoWhite,chest)+velvet*.15*(1-chest)+chinGrain*.28*chest;
      }
      pixel[i+k]=rgb;
    }
    pixel[i+3]=255;
  }
  function photoPixel(u,v,k){
    const x=Math.max(0,Math.min(W-1.00001,u*W-.5));
    const y=Math.max(0,Math.min(H-1.00001,(1-v)*H-.5));
    const xx=Math.floor(x),yy=Math.floor(y),i=4*(yy*W+xx),f=x-xx,g=y-yy;
    // The original portrait map uses nearest magnification. Exactly match the
    // boundary samples there; blend rows gently toward the lower fur map.
    if(face.map.magFilter===1003)return atlas[4*(Math.round(y)*W+Math.round(x))+k];
    return kittenLerp(kittenLerp(atlas[i+k],atlas[i+4+k],f),
      kittenLerp(atlas[i+4*W+k],atlas[i+4*W+4+k],f),g);
  }
  function throatPhoto(u,v,uv,pixel,i){
    if(!atlas||v<=0)return;
    const j=Math.floor(u*kittenJawWidth)%kittenJawWidth,k=(j+1)%kittenJawWidth,f=u*kittenJawWidth-Math.floor(u*kittenJawWidth);
    const last=uv.at(-1),before=uv.at(-2);
    const read=(ring,axis)=>kittenLerp(ring[j][axis],ring[k][axis],f);
    const exactU=read(last,0),exactV=read(last,1);
    const fade=kittenFade(.13,1,v),extension=(1-v)*(right?.37:.38);
    const col=exactU+(read(before,0)-exactU)*extension*.375;
    const row=exactV+(exactV-read(before,1))*extension;
    const visibleFront=Math.max(0,Math.cos(kittenTau*u));
    // Recover a little photographed fur through the deepest part of the
    // throat. Endpoints still match, and the muzzle keeps its natural shade.
    const reflected=5.5*Math.sin(Math.PI*v)**2*visibleFront**1.6;
    const photoFill=(right?16:15)*Math.sin(Math.PI*v)**2*visibleFront**1.2;
    for(let c=0;c<3;c++)pixel[i+c]=kittenLerp(pixel[i+c],photoPixel(col,row,c),fade)+reflected+photoFill*[.90,1,1.04][c];
  }
  return {diffuse,throatPhoto};
}
function kittenSurfacePoint(loops,u,v){
  const across=loops[0].length,down=loops.length-1,uu=u*across,vv=v*down;
  const j=Math.floor(uu)%across,jj=(j+1)%across,k=Math.min(Math.floor(vv),down-1);
  const f=uu-Math.floor(uu),g=vv-k,a=loops[k],b=loops[k+1];
  return [0,1,2].map(n=>kittenLerp(kittenLerp(a[j][n],a[jj][n],f),kittenLerp(b[j][n],b[jj][n],f),g));
}
function kittenBodyMaterial(face,right,layout,faceUV){
  const fur=kittenFurSampler(face,right),source=face.map;
  const tex=Zi(kittenFurWidth,kittenFurHeight,ctx=>{
    const img=ctx.createImageData(kittenFurWidth,kittenFurHeight);
    for(const [kind,loops] of Object.entries(layout)){
      const [left,top,w,h]=kittenMaps[kind];
      for(let y=-2;y<h+2;y++)for(let x=-2;x<w+2;x++){
        const cyclic=kind==="torso"||kind==="throat"||kind==="tail";
        const u=cyclic?((x%(w-1))+w-1)%(w-1)/(w-1):Math.max(0,Math.min(1,x/(w-1)));
        const v=Math.max(0,Math.min(1,y/(h-1))),i=4*((top+y)*kittenFurWidth+left+x);
        fur.diffuse(kittenSurfacePoint(loops,u,v),kind,v,img.data,i);
        if(kind==="throat")fur.throatPhoto(u,v,faceUV,img.data,i);
      }
    }
    ctx.putImageData(img,0,0);
  });
  tex.magFilter=source.magFilter;tex.minFilter=source.minFilter;tex.anisotropy=source.anisotropy;
  const material=face.clone();material.map=tex;material.flatShading=false;
  return material;
}
function kittenJoinedMesh(parent,yFactor=1){
  const vertices=[], faces=[],uvs=[],masters=[],mates=[];
  function point(position,uv,connect){
    const id=vertices.length;vertices.push(position);uvs.push(uv);
    const master=connect===undefined?id:masters[connect];
    masters.push(master);
    if(master!==id)(mates[master]??=[master]).push(id);
    return id;
  }
  function patch(region,loops,{opening,root,endCap=true}={}){
    const rings=[],m=loops[0].length;
    for(let row=0;row<loops.length;row++){
      const ids=[];
      for(let j=0;j<=m;j++){
        const id=point(loops[row][j%m],kittenUV(region,j/m,row/(loops.length-1)),j===m?ids[0]:row===0?root?.[j]:undefined);
        ids.push(id);
        if(row>0&&j>0&&!opening?.(row-1,j-1)){
          const above=rings[row-1];
          faces.push([above[j-1],above[j],ids[j-1]],[above[j],ids[j],ids[j-1]]);
        }
      }
      rings.push(ids);
    }
    let end=-1;
    if(endCap){
      const last=rings.at(-1),tip=loops.at(-1);
      end=point(tip.reduce((c,p)=>c.map((v,i)=>v+p[i]/m),[0,0,0]),kittenUV(region,.5,1));
      for(let i=0;i<m;i++)faces.push([end,last[i],last[i+1]]);
    }
    return {rings,end};
  }
  function sealNormals(mesh,furSoftNormals){
    const g=mesh.geometry,n=g.attributes.normal;
    g.computeVertexNormals();
    for(const ids of mates){
      if(!ids)continue;
      let x=0,y=0,z=0;
      for(const i of ids){x+=n.getX(i);y+=n.getY(i);z+=n.getZ(i);}
      const l=Math.hypot(x,y,z)||1;
      for(const i of ids)n.setXYZ(i,x/l,y/l,z/l);
    }
    // The set lamps do not cast shadows. The low-poly undercut was instead
    // losing all of the key's diffuse light at once. Relax only the downward
    // component of the front throat shading normals; geometry never moves.
    for(const [i,amount] of furSoftNormals??[]){
      const y=n.getY(i),lift=amount*kittenFade(.035,.64,-y);
      if(lift===0)continue;
      const x=n.getX(i),z=n.getZ(i),yy=y*(1-lift);
      const l=Math.hypot(x,yy,z)||1;
      n.setXYZ(i,x/l,yy/l,z/l);
    }
    n.needsUpdate=true;
  }
  function updatePoint(attribute,i,[x,y,z]){
    attribute.setXYZ(i,x,y*yFactor,z);
  }
  function update(mesh,section,loops){
    const p=mesh.geometry.attributes.position,m=loops[0].length;
    for(let i=1;i<loops.length;i++)for(let j=0;j<=m;j++)updatePoint(p,section.rings[i][j],loops[i][j%m]);
    if(section.end>=0)updatePoint(p,section.end,loops.at(-1).reduce((c,p)=>c.map((v,i)=>v+p[i]/m),[0,0,0]));
    p.needsUpdate=true;
  }
  function attachPortrait(geometry,positions,uv,border){
    const n=kittenJawWidth,start=faces.length,count=positions.length;
    const identity=positions.map((p,i)=>point(p,uv[Math.floor(i/n)][i%n],i>=count-n?border[i%n]:undefined));
    const index=geometry.index.array;
    // Reuse precisely the original portrait triangles above the lower jaw.
    // Omitting the capped bottom means only the continuous throat meets this rim.
    for(let i=0;i<index.length;i+=3){
      const [a,b,c]=[index[i],index[i+1],index[i+2]];
      if(a<count&&b<count&&c<count)faces.push([identity[a],identity[b],identity[c]]);
    }
    return {identity,start};
  }
  function build(material,portraitStart,furSoftNormals){
    const mesh=yn(parent,material,vertices.map(([x,y,z])=>[x,y*yFactor,z]),faces,uvs);
    if(portraitStart!==undefined){
      mesh.geometry.addGroup(0,portraitStart*3,0);
      mesh.geometry.addGroup(portraitStart*3,(faces.length-portraitStart)*3,1);
    }
    mesh.frustumCulled=false;
    sealNormals(mesh,furSoftNormals);
    return mesh;
  }
  return {patch,point,build,vertices,update,updatePoint,sealNormals,attachPortrait};
}
function kittenTorsoLoops(right){
  // Fitted to the front-body reference, not to the old rounded pear.
  // Widths at the chest and hip are close; a slight flank tuck leaves the
  // longer independent hind legs and the straight hanging arms legible.
  const profile=[
    [.632,.490,.290,.282,.025],[.779,.529,.311,.304,.021],[1.008,.535,.322,.311,.018],
    [1.245,.525,.324,.309,.017],[1.484,.532,.335,.309,.017],[1.731,.547,.351,.316,.024],
    [1.981,.568,.358,.323,.035],[2.232,.566,.346,.302,.043],[2.488,.508,.312,.262,.064]
  ];
  return profile.map(([y,w,f,b,z],r)=>Array.from({length:kittenJawWidth},(_,j)=>{
    const a=kittenTau*j/kittenJawWidth,u=Math.sin(a),v=Math.cos(a);
    const offset=(right?1:-1)*.009*(1-kittenFade(.72,1.70,y));
    const x=(w*(right?1:.988)*u)*(1+.014*Math.cos(3*a+.5))+offset;
    return [x,y+.012*Math.sin(a*2+.55)+.017*v*kittenFade(1.74,2.41,y),
      z+v*(v>=0?f:b)+.016*Math.max(0,v)**3-.008*u*u];
  }));
}
function kittenOpening(ids,lo,hi,c){
  return [ids[lo][c],ids[lo][c+1],ids[lo][c+2],ids[lo+1][c+2],ids[hi][c+2],ids[hi][c+1],ids[hi][c],ids[lo+1][c]];
}
function kittenCenter(ring){
  return new L(...ring.reduce((a,p)=>a.map((v,i)=>v+p[i]/ring.length),[0,0,0]));
}
function kittenLegLoops(root,j,right){
  const center=kittenCenter(root),m=root.length;
  const start=Math.atan2(root[0][0]-center.x,root[0][2]-center.z);
  const stride=right?(j>0?.025:.004):(j>0?.015:.028);
  return [root,...[
    [.569,.216,.244,.048,.297],[.439,.193,.235,.057,.312],
    [.274,.167,.214,.077,.328],[.129,.146,.196,.083,.335],
    [.046,.136,.184,.098,.336],[.008,.114,.160,.091,.336]
  ].map(([y,w,d,z,x],k)=>Array.from({length:m},(_,i)=>{
    const a=start-kittenTau*i/m,u=Math.sin(a),v=Math.cos(a);
    const toes=kittenFade(.21,.98,v)*.010*Math.cos(9.6*u);
    return [j*x+u*w+v*j*.018,y+(k<5?toes*.46:0),stride+z+v*d+toes];
  }))];
}
function kittenArmSpec(right,j){
  const wave=!right&&j<0,grip=right?j<0:j>0;
  const role=wave?"wave":grip?"mic":"hip";
  // Phalanges end about halfway down the silhouette, with only a slight
  // outward slant, just as in the standing front-body photograph.
  return {
    role,
    stems:[[j*.540,2.173,.093],[j*.607,1.884,.146],[j*.648,1.636,.219]],
    w:[j*(grip?.662:.672),1.383,grip?.315:.256],
    h:[j*(grip?.663:.691),1.258,grip?.373:.292]
  };
}
function kittenArm(root,spec,j,room){
  const {role,w,h,stems}=spec,neutralWrist=new L(...w),neutralPaw=new L(...h);
  const [shoulder,elbow,forearm]=stems.map(x=>new L(...x));
  const origin=kittenCenter(root),out=new L(j,0,0),zAxis=new L(0,0,1),xAxis=new L(1,0,0);
  const tangent=zAxis.clone(),out2=new L().crossVectors(out,tangent);
  const baseAngles=root.map(p=>{
    const d=new L(...p).sub(origin);
    return Math.atan2(d.dot(out2),d.dot(tangent));
  });
  const start=baseAngles[0],angles=baseAngles.map((a,i)=>{
    while(a<start-1e-5)a+=kittenTau;
    return kittenLerp(a,start+i*kittenTau/root.length,.56);
  });
  const q=room.quaternion.clone(),second=q.clone(),twist=q.clone(),transport=q.clone();
  const wave=role==="wave",radii=wave?
    [[.140,.157],[.130,.144],[.120,.137],[.110,.127],[.105,.125],[.112,.126],[.082,.098],[.029,.041]]:
    [[.140,.156],[.127,.142],[.118,.136],[.108,.126],[.103,.122],[.111,.129],[.082,.100],[.029,.039]];
  function pose(dz=0,dx=0,rz=0){
    q.setFromAxisAngle(zAxis,dz).multiply(second.setFromAxisAngle(xAxis,dx));
    twist.setFromAxisAngle(zAxis,rz);
    const bend=p=>p.clone().sub(elbow).applyQuaternion(q).add(elbow);
    const curl=p=>bend(p.clone().sub(neutralWrist).applyQuaternion(twist).add(neutralWrist));
    const tip=neutralPaw.clone().sub(neutralWrist).normalize();
    const points=[shoulder,elbow,bend(forearm),
      bend(forearm.clone().lerp(neutralWrist,.69)),bend(neutralWrist),curl(neutralPaw),
      curl(neutralPaw.clone().addScaledVector(tip,wave?.093:.089)),
      curl(neutralPaw.clone().addScaledVector(tip,wave?.148:.139))];
    const rings=[root],u=tangent.clone();
    let previous=out.clone();
    for(let n=0;n<points.length;n++){
      const at=points[n],a=points[n-1]??origin,b=points[n+1]??at;
      const axis=b.clone().sub(a).normalize();
      // A transported frame lets the hand turn through camera-facing bends
      // without the wrist flipping or the fur twisting at the shoulder.
      transport.setFromUnitVectors(previous,axis);u.applyQuaternion(transport);
      const v=new L().crossVectors(axis,u);previous=axis;
      rings.push(angles.map(theta=>{
        const [rx,ry]=radii[n],c=Math.cos(theta),s=Math.sin(theta);
        const softAsym=n>=5?.012*Math.sin(3*theta+.44):0;
        return at.clone().addScaledVector(u,c*(rx+softAsym)).addScaledVector(v,s*ry).toArray();
      }));
    }
    return {rings,trace:p=>curl(p),rotation:q.clone().multiply(twist)};
  }
  return pose;
}
function kittenTailLoops(path){
  const radii=[.221,.215,.198,.184,.165,.140,.105,.051];
  return path.map((center,i)=>{
    const d=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize();
    const u=new L(0,0,1).addScaledVector(d,-d.z).normalize(),v=new L().crossVectors(d,u).normalize();
    return Array.from({length:8},(_,k)=>{
      const a=kittenTau*(k+.5)/8, r=radii[i];
      return center.clone().addScaledVector(u,Math.cos(a)*r).addScaledVector(v,Math.sin(a)*r*.94).toArray();
    });
  });
}
function kittenThroatLoops(body,portrait){
  const root=body.at(-1),lower=body.at(-2),n=kittenJawWidth;
  const edge=portrait.slice(-n),above=portrait.slice(-2*n,-n);
  const scaled=(a,b,weight)=>a.map((x,k)=>(x-b[k])*weight);
  // One round contour down from the photo cheeks, then a soft widening into
  // the chest. Both ends leave tangentially and share the neighboring normals.
  return [root,...[.23,.48,.74].map(t=>root.map((p,j)=>{
    const q=edge[j],aa=lower[j],bb=above[j];
    const rise=q[1]-p[1];
    const v=scaled(p,aa,Math.min(2.14,.78*rise/(p[1]-aa[1])));
    const w=scaled(bb,q,Math.min(1.24,.83*rise/(bb[1]-q[1])));
    const t2=t*t,t3=t2*t;
    const surface=p.map((x,k)=>(2*t3-3*t2+1)*x+(t3-2*t2+t)*v[k]+(-2*t3+3*t2)*q[k]+(t3-t2)*w[k]);
    const front=Math.max(0,Math.cos(kittenTau*j/n));
    // Keep the original lower-muzzle tangent but round out the undercut,
    // rather than flattening it into a line or letting it fold backward.
    surface[2]+=.105*Math.sin(Math.PI*t)**2*front**1.8;
    return surface;
  })),edge];
}
function kittenBodyShell(anchor,right,standalone=false){
  const parent=ce(anchor);parent.scale.set(.94,.72,.94);
  parent.name=right?"Golden tabby kitten body":"Black kitten body with white chest";
  const solid=kittenJoinedMesh(parent,kittenBodyHeight),layout={torso:kittenTorsoLoops(right)};
  const index=solid.patch("torso",layout.torso,{
    endCap:standalone,opening:(row,i)=>(row===6||row===7)&&((i>=4&&i<6)||(i>=14&&i<16))
  });
  const arms={},joints=[],low=index.rings[0];
  const crotch=[solid.point([0,.548,.181],[.5,.5]),solid.point([0,.585,.008],[.5,.5]),solid.point([0,.547,-.188],[.5,.5])];
  for(const j of [-1,1]){
    const region=j<0?"armLeft":"armRight",foot=j<0?"footLeft":"footRight";
    const rim=kittenOpening(index.rings,6,8,j<0?14:4);
    const half=kittenJawWidth/2;
    const leg=j>0?[...low.slice(0,half+1).reverse(),...crotch]:
      [low[0],...low.slice(half,kittenJawWidth).reverse(),...crotch.slice().reverse()];
    layout[foot]=kittenLegLoops(leg.map(i=>solid.vertices[i]),j,right);
    solid.patch(foot,layout[foot],{root:leg});
    const spec=kittenArmSpec(right,j),pose=kittenArm(rim.map(id=>solid.vertices[id]),spec,j,parent);
    layout[region]=pose().rings;
    const arm=solid.patch(region,layout[region],{root:rim});
    let mic=null,pin=null;
    if(spec.role==="mic"&&!standalone){
      const [x,y,z]=spec.h;
      pin=new L(x-j*.011,y,z-.024);
      mic=ce(parent,pin.x,pin.y*kittenBodyHeight,pin.z);
      mic.rotation.z=right?-.234:.280;mic.scale.y=right?.804:.780;SS(mic,right?1:-1);
    }
    joints.push({role:spec.role,pose,arm,mic,pin});
  }
  return {parent,solid,layout,index,arms,joints};
}
function kittenHostBody(anchor,right,face,head){
  // The entire neck-down shell is authored and tested on its own first.
  // For assembly, omit its inspection cap and attach the original head rim.
  const {parent,solid,layout,index,arms,joints}=kittenBodyShell(anchor,right,!head);
  if(!head)return solid.build(kittenBodyMaterial(face,right,layout));
  // Keep the paws on the floor and move the original head by the vertical
  // change at the neck opening. The portrait and all props keep their scale.
  const rim=layout.torso.at(-1);
  const joinHeight=rim.reduce((sum,p)=>sum+p[1]/rim.length,0);
  head.position.y+=.478-parent.scale.y*joinHeight*(1-kittenBodyHeight);
  const tailSolid=kittenJoinedMesh(parent);
  const original=head.children.find(mesh=>mesh.material===face),geometry=original.geometry,basePos=geometry.attributes.position,baseUV=geometry.attributes.uv;
  const restVertices=Array.from({length:kittenJawRows*kittenJawWidth},(_,i)=>new L(basePos.getX(i),basePos.getY(i),basePos.getZ(i)));
  const faceUV=Array.from({length:kittenJawRows},(_,i)=>Array.from({length:kittenJawWidth},(_,j)=>{
    const k=i*kittenJawWidth+j;return [baseUV.getX(k),baseUV.getY(k)];
  }));
  function posedPortrait(){
    head.updateMatrix();
    return restVertices.map(v=>{
      const p=v.clone().applyMatrix4(head.matrix).divide(parent.scale);
      p.y/=kittenBodyHeight; // The mesh applies body scale; cancel it on the head.
      return p.toArray();
    });
  }
  const portrait=posedPortrait();
  layout.throat=kittenThroatLoops(layout.torso,portrait);
  const throat=solid.patch("throat",layout.throat,{root:index.rings.at(-1),endCap:false});
  const sign=right?1:-1;
  const path=[[sign*.277,.680,-.351],[sign*.613,.474,-.374],[sign*.945,.487,-.335],
    [sign*1.179,.615,-.269],[sign*1.246,.842,-.228],[sign*1.180,1.088,-.189],
    [sign*1.019,1.259,-.149],[sign*.958,1.304,-.104]].map(p=>new L(...p));
  layout.tail=kittenTailLoops(path);
  const tailSection=tailSolid.patch("tail",layout.tail),material=kittenBodyMaterial(face,right,layout,faceUV);
  const sewn=solid.attachPortrait(geometry,portrait,faceUV,throat.rings.at(-1));
  const furSoftNormals=[],strength=right?.94:.95;
  const rows=[.35,.98,1,1,.92],jaws=[.17,rows.at(-1)];
  const angular=j=>kittenFade(-.25,.65,Math.cos(kittenTau*j/kittenJawWidth));
  // Equal weights on the duplicate UV-border vertices keep normals matched
  // across the two materials, including while the portrait rocks or blinks.
  for(let row=0;row<throat.rings.length;row++)for(let j=0;j<=kittenJawWidth;j++)
    furSoftNormals.push([throat.rings[row][j],strength*rows[row]*angular(j%kittenJawWidth)]);
  for(let j=0;j<=kittenJawWidth;j++)
    furSoftNormals.push([index.rings.at(-1)[j],strength*rows[0]*angular(j%kittenJawWidth)]);
  for(let row=0;row<2;row++)for(let j=0;j<kittenJawWidth;j++){
    const i=(kittenJawRows-2+row)*kittenJawWidth+j;
    furSoftNormals.push([sewn.identity[i],strength*jaws[row]*angular(j)]);
  }
  const torso=solid.build([material,face],sewn.start,furSoftNormals),tail=tailSolid.build(material);
  head.remove(original);geometry.dispose();
  torso.name="One contiguous kitten surface from original portrait to planted paws";
  tail.name="Low-poly furred tail";
  let dirty=false;
  for(const {role,pose,arm,mic,pin} of joints){
    const rest=mic?.quaternion.clone(); let lastA,lastB,lastW;
    arms[role]=(a=0,b=0,w=0)=>{
      if(a===lastA&&b===lastB&&w===lastW)return;
      lastA=a;lastB=b;lastW=w;
      const wave=pose(a,b,w);solid.update(torso,arm,wave.rings);dirty=true;
      if(mic){
        const held=wave.trace(pin);held.y*=kittenBodyHeight;
        mic.position.copy(held);mic.quaternion.copy(wave.rotation).multiply(rest);
      }
    };
  }
  let lastYaw,lastCurl,lastHead=[];
  return {arms,face:{mesh:torso,slot:1},followHead(){
    const angles=head.rotation,stamp=[angles.x,angles.y,angles.z];
    if(stamp.every((v,i)=>v===lastHead[i]))return;
    lastHead=stamp;
    const current=posedPortrait();
    solid.update(torso,throat,kittenThroatLoops(layout.torso,current));
    const positions=torso.geometry.attributes.position;
    for(let i=0;i<current.length;i++)solid.updatePoint(positions,sewn.identity[i],current[i]);
    positions.needsUpdate=true;dirty=true;
  },tail(yaw=0,curl=0){
    if(dirty){solid.sealNormals(torso,furSoftNormals);dirty=false;}
    if(yaw===lastYaw&&curl===lastCurl)return;
    lastYaw=yaw;lastCurl=curl;
    const up=new L(0,1,0),front=new L(0,0,1),bend=[path[0]];
    for(let i=1;i<path.length;i++){
      const weight=(i/(path.length-1))**1.28;
      const d=path[i].clone().sub(path[i-1]).applyAxisAngle(up,yaw*weight).applyAxisAngle(front,curl*weight);
      bend.push(bend.at(-1).clone().add(d));
    }
    tailSolid.update(tail,tailSection,kittenTailLoops(bend));tailSolid.sealNormals(tail);
  }};
}
