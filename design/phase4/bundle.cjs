/* The runtime modules have no npm imports. Node 24 strips their TypeScript
 * and links local named exports into a dependency-free, inline browser bundle. */
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {stripTypeScriptTypes}=require("node:module");
const folder=__dirname, modules={ledger:"phaseLedger",excel:"phaseExcel",presenter:"stagePhaseFour"};
for(const [file,binding] of Object.entries(modules)){
  let code=stripTypeScriptTypes(readFileSync(join(folder,file+".ts"),"utf8"),{mode:"transform"}), names=new Map();
  code=code.replace(/^import\s*\{([^}]+)\}\s*from\s*["']\.\/([a-z0-9_]+)(?:\.ts)?["'];?/gm,(_,list,target)=>{
    if(!modules[target])throw Error("Unexpected runtime import "+target);
    let fields=list.split(",").map(x=>x.trim().replace(/\s+as\s+/g,":")).filter(Boolean).join(",");
    return "const {"+fields+"}="+modules[target]+";";
  });
  code=code.replace(/\bexport\s+(?=(?:async\s+)?(?:class|function|const|let)\s+([A-Za-z_$][\w$]*))/g,(_,name)=>{names.set(name,name);return "";});
  code=code.replace(/^export\s*\{([^}]+)\};?/gm,(_,list)=>{
    for(const part of list.split(",").map(x=>x.trim()).filter(Boolean)){const [local,name]=part.split(/\s+as\s+/);names.set(name||local,local);}
    return "";
  });
  if(/^(?:import|export)\b/m.test(code))throw Error("Unlinked TS module "+file);
  process.stdout.write("const "+binding+"=(()=>{\n"+code+"\nreturn {"+Array.from(names,([name,local])=>name+":"+local).join(",")+"};\n})();\n");
}
