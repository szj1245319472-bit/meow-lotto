/* node design/phase4/tests/audio-offline.cjs /absolute/path/audio-cue-check.html
   Opens in the managed test browser. Native OfflineAudioContext; no network or
   actual draw. Click once to render, then optionally play or save the sample. */
const fs=require("node:fs"),p=require("node:path");
const sound=fs.readFileSync(p.join(__dirname,"../../draw-audio.js"),"utf8");
if(!process.argv[2])throw Error("Choose an HTML path inside your isolated preview.");
fs.writeFileSync(process.argv[2],`<!doctype html><meta charset="utf-8"><title>Draw cue native audio check</title>
<style>body{font:17px system-ui;max-width:600px;margin:2rem}pre{white-space:pre-wrap}button,a{font:inherit;padding:7px}audio{display:block;margin:12px}</style>
<h1>Draw cue native audio check</h1>
<button type=button id=render>Render with native Web Audio</button>
<pre id=report role=status>Ready</pre>
<audio controls hidden></audio><a id=save hidden download="meow-v37-cue-preview.wav">Download WAV</a>
<script>${sound}
function pcm(sound){
  const channels=sound.numberOfChannels,size=sound.length*channels*2;
  const bytes=new ArrayBuffer(44+size),v=new DataView(bytes),put=(i,s)=>{for(const ch of s)v.setUint8(i++,ch.charCodeAt(0));};
  put(0,"RIFF");v.setUint32(4,36+size,true);put(8,"WAVE");put(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);
  v.setUint16(22,channels,true);v.setUint32(24,sound.sampleRate,true);v.setUint32(28,sound.sampleRate*channels*2,true);
  v.setUint16(32,channels*2,true);v.setUint16(34,16,true);put(36,"data");v.setUint32(40,size,true);
  const signal=Array.from({length:channels},(_,c)=>sound.getChannelData(c));let at=44;
  for(let i=0;i<sound.length;i++)for(const chan of signal){
    const x=Math.max(-1,Math.min(1,chan[i]));
    v.setInt16(at,x<0?Math.round(x*32768):Math.round(x*32767),true);at+=2;
  }
  return new Blob([bytes],{type:"audio/wav"});
}
document.querySelector("#render").onclick=async()=>{
  const report=document.querySelector("#report");
  report.textContent="Rendering…";
  try{
    const sr=48000,ctx=new OfflineAudioContext(2,Math.round(4.45*sr),sr),g=drawSoundGraph(ctx,ctx.destination);
    g.volume(1,true);
    [[.18,"machine"],[.302,"glass",0],[.445,"glass",1],[.592,"glass",2],
     [.21,"beat",0],[.379,"beat",1],[.548,"beat",2],[.717,"beat",3],[.886,"beat",4],
     [1.12,"roll",false,false,0],[1.46,"roll",false,true,0],[1.89,"parked",0],
     [2.06,"revealed",0],[2.66,"confetti",false],[2.702,"batch"],[2.80,"confetti",true],
     [3.759,"cat",false],[3.862,"cat",true]].forEach(([at,fx,...args])=>g[fx](at,...args));
    const b=await ctx.startRendering(),channels=[b.getChannelData(0),b.getChannelData(1)];
    let peak=0,nonFinite=0,clipped=0;
    for(const channel of channels)for(const sample of channel){
      if(!Number.isFinite(sample))nonFinite++;
      peak=Math.max(peak,Math.abs(sample));if(Math.abs(sample)>=.999)clipped++;
    }
    const rms=(lo,hi,ch)=>{
      const signal=channels[ch];let sum=0,n=0;
      for(let i=Math.ceil(lo*sr);i<Math.floor(hi*sr);i++){sum+=signal[i]**2;n++;}
      return Math.sqrt(sum/n);
    };
    const quietWindow=rms(.015,.136,0);
    const audible={machine:rms(.180,.220,0),glass:rms(.305,.33,0),roll:rms(1.125,1.17,0),
      individual:rms(2.07,2.24,0),batch:rms(2.97,3.065,0),
      firstPop:rms(2.665,2.700,0),secondPop:rms(2.807,2.838,1),
      leftMeow:rms(3.79,3.86,0),rightMeow:rms(4.005,4.045,1)};
    const stereo={leftFirst:rms(2.668,2.694,0),rightFirst:rms(2.668,2.694,1),leftSecond:rms(2.804,2.831,0),rightSecond:rms(2.804,2.831,1)};
    const pass=peak>.01&&peak<.85&&clipped===0&&nonFinite===0&&quietWindow<1e-5&&Object.values(audible).every(v=>v>.0005)&&stereo.leftFirst>stereo.rightFirst&&stereo.rightSecond>stereo.leftSecond;
    report.textContent=JSON.stringify({pass,native:"OfflineAudioContext",channels:2,sampleRate:sr,frames:b.length,
      peak:+peak.toFixed(5),peakDbfs:+(20*Math.log10(peak)).toFixed(1),nonFinite,clipped,quietWindow,audible,stereo},null,2);
    if(pass){
      const url=URL.createObjectURL(pcm(b)),play=document.querySelector("audio"),save=document.querySelector("#save");
      play.src=url;play.hidden=false;save.href=url;save.hidden=false;
    }
  }catch(e){report.textContent="FAIL: "+e.message;}
};
</script>`);
