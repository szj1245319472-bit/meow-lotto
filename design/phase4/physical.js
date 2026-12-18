/* Rapier runs the stage props in live mode only. It never takes a winner ID,
   performs a random draw, or decides whether a persisted result can be shown. */
let formalRapier=null;
function loadFormalPhysics(){
  import("./rapier.mjs").then(async module=>{
    await module.init();formalRapier=module;
  }).catch(()=>{}); // Original local stage solver remains usable on older devices.
}
function newFormalMixer(meshes,canvas){
  const R=formalRapier;
  let world=null,solver=null;
  function fallback(){
    world?.free();world=null;
    if(!solver){solver=newDrumMotion(meshes,true);solver(0,true,false);}
    return solver;
  }
  if(!R){canvas.dataset.propPhysics="stage-solver";return newDrumMotion(meshes,true);}
  try{
    world=new R.World({x:0,y:-11.8,z:0});world.timestep=1/120;
    const {panels,walls}=roundDrum(),vertices=[],triangles=[];
    function add(points,inside=false){
      const i=vertices.length/3;vertices.push(...points.flat());
      for(let j=1;j<points.length-1;j++)triangles.push(i,i+(inside?j+1:j),i+(inside?j:j+1));
    }
    for(const face of panels)add(face.points,true);
    for(let i=0;i<drumCuts.length-1;i++){
      const x=drumCuts[i],xx=drumCuts[i+1],y=drumTrayHeight(x),yy=drumTrayHeight(xx);
      const [a,b]=drumTraySpan(x),[aa,bb]=drumTraySpan(xx);
      add([[x,y,b],[xx,yy,bb],[xx,yy,aa],[x,y,a]]);
    }
    world.createCollider(R.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(triangles))
      .setFriction(.22).setRestitution(.78));
    const dynamic=meshes.map((mesh,i)=>{
      const p=mesh.position,r=mesh.geometry.parameters.radius,a=i*2.39996;
      const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z)
        .setRotation(mesh.quaternion).setCanSleep(false).setCcdEnabled(true).setLinearDamping(.33).setAngularDamping(.60));
      world.createCollider(R.ColliderDesc.ball(r).setFriction(.22).setRestitution(.8),body);
      body.setLinvel({x:.6*Math.cos(a),y:1.22+1.21*Math.sin(2*a),z:.62*Math.sin(a)},true);
      body.setAngvel({x:3*Math.cos(2*a),y:2*Math.sin(3*a),z:2*Math.sin(a)},true);
      return {mesh,body,r};
    });
    const [cx,cy,cz]=drumOrigin,h=1/120;
    let time=0,carry=0;
    canvas.dataset.propPhysics="rapier";
    const step=(dt,blowing,reduced)=>{
      if(!blowing||reduced||!world)return fallback()(dt,blowing,reduced);
      carry+=Math.max(0,Math.min(dt,.20));
      try{
        while(carry>=h){
          carry-=h;time+=h;const jet=-.27+.42*Math.sin(time*3.9);
          for(const {body} of dynamic){
            const {x,y,z}=body.translation(),v=body.linvel(),mass=body.mass(),lift=Math.max(0,Math.min(1,(2.76-y)*1.45)),core=Math.max(0,1-1.6*(x-jet)**2);
            const gust=1+.4*Math.max(-1,Math.min(1,v.y*.56));
            body.applyImpulse({x:mass*h*(4.9*(y-2.72)+1.8*Math.cos(time*3.1)),
              y:mass*h*((41+7*Math.sin(time*8.2))*gust*lift*(.18+.82*core)-4.6*x),
              z:mass*h*(3.5*Math.sin(time*4.3+x*3)-2*(z-.1))},true);
          }
          world.step();
          // The display mesh and contact planes define the same chamber.
          // Correct any unphysical tunneling before copying to the screen.
          for(const {body,r} of dynamic){
            const p=body.translation(),v=body.linvel();let fix=false;
            for(const [nx,ny,nz,plane] of walls){
              const over=r-.012-(nx*(p.x-cx)+ny*(p.y-cy)+nz*(p.z-cz)+plane);
              if(over>.013){
                p.x+=nx*over;p.y+=ny*over;p.z+=nz*over;
                const into=v.x*nx+v.y*ny+v.z*nz;
                if(into<0){v.x-=1.46*nx*into;v.y-=1.46*ny*into;v.z-=1.46*nz*into;}
                fix=true;
              }
            }
            if(fix){body.setTranslation(p,true);body.setLinvel(v,true);}
          }
        }
        for(const {mesh,body} of dynamic){
          const p=body.translation(),q=body.rotation();
          if(!Number.isFinite(p.x+p.y+p.z))throw Error("Invalid prop position");
          mesh.position.set(p.x,p.y,p.z);mesh.quaternion.set(q.x,q.y,q.z,q.w);
        }
        return true;
      }catch{canvas.dataset.propPhysics="stage-solver";return fallback()(dt,true,false);}
    };
    step.dispose=()=>{world?.free();world=null;};
    return step;
  }catch{
    world?.free();canvas.dataset.propPhysics="stage-solver";return newDrumMotion(meshes,true);
  }
}
