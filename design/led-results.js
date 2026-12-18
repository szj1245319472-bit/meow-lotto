/* The winners are pixels on the original curved set display. This projection
   carries only visible names and stage numbers, never employee IDs or departments. */
const stageLedPageSize=6;
const stageLedSegmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter(undefined,{granularity:"grapheme"}):null;
function stageLedClean(text){
  return String(text??"").normalize("NFC").replace(/\s+/gu," ")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu,"").trim();
}
function stageLedPage(value,pages){
  const n=Math.trunc(Number(value));
  return Number.isFinite(n)?Math.max(1,Math.min(pages,n)):1;
}
function stageLedOutcome(rows,batch,page,revealTotal=rows.length){
  if(!rows.length)return null;
  const pages=batch?Math.ceil(rows.length/stageLedPageSize):1;
  const showing=stageLedPage(page,pages),start=(showing-1)*stageLedPageSize;
  const lines=batch?rows.slice(start,start+stageLedPageSize):rows.slice(-5);
  return {batch,page:showing,pages,shown:rows.length,total:revealTotal,rows:lines.map(row=>({name:stageLedClean(row.name),number:row.number}))};
}
function stageLedDir(text){
  const first=text.match(/\p{Letter}/u)?.[0];
  return first&&/[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u.test(first)?"rtl":"ltr";
}
function stageLedFit(c,label,width,ellipsize=true){
  if(c.measureText(label).width<=width)return label;
  if(!ellipsize)return "";
  const clusters=stageLedSegmenter?Array.from(stageLedSegmenter.segment(label),x=>x.segment):Array.from(label);
  if(c.measureText("…").width>width)return "";
  let start=0,end=clusters.length;
  while(start<end){
    const mid=Math.ceil((start+end)/2);
    if(c.measureText(clusters.slice(0,mid).join("")+"…").width<=width)start=mid;else end=mid-1;
  }
  return clusters.slice(0,start).join("").trimEnd()+"…";
}
function stageLedFont(size,weight=700){
  return weight+" "+size+'px Arial, "Stage Han", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Noto Color Emoji", "Segoe UI Emoji", sans-serif';
}
const stageLedSqueeze=.43;
function stageLedTypeset(c,label,width,{size=18,minimum=size,weight=700}={}){
  const text=stageLedClean(label),max=width/stageLedSqueeze;
  c.save();
  for(let f=size;f>=minimum;f-=1){
    c.font=stageLedFont(f,weight);
    if(c.measureText(text).width<=max||f===minimum)break;
  }
  const fit=stageLedFit(c,text,max),type={text:fit,width:c.measureText(fit).width*stageLedSqueeze,dir:stageLedDir(text),font:c.font};
  c.restore();return type;
}
function stageLedWord(c,label,x,y,width,options={}){
  // The UVs of the curved stage spread horizontally. Compress glyphs in
  // texture space to get near-square glyphs under the frontal stage camera.
  const type=options.typeset??stageLedTypeset(c,label,width,options);
  c.save();c.translate(x,y);c.scale(stageLedSqueeze,1);
  c.font=type.font;c.textAlign=options.align??"left";c.textBaseline="middle";c.direction=type.dir;
  c.fillStyle="#131631";c.fillText(type.text,0,1.15);
  c.fillStyle=options.color??"#fff0cf";c.fillText(type.text,0,0);c.restore();
}
function stageLedBadge(c,number,x,y,small=false){
  const width=small?15:19,height=small?14:22;
  c.fillStyle=small?"#6c4960":"#edba80";
  c.fillRect(x,y-height/2,width,height);
  stageLedWord(c,String(number).padStart(2,"0"),x+width*.5,y+.5,width-2,
    {size:small?10:15,minimum:small?9:12,color:small?"#fff2d4":"#251a31",align:"center"});
  return width;
}
function drawStageResults(c,original,round,outcome){
  c.save();c.scale(2,2);c.imageSmoothingEnabled=false;
  c.drawImage(original.image,0,0,768,320);
  const left=240,right=528,top=25,bottom=99,center=384;
  c.beginPath();c.moveTo(left,top+7);c.lineTo(left+7,top);c.lineTo(right-7,top);c.lineTo(right,top+7);
  c.lineTo(right,bottom-7);c.lineTo(right-7,bottom);c.lineTo(left+7,bottom);c.lineTo(left,bottom-7);c.closePath();
  const backing=c.createLinearGradient(0,top,0,bottom);
  backing.addColorStop(0,"#27235f");backing.addColorStop(.30,"#292967");backing.addColorStop(.67,"#151d44");backing.addColorStop(1,"#111731");
  c.fillStyle=backing;c.fill();c.lineWidth=1;c.strokeStyle="#fed392";c.stroke();c.clip();
  c.fillStyle="#61435b";c.fillRect(left,top+1,right-left,1);
  c.fillStyle="#eda87b";c.fillRect(left+7,top+3,12,1.5);c.fillRect(right-19,top+3,12,1.5);
  c.fillStyle="#8d718655";c.fillRect(left+8,top+22,right-left-16,1);
  const head=outcome.batch?stageText("ledBatchPage",{shown:outcome.shown,page:outcome.page,pages:outcome.pages}):
    stageText("ledCurrent",{shown:outcome.shown,total:outcome.total});
  stageLedWord(c,round,left+12,top+12.5,114,{size:18,minimum:15,color:"#ffdf9e"});
  stageLedWord(c,head,right-12,top+12.5,138,{size:16,minimum:12,color:"#f8d5ad",align:"right"});
  if(outcome.batch){
    // Keep prize names inside the two YAY badges at the cats' highest
    // celebration pose. The frame can span the screen; information cannot.
    const columns=3,innerLeft=294,innerRight=474,stride=(innerRight-innerLeft)/columns;
    outcome.rows.forEach((row,i)=>{
      const x=innerLeft+(i%columns)*stride,y=top+34+Math.floor(i/columns)*23;
      c.fillStyle=(i+Math.floor(i/columns))%2?"#272c58":"#222344";c.fillRect(x,y-10,stride-3,19.5);
      const label=stageLedBadge(c,row.number,x+2,y-.3,true);
      stageLedWord(c,row.name,x+label+5,y,stride-label-9,{size:18,minimum:16});
    });
  }else{
    const hero=outcome.rows.at(-1),previous=outcome.rows.slice(0,-1);
    const y=top+(previous.length?42:46),options={size:39,minimum:34,weight:900,color:"#fff3d2"};
    const label=stageLedTypeset(c,hero.name,144,options),start=center-(label.width+25)*.5;
    stageLedBadge(c,hero.number,start,y);
    stageLedWord(c,hero.name,start+25,y,144,{...options,typeset:label});
    if(previous.length){
      const span=Math.min(176,previous.length*57),col=span/previous.length,x0=center-span*.5;
      c.fillStyle="#a17b8d70";c.fillRect(x0,top+55,span,1);
      previous.forEach((row,i)=>{
        const x=x0+i*col;
        const badge=stageLedBadge(c,row.number,x,top+65,true);
        stageLedWord(c,row.name,x+badge+3,top+65,col-badge-5,{size:13,minimum:12,color:"#dfc6c1"});
      });
    }
  }
  c.fillStyle="#080e2c2a";for(let y=top+1;y<bottom;y+=3)c.fillRect(left,y,right-left,.65);
  c.fillStyle="#070d2926";for(let x=left+1;x<right;x+=3)c.fillRect(x,top,.54,bottom-top);
  c.restore();
}
