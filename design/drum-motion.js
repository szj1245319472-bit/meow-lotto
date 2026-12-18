/* All contacts are in the local coordinates of retroMachine, before its
   nonuniform scale. The numbers are just textures on the rotating spheres. */
function newDrumMotion(ballMeshes, demoGate=false){
  const h=1/120,skin=.0028;
  const balls=ballMeshes.map((mesh,i)=>{
    const r=mesh.geometry.parameters.radius;
    return {p:mesh.position,q:mesh.quaternion,home:mesh.position.clone(),orientation:mesh.quaternion.clone(),
      r,inv:(.22/r)**3,phase:i*2.39996,supported:false,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0};
  });
  // Inward unit planes generated directly from the displayed spherical facets.
  const {walls,inner}=roundDrum();
  const [cx,cy,cz]=drumOrigin;
  // Finite tray facets use the same front and back trim as the glass model.
  const tray=drumCuts.slice(1).map((x1,i)=>{
    const x=drumCuts[i],y=drumTrayHeight(x),dx=x1-x,dy=drumTrayHeight(x1)-y;
    const [back,front]=drumTraySpan(x),[bb,ff]=drumTraySpan(x1);
    return {x,y,dx,dy,back,front,db:bb-back,df:ff-front,inv:1/(dx*dx+dy*dy)};
  });
  // Sequential impulses. n points into ball a; b=null is a static surface.
  // At the contact, slip includes spin. A solid sphere has I=2mr²/5.
  function contact(a,b,nx,ny,nz,depth,bounce){
    const ia=a.inv,ib=b?b.inv:0,sum=ia+ib,shift=depth/sum;
    if(ny>.22)a.supported=true;
    if(b&&ny<-.22)b.supported=true;
    a.p.x+=nx*shift*ia;a.p.y+=ny*shift*ia;a.p.z+=nz*shift*ia;
    if(b){b.p.x-=nx*shift*ib;b.p.y-=ny*shift*ib;b.p.z-=nz*shift*ib;}
    const x=a.vx-(b?b.vx:0),y=a.vy-(b?b.vy:0),z=a.vz-(b?b.vz:0);
    const vn=x*nx+y*ny+z*nz;
    if(vn>=0)return;
    const impulse=-vn*(vn<-.48?1+bounce:1)/sum;
    const wx=a.r*a.wx+(b?b.r*b.wx:0),wy=a.r*a.wy+(b?b.r*b.wy:0),wz=a.r*a.wz+(b?b.r*b.wz:0);
    const tx=x-vn*nx+ny*wz-nz*wy,ty=y-vn*ny+nz*wx-nx*wz,tz=z-vn*nz+nx*wy-ny*wx;
    const f=Math.min(1/(3.5*sum),(b ? .23 : .35)*impulse/Math.sqrt(tx*tx+ty*ty+tz*tz+1e-12));
    const jx=nx*impulse-f*tx,jy=ny*impulse-f*ty,jz=nz*impulse-f*tz;
    const sx=2.5*f*(ny*tz-nz*ty),sy=2.5*f*(nz*tx-nx*tz),sz=2.5*f*(nx*ty-ny*tx);
    a.vx+=ia*jx;a.vy+=ia*jy;a.vz+=ia*jz;
    a.wx+=ia*sx/a.r;a.wy+=ia*sy/a.r;a.wz+=ia*sz/a.r;
    if(b){
      b.vx-=ib*jx;b.vy-=ib*jy;b.vz-=ib*jz;
      b.wx+=ib*sx/b.r;b.wy+=ib*sy/b.r;b.wz+=ib*sz/b.r;
    }
  }
  function solve(bounce){
    for(let i=0;i<balls.length;i++){
      const a=balls[i],p=a.p;
      for(let j=0;j<i;j++){
        const b=balls[j],dx=p.x-b.p.x,dy=p.y-b.p.y,dz=p.z-b.p.z;
        const r=a.r+b.r+skin,d2=dx*dx+dy*dy+dz*dz;
        if(d2>=r*r)continue;
        const d=Math.sqrt(d2);
        if(d>1e-9)contact(a,b,dx/d,dy/d,dz/d,r-d,bounce);
        else contact(a,b,1,0,0,r,0);
      }
    }
    for(const a of balls){
      const p=a.p,r=a.r+skin;
      if((p.x-cx)**2+(p.y-cy)**2+(p.z-cz)**2>(inner-r)**2){
        for(const [nx,ny,nz,w] of walls){
          const depth=r-(nx*(p.x-cx)+ny*(p.y-cy)+nz*(p.z-cz)+w);
          if(depth>0)contact(a,null,nx,ny,nz,depth,bounce);
        }
      }
      if(demoGate&&!blowing&&p.y<2.16){
        // A center selector keeps its short throat clear as the demo
        // particles return to the surrounding tray, without moving homes.
        const dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz),limit=.237+a.r;
        if(d<limit){
          if(d>1e-8)contact(a,null,dx/d,0,dz/d,(limit-d)*.81,0);
          else contact(a,null,Math.cos(a.phase),0,Math.sin(a.phase),limit,0);
        }
      }
      if(p.y>2.05)continue;
      for(const t of tray)for(let rail=0;rail<2;rail++){
        const height=p.y-t.y+rail*.02,limit=r+rail*.031;
        const u=Math.max(0,Math.min(1,((p.x-t.x)*t.dx+height*t.dy)*t.inv));
        const back=t.back+u*t.db,front=t.front+u*t.df;
        if(rail&&p.z<front-.29)continue;
        const x=p.x-t.x-u*t.dx,y=height-u*t.dy,z=rail?p.z-front:p.z-Math.max(back,Math.min(front,p.z));
        const d2=x*x+y*y+z*z;
        if(d2<limit*limit){
          const d=Math.sqrt(d2);
          if(d>1e-9)contact(a,null,x/d,y/d,z/d,limit-d,bounce*.73);
          else contact(a,null,0,1,0,limit,bounce*.73);
        }
      }
    }
  }
  function turn(a,drag){
    const rate=Math.sqrt(a.wx*a.wx+a.wy*a.wy+a.wz*a.wz);
    const damp=drag*Math.min(1,15/(rate+1e-9));
    a.wx*=damp;a.wy*=damp;a.wz*=damp;
    const u=a.wx*h*.5,v=a.wy*h*.5,s=a.wz*h*.5;
    const {x,y,z,w}=a.q;
    a.q.set(x+u*w+v*z-s*y,y+v*w+s*x-u*z,z+s*w+u*y-v*x,w-u*x-v*y-s*z).normalize();
  }
  let running=false,blowing=false,time=0,carry=0,quiet=0;
  function tick(){
    time+=h;
    const jet=-.27+.42*Math.sin(time*3.9);
    const pressure=41+7*Math.sin(time*8.2);
    const brake=blowing?0:Math.min(1,Math.max(0,(time-.65)*1.4));
    const drag=Math.exp(-h*(.32+4*brake)),spinDrag=Math.exp(-h*(.68+6*brake));
    for(const a of balls){
      const p=a.p;
      a.supported=false;a.vy-=11.8*h;
      if(blowing){
        // A sweeping air jet lifts balls from the bed. Gravity and contacts,
        // not a prescribed path, determine which ones return to the nozzle.
        const lift=Math.max(0,Math.min(1,(2.76-p.y)*1.45));
        const core=Math.max(0,1-1.6*(p.x-jet)**2);
        const gust=1+.4*Math.max(-1,Math.min(1,a.vy*.56));
        a.vy+=h*(pressure*gust*lift*(.18+.82*core)-4.6*p.x);
        a.vx+=h*(4.9*(p.y-2.72)+1.8*Math.cos(time*3.1));
        a.vz+=h*(3.5*Math.sin(time*4.3+p.x*3)-2*(p.z-.1));
      }
      // Lower return flow directs descending balls away from the glass lips
      // and onto the narrow tray instead of sticking in distant corners.
      if(!blowing&&p.y<2.62){
        const depth=p.z-.095,edge=Math.max(0,Math.abs(depth)-.20);
        a.vz-=h*Math.min(1,(2.62-p.y)*1.7)*(Math.sign(depth)*edge*57+4*a.vz);
      }
      const speed=Math.sqrt(a.vx*a.vx+a.vy*a.vy+a.vz*a.vz);
      const damp=drag*Math.min(1,6.6/(speed+1e-9));
      a.vx*=damp;a.vy*=damp;a.vz*=damp;
      p.x+=h*a.vx;p.y+=h*a.vy;p.z+=h*a.vz;
    }
    const bounce=blowing ? .81 : .51*(1-brake);
    for(let pass=0;pass<7;pass++)solve(bounce);
    let calm=!blowing&&time>.55;
    for(const a of balls){
      // Rolling resistance brings supported balls to rest, without arresting
      // a ball at the apex of its flight or snapping it onto the tray.
      if(a.supported&&brake>0&&a.vx*a.vx+a.vy*a.vy+a.vz*a.vz<(.035+.125*Math.max(0,time-1.35))*brake){
        a.vx=a.vy=a.vz=0;
        a.wx*=.85;a.wy*=.85;a.wz*=.85;
      }
      turn(a,spinDrag);
      if(a.vx*a.vx+a.vy*a.vy+a.vz*a.vz>.0016||a.wx*a.wx+a.wy*a.wy+a.wz*a.wz>.04)calm=false;
    }
    quiet=calm?quiet+1:0;
    if(quiet>=18||(!blowing&&time>2.85))running=false;
  }
  return function stepDrum(dt,mixing,reduced){
    if(reduced){
      for(const a of balls){a.p.copy(a.home);a.q.copy(a.orientation);}
      running=blowing=false;time=carry=quiet=0;
      return false;
    }
    if(mixing&&!blowing&&!running){
      running=blowing=true;time=carry=quiet=0;
      for(const a of balls){
        const v=a.phase;
        a.vx=.55*Math.cos(v);a.vy=1.6+1.3*Math.sin(2*v);a.vz=.72*Math.sin(v);
        a.wx=3*Math.cos(2*v);a.wy=2*Math.sin(3*v);a.wz=2*Math.sin(v);
      }
      for(let i=0;i<12;i++)solve(0);
    }
    if(!running)return false;
    if(blowing&&!mixing){blowing=false;time=0;}
    carry+=Number.isFinite(dt)?Math.max(0,Math.min(dt,.2)):0;
    while(running&&carry>=h-1e-10){carry-=h;tick();}
    return running;
  };
}
