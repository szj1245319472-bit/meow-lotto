/**
 * Local-only XLSX adapter for the event desk. Reads the first visible worksheet;
 * no macros, linked files, formulas, or embedded objects are evaluated. Preview
 * is atomic: an invalid row rejects the whole batch, never a subset of people.
 * Browser runtime has no imports or network dependencies.
 */
export type RosterRow = { id: string; name: string; department: string };
export type RosterPreview = { rows: RosterRow[]; errors: string[] };
export type HistoryRow = {
  id: string; name: string; department?: string; prize: string;
  round?: string | number; confirmedAt: string | number; ball?: string | number;
};
type DrawInput = {
  id: string; prize: {id: string; name: string};
  winners: readonly {id: string; name: string; department?: string}[];
  createdAt: string | number; confirmedAt?: string | number;
};
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const officeRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRel = "http://schemas.openxmlformats.org/package/2006/relationships";
const zh = (lang: string) => /^(?:zh|cn)/i.test(lang);
const MAX_FILE = 12 * 1024 * 1024, MAX_INFLATED = 24 * 1024 * 1024;
const MAX_ROWS = 20000, MAX_ERRORS = 30;
const encoder = new TextEncoder(), decoder = new TextDecoder("utf-8",{fatal:true});
const crcTable = Uint32Array.from({length:256}, (_,n) => {
  for(let k = 0; k < 8; ++k) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for(const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}
function reject(code = "format"): never { throw new Error(code); }

type Entry = {start: number; size: number; length: number; method: number; crc: number};
function openZip(bytes: Uint8Array) {
  // Read the central directory (also handles ZIPs written with data descriptors).
  // Validate the size before allocating, then enforce it again during inflation.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (p:number) => view.getUint16(p,true), u32 = (p:number) => view.getUint32(p,true);
  let end = bytes.length - 22;
  for(; end >= Math.max(0,bytes.length - 65557); --end)
    if(u32(end) === 0x06054b50 && end + 22 + u16(end+20) === bytes.length) break;
  if(end < Math.max(0,bytes.length-65557) || u32(end) !== 0x06054b50 || u16(end+4) || u16(end+6)) reject();
  const count = u16(end+10), base = u32(end+16);
  if(!count || count > 512 || count !== u16(end+8) || base + u32(end+12) !== end) reject();
  const entries = new Map<string,Entry>();
  let total = 0, pos = base;
  for(let n=0; n<count; n++){
    if(pos+46 > end || u32(pos)!==0x02014b50 || (u16(pos+8)&1)) reject();
    const length = u32(pos+20), size = u32(pos+24), method = u16(pos+10), local = u32(pos+42);
    const nameEnd = pos + 46 + u16(pos+28);
    if((total+=size)>MAX_INFLATED || size>16*1024*1024) reject("size");
    if(nameEnd>end || local+30>base || u32(local)!==0x04034b50 ||
       u16(local+8)!==method || (u16(local+6)&1)) reject();
    const name = decoder.decode(bytes.subarray(pos+46,nameEnd));
    const start = local + 30 + u16(local+26) + u16(local+28);
    if(start+length>base || !name || entries.has(name) || /(?:^|\/)\.\.(?:\/|$)|[\\\0]/.test(name) ||
       decoder.decode(bytes.subarray(local+30,local+30+u16(local+26)))!==name) reject();
    entries.set(name, {start,size,length,method,crc:u32(pos+16)});
    pos = nameEnd + u16(pos+30) + u16(pos+32);
  }
  if(pos!==end) reject();
  return async function readXml(path: string, rootName: string, optional = false) {
    const entry=entries.get(path);
    if(!entry){ if(optional) return null; reject(); }
    const {start,size,length,method,crc}=entry;
    const raw = bytes.subarray(start,start+length);
    let data: Uint8Array;
    if(method===0) data=raw;
    else if(method===8){
      let stream: DecompressionStream;
      try { stream = new DecompressionStream("deflate-raw"); } catch { reject("browser"); }
      const reader = new Blob([raw.slice().buffer]).stream().pipeThrough(stream).getReader();
      data=new Uint8Array(size);
      let offset=0;
      while(true){
        const {value,done}=await reader.read();
        if(done) break;
        if(offset+value.length>size){ await reader.cancel(); reject("size"); }
        data.set(value,offset); offset+=value.length;
      }
      if(offset!==size) reject();
    } else reject();
    if(data.length!==size || crc32(data)!==crc) reject();
    const xml=decoder.decode(data);
    if(/<!\s*(?:DOCTYPE|ENTITY)|<\?xml-stylesheet/i.test(xml)) reject();
    // Bound DOM size even for heavily repeated tags in small compressed files.
    let tags=0;
    for(let p=xml.indexOf("<");p!==-1;p=xml.indexOf("<",p+1)) if(++tags>600000) reject("size");
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    if(doc.documentElement.localName!==rootName || doc.getElementsByTagNameNS("*","parsererror").length) reject();
    return doc;
  };
}
const nodes = (node: Document | Element | null, name: string): Element[] =>
  node ? Array.from(node.getElementsByTagNameNS("*",name)) : [];
const child = (el: Element, name: string) => Array.from(el.children).find(c=>c.localName===name);
function richText(el?: Element):string {
  if(!el) return "";
  let text="";
  for(const part of Array.from(el.children)){
    if(part.localName==="t") text+=part.textContent||"";
    if(part.localName==="r") text+=child(part,"t")?.textContent||"";
    // Skip phonetic guides (rPh), which are not part of the employee's name.
  }
  return text;
}
function excelText(text: string) {
  return text.replace(/_x([0-9a-fA-F]{4})_/g, (_,hex:string)=>String.fromCharCode(parseInt(hex,16))).trim();
}
function heading(text: string):keyof RosterRow|undefined {
  const key=text.normalize("NFKC").toLowerCase().replace(/[\s_./:：*-]/g,"")
    .replace(/\((?:optional|required|选填|可选|非必填|必填)\)$/,"");
  if(/^(?:id|userid|employeeid|employeeno|employeenumber|staffid|staffno|participantid|工号|员工号|编号|员工编号|员工工号|员工id|人员编号|学号)$/.test(key)) return "id";
  if(/^(?:name|fullname|employeename|staffname|participantname|姓名|名字|员工姓名|人员姓名|参与人姓名)$/.test(key)) return "name";
  if(/^(?:department|dept|team|部门|所属部门|员工部门|部门名称|组别)$/.test(key)) return "department";
}
const badText=/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;
type Cell = {text: string; issue?: "formula" | "numeric" | "cell"};
function parseSheet(sheet: Document, shared: string[], styles: (string|undefined)[], cn: boolean): RosterPreview {
  const rows: RosterRow[] = [], errors: string[] = [];
  const seen = new Map<string,number>();
  const fields = new Map<number,keyof RosterRow>();
  const error = (line:number, msg:string) => errors.push((cn?"第 "+line+" 行：":"Row "+line+": ")+msg);
  const body=nodes(sheet,"sheetData")[0];
  if(!body) reject();
  let line=0, header=false;
  function readCell(c: Element): Cell {
    if(child(c,"f")) return {text:"",issue:"formula"};
    const type=c.getAttribute("t")||"n";
    const value=child(c,"v")?.textContent||"";
    if(type==="inlineStr") return {text:excelText(richText(child(c,"is")))};
    if(!value) return {text:""};
    if(type==="str") return {text:excelText(value)};
    if(type==="s" && /^\d+$/.test(value) && Number(value)<shared.length) return {text:shared[Number(value)]};
    if(type!=="n") return {text:"",issue:"cell"};
    const fmt=styles[Number(c.getAttribute("s")||0)] || "";
    // Excel stores only 15 significant digits. Don't silently import a rounded
    // employee ID or interpret a date serial as a valid number.
    if(!/^\d+(?:\.0+)?$/.test(value) || value.split(".")[0].length>15 ||
       (fmt && !/^(?:0{1,128}|@|General|#,##0)$/i.test(fmt)))
      return {text:"",issue:"numeric"};
    const digits=value.split(".")[0];
    return {text:/^0+$/.test(fmt)?digits.padStart(fmt.length,"0"):digits};
  }
  for(const row of Array.from(body.children)){
    if(row.localName!=="row") continue;
    const r=Number(row.getAttribute("r") || (line+1));
    if(!Number.isSafeInteger(r)||r<=line||r>1048576) reject();
    line=r;
    let col=0;
    const person={id:"",name:"",department:""};
    let touched=false;
    const last=errors.length;
    for(const c of Array.from(row.children)){
      if(c.localName!=="c") continue;
      const addr=c.getAttribute("r");
      if(addr){
        const match=/^([A-Z]{1,3})(\d+)$/i.exec(addr);
        if(!match || Number(match[2])!==r) reject();
        let index=0;
        for(const ch of match[1].toUpperCase()) index=index*26+ch.charCodeAt(0)-64;
        if(index<=col || index>16384) reject();
        col=index;
      } else col++;
      const key=fields.get(col);
      if(header && !key) continue;
      const {text,issue}=readCell(c);
      if(!text && !issue) continue;
      touched=true;
      if(issue){
        if(issue==="formula") error(r,cn?"请把公式粘贴为值。":"Paste formulas as values.");
        else if(issue==="numeric") error(r,cn?"请用文本格式填写编号或长数字。":"Use text format for IDs or long numbers.");
        else error(r,cn?"请检查单元格是否为有效文本。":"Check for invalid or error cells.");
        break;
      }
      if(!header){
        const field=heading(text);
        if(!field) continue;
        if(Array.from(fields.values()).includes(field)){
          error(r,cn?"同一列名出现多次。":"Duplicate column header."); break;
        }
        fields.set(col,field);
      }else if(key) person[key]=text;
    }
    if(!touched) continue;
    if(!header){
      if(!errors.length && (!Array.from(fields.values()).includes("id") || !Array.from(fields.values()).includes("name")))
        error(r,cn?"表头须包含「员工编号」和「姓名」。":"Headers must include Employee ID and Name.");
      if(errors.length) return {rows:[],errors};
      header=true; continue;
    }
    if(errors.length===last){
      if(!person.id || !person.name) error(r,cn?"员工编号和姓名不能为空。":"Employee ID and name are required.");
      else if(person.id.length>128 || person.name.length>128 || person.department.length>256)
        error(r,cn?"编号、姓名最多 128 个字符，部门最多 256 个字符。":"Maximum 128 characters for ID/name, 256 for department.");
      else if(Object.values(person).some(x=>badText.test(x)))
        error(r,cn?"请删除换行符或不可见控制字符。":"Remove line breaks or hidden control characters.");
      else {
        const k=person.id.normalize("NFKC").trim().toUpperCase(), first=seen.get(k);
        if(first) error(r,cn?"员工编号与第 "+first+" 行重复。":"Duplicate ID, first seen on row "+first+".");
        else {seen.set(k,r); rows.push(person);}
      }
    }
    if(rows.length>MAX_ROWS) reject("rows");
    if(errors.length>=MAX_ERRORS){errors.push(cn?"仅显示前 30 个问题。":"Only the first 30 issues are shown.");break;}
  }
  if(!rows.length&&!errors.length) errors.push(cn?"名单为空，请在表头下填写员工编号和姓名。":"Empty roster. Enter IDs and names under the headings.");
  return {rows: errors.length ? [] : rows, errors};
}

export async function readRosterXlsx(input: File | Blob | ArrayBuffer | Uint8Array, lang = "en"): Promise<RosterPreview> {
  const cn=zh(lang);
  try{
    if(input instanceof Blob && "name" in input && !/\.xlsx$/i.test(String(input.name))) reject();
    if((input instanceof Blob ? input.size : input.byteLength)>MAX_FILE) reject("size");
    const bytes=input instanceof Blob ? new Uint8Array(await input.arrayBuffer())
      : input instanceof Uint8Array ? input : new Uint8Array(input);
    const xml=openZip(bytes);
    const wb=await xml("xl/workbook.xml","workbook");
    const sheet=nodes(wb,"sheet").find(s=>!s.hasAttribute("state")||s.getAttribute("state")==="visible");
    const id=sheet?.getAttributeNS(officeRel,"id") || sheet?.getAttribute("r:id");
    if(!id) reject();
    const rels=nodes(await xml("xl/_rels/workbook.xml.rels","Relationships"),"Relationship");
    const rel=rels.find(x=>x.getAttribute("Id")===id && x.getAttribute("Type")?.endsWith("/worksheet"));
    const target=rel?.getAttribute("Target");
    if(!target || rel?.getAttribute("TargetMode")==="External" ||
        !/^(?:\/xl\/|\.\/)?worksheets\/[^\/\\:]+\.xml$/i.test(target)) reject();
    const path=target.startsWith("/")?target.slice(1):"xl/"+target.replace(/^\.\//,"");
    const shared=nodes(await xml("xl/sharedStrings.xml","sst",true),"si").map(el=>excelText(richText(el)));
    const styles=await xml("xl/styles.xml","styleSheet",true);
    const formats=new Map(nodes(styles,"numFmt").map(el=>[el.getAttribute("numFmtId"),el.getAttribute("formatCode")||""]));
    const styleCodes=nodes(nodes(styles,"cellXfs")[0],"xf").map(x=>{
      const fmt=x.getAttribute("numFmtId")||"0";
      return formats.get(fmt) ?? (["0","1","3","49"].includes(fmt)?"":"special");
    });
    const page=await xml(path,"worksheet");
    if(!page) reject();
    return parseSheet(page,shared,styleCodes,cn);
  }catch(e){
    const code=e instanceof Error?e.message:"";
    const problem = code==="size" ? (cn?"文件过大，请保留名单工作表并另存为不超过 12 MB 的 .xlsx。":"Workbook too large. Save just the roster as an .xlsx under 12 MB.")
      : code==="rows" ? (cn?"每次最多导入 20,000 人，请分批导入。":"Import up to 20,000 people per file.")
      : code==="browser" ? (cn?"浏览器不支持解压，请使用新版 Chrome 或 Edge。":"Use a recent Chrome or Edge version to unpack this workbook.")
      : (cn?"无法读取文件。请用模板另存为未加密的 .xlsx，名单放在首个可见工作表。":"Could not read workbook. Save an unencrypted .xlsx with the roster on the first visible sheet.");
    return {rows:[],errors:[problem]};
  }
}
export const readRoster=readRosterXlsx;

/** The app writes a STORE/UTF-8 ZIP. SpreadsheetML contents are created in
 * memory; Excel does not require DEFLATE for workbook entries. */
function makeWorkbook(parts: Record<string,string>): Blob {
  const data: BlobPart[]=[], directory: Uint8Array[]=[];
  let offset=0;
  for(const [path,xml] of Object.entries(parts)){
    const file=encoder.encode(path), bytes=encoder.encode(xmlHead+xml);
    const local=new Uint8Array(30+file.length), L=new DataView(local.buffer);
    L.setUint32(0,0x04034b50,true); L.setUint16(4,20,true); L.setUint16(6,0x800,true);
    L.setUint16(12,0x21,true); L.setUint32(14,crc32(bytes),true);
    L.setUint32(18,bytes.length,true); L.setUint32(22,bytes.length,true);
    L.setUint16(26,file.length,true); local.set(file,30);
    const entry=new Uint8Array(46+file.length), C=new DataView(entry.buffer);
    C.setUint32(0,0x02014b50,true); C.setUint16(4,20,true);
    entry.set(local.subarray(4,30),6); C.setUint32(42,offset,true); entry.set(file,46);
    data.push(local.buffer,bytes.buffer); directory.push(entry); offset+=local.length+bytes.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true); end.setUint16(8,directory.length,true); end.setUint16(10,directory.length,true);
  end.setUint32(12,directory.reduce((n,b)=>n+b.length,0),true); end.setUint32(16,offset,true);
  return new Blob([...data,...directory.map(x=>x.slice().buffer),end.buffer],{type:MIME});
}
function escapeText(value: string){
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"")
    .replace(/_x([0-9A-Fa-f]{4})_/g,"_x005F_x$1_")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}
function stringCell(addr:string,value:string,style=1) {
  // Always write literal strings (including =, +, -, @). Never synthesize <f>.
  return '<c r="'+addr+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+escapeText(value)+'</t></is></c>';
}
const historyStyles='<styleSheet xmlns="'+sheetNS+'">'+
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts>'+
  '<fonts count="2">'+["","<b/>"].map(b=>'<font>'+b+'<sz val="10"/><color rgb="FF233B50"/><name val="Helvetica Neue"/></font>').join("")+'</fonts>'+
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills>'+
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="4">'+[0,49,49,164].map((fmt,i)=>'<xf numFmtId="'+fmt+'" fontId="'+(i===2?1:0)+'" fillId="'+(i===2?2:0)+
    '" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyNumberFormat="1">'+
    '<alignment horizontal="'+(i===1?"left":"center")+'" vertical="center" wrapText="'+(i===1?1:0)+'"/></xf>').join("")+
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/**
 * One row per confirmed winner, ordered as provided. Dates are native Excel
 * timestamps in the operator's local time. Round is the confirmation order;
 * include Ball only when the draw actually recorded a number.
 */
export function historyXlsx(rows:readonly HistoryRow[],lang="en"): Blob {
  const cn=zh(lang), balls=rows.some(row=>row.ball!=null);
  const heads=cn?["开奖轮次","奖项","员工编号","姓名","部门","确认时间（本地）"]:["Round","Prize","Employee ID","Name","Department","Confirmed (local time)"];
  const widths=[14,27,24,26,30,28];
  if(balls){ heads.push(cn?"球号":"Ball"); widths.push(12); }
  const column=(i:number)=>String.fromCharCode(65+i);
  const cells=rows.map((item,i)=>{
    const n=i+2, date=new Date(item.confirmedAt);
    const serial=(date.getTime()-date.getTimezoneOffset()*60000)/86400000+25569;
    const round=item.round??"";
    return '<row r="'+n+'">'+(typeof round==="number" && Number.isSafeInteger(round)
      ? '<c r="A'+n+'"><v>'+round+'</v></c>': stringCell("A"+n,String(round)))+
      stringCell("B"+n,item.prize)+stringCell("C"+n,item.id)+stringCell("D"+n,item.name)+stringCell("E"+n,item.department||"")+
      (Number.isFinite(serial)?'<c r="F'+n+'" s="3"><v>'+serial+'</v></c>':stringCell("F"+n,String(item.confirmedAt)))+
      (balls?stringCell("G"+n,String(item.ball??"")):"")+'</row>';
  });
  const range='A1:'+column(heads.length-1)+(rows.length+1);
  const sheet='<worksheet xmlns="'+sheetNS+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'+
    '<dimension ref="'+range+'"/><sheetViews><sheetView showGridLines="0" workbookViewId="0">'+
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="15"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+
    '</cols><sheetData><row r="1" ht="17" customHeight="1">'+heads.map((text,i)=>stringCell(column(i)+"1",text,2)).join("")+
    '</row>'+cells.join("")+'</sheetData><autoFilter ref="'+range+'"/>'+
    '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  return makeWorkbook({
    "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
      '<Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":'<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+officeRel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":'<workbook xmlns="'+sheetNS+'" xmlns:r="'+officeRel+'"><bookViews><workbookView/></bookViews><sheets><sheet name="'+
      (cn?"中奖记录":"Confirmed winners")+'" sheetId="1" r:id="rId1"/></sheets><calcPr calcMode="autoNoTable" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>',
    "xl/_rels/workbook.xml.rels":'<Relationships xmlns="'+packageRel+'"><Relationship Id="rId1" Type="'+officeRel+'/worksheet" Target="worksheets/sheet1.xml"/>'+
      '<Relationship Id="rId2" Type="'+officeRel+'/styles" Target="styles.xml"/>'+
      '<Relationship Id="rId3" Type="'+officeRel+'/theme" Target="theme/theme1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":sheet,
    "xl/styles.xml":historyStyles,
    "xl/theme/theme1.xml":historyTheme,
  });
}
export function historyFromDraws(draws: readonly DrawInput[],lang="en"): Blob {
  const rows:HistoryRow[]=[];
  let round=0;
  for(const draw of draws){
    if(draw.confirmedAt==null) continue;
    round++;
    for(const p of draw.winners) rows.push({...p,prize:draw.prize.name,round,confirmedAt:draw.confirmedAt});
  }
  return historyXlsx(rows,lang);
}
export function downloadXlsx(blob:Blob,filename:string):void {
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  try {
    a.href=url; a.download=/\.xlsx$/i.test(filename)?filename:filename+".xlsx";
    a.hidden=true; document.body.appendChild(a); a.click();
  } finally {
    a.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
}
export function templateXlsx(lang="en"): Blob {
  return new Blob([Uint8Array.from(atob(zh(lang)?templateZh:templateEn),c=>c.charCodeAt(0))],{type:MIME});
}

// Same font theme as the blank templates, including Normal, major and minor fonts.
const historyTheme="<a:theme name=\"Meow Lotto\" xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\"><a:themeElements><a:clrScheme name=\"Meow Lotto\"><a:dk1><a:sysClr val=\"windowText\" lastClr=\"000000\" /></a:dk1><a:lt1><a:sysClr val=\"window\" lastClr=\"FFFFFF\" /></a:lt1><a:dk2><a:srgbClr val=\"0E2841\" /></a:dk2><a:lt2><a:srgbClr val=\"E8E8E8\" /></a:lt2><a:accent1><a:srgbClr val=\"156082\" /></a:accent1><a:accent2><a:srgbClr val=\"E97132\" /></a:accent2><a:accent3><a:srgbClr val=\"196B24\" /></a:accent3><a:accent4><a:srgbClr val=\"0F9ED5\" /></a:accent4><a:accent5><a:srgbClr val=\"A02B93\" /></a:accent5><a:accent6><a:srgbClr val=\"4EA72E\" /></a:accent6><a:hlink><a:srgbClr val=\"467886\" /></a:hlink><a:folHlink><a:srgbClr val=\"96607D\" /></a:folHlink></a:clrScheme><a:fontScheme name=\"Office\"><a:majorFont><a:latin typeface=\"Helvetica Neue\" /><a:ea typeface=\"Calibri Light\" /><a:cs typeface=\"Calibri Light\" /></a:majorFont><a:minorFont><a:latin typeface=\"Helvetica Neue\" /><a:ea typeface=\"Calibri\" /><a:cs typeface=\"Calibri\" /></a:minorFont></a:fontScheme><a:fmtScheme name=\"Meow Lotto\"><a:fillStyleLst><a:solidFill><a:schemeClr val=\"phClr\" /></a:solidFill><a:gradFill><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"67000\" /><a:lumMod val=\"110000\" /><a:satMod val=\"105000\" /></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:tint val=\"73000\" /><a:lumMod val=\"105000\" /><a:satMod val=\"103000\" /></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:tint val=\"81000\" /><a:lumMod val=\"105000\" /><a:satMod val=\"109000\" /></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\" /></a:gradFill><a:gradFill><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"94000\" /><a:lumMod val=\"102000\" /><a:satMod val=\"103000\" /></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:shade val=\"100000\" /><a:lumMod val=\"100000\" /><a:satMod val=\"110000\" /></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:shade val=\"78000\" /><a:lumMod val=\"99000\" /><a:satMod val=\"120000\" /></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\" /></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w=\"12700\"><a:solidFill><a:schemeClr val=\"phClr\" /></a:solidFill><a:prstDash val=\"solid\" /></a:ln><a:ln w=\"19050\"><a:solidFill><a:schemeClr val=\"phClr\" /></a:solidFill><a:prstDash val=\"solid\" /></a:ln><a:ln w=\"25400\"><a:solidFill><a:schemeClr val=\"phClr\" /></a:solidFill><a:prstDash val=\"solid\" /></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst /></a:effectStyle><a:effectStyle><a:effectLst /></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad=\"57150\" dist=\"19050\" dir=\"5400000\"><a:srgbClr val=\"000000\"><a:alpha val=\"63000\" /></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val=\"phClr\" /></a:solidFill><a:solidFill><a:schemeClr val=\"phClr\"><a:tint val=\"95000\" /><a:satMod val=\"170000\" /></a:schemeClr></a:solidFill><a:gradFill><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"93000\" /><a:shade val=\"98000\" /><a:lumMod val=\"102000\" /><a:satMod val=\"150000\" /></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:tint val=\"98000\" /><a:shade val=\"90000\" /><a:lumMod val=\"103000\" /><a:satMod val=\"130000\" /></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:shade val=\"63000\" /><a:satMod val=\"120000\" /></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\" /></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>";

// Two frozen-header, empty .xlsx workbooks generated with @oai/artifact-tool.
// Embedding the binary here keeps templates available in offline single-file builds.
// Each has three text columns (ID, Name, Department), preformatted for 1000 entries.
const templateZh=
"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aluGahupWopq1tW2DNY2krUU1ayt7Zmt7WRrKapbW9szW9vJ1lJUt7a2Z7a2k62lqG5tbc9sbSdbS1Hd2tqe2dpOtpaiurW1PbO1nWwtRXVra3tmazvZWorq1tb2zNZ2srUU1a2t7Zmt7WRrKapbW9szW9vJ1lJUt7a2Z7a2k62lqG5tbc9sbSdbS1Hd2tqe2dpOtpaiurW1PbO1nWwtRXVra3tmazvZWor6IMJx2aqQraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiur+3tXw4lW8eRWvXvV3r4aXr+Ltq3j96h+4fzW8gBVvYMUrWO2qhJew4i2seA2rv4c1vIgVb2LFq1j9XazhZax4Gytex+rvYw0vZMUbWfFKVn8na3gpK97Kitey+ntZw4tZ8WZWvJrV380aXs6Kt7Pi9azW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbU9s7WdbC1FdWtre2ZrO9laiurW1vbM1naytRTVra3tma3tZGspqltb2zNb28nWUlS3trZntraTraWobm1tz2xtJ1tLUd3a2p7Z2k62lqK6tbWV2doiW0tRZW1tZba2yNZSVFlbW5mtLbK1FFXW1lZma4tsLUWVtbWV2doiW0tRZW1tZba2yNZSVFlbW5mtLbK1FFXW1lZma4tsLUWVtbWV2doiW0tRZW1tZba2yNZSVFlbW5mtLbK1FFXW1lZma4tsLUWVtbWV2doiW0tRZW1tZba2yNZSVFlbW5mtLbK1FPVBhOOyVSFbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1FlbW1ltrbI1lJUWVtbma0tsrUUVdbWVmZri2wtRZW1tZXZ2iJbS1Flbe3IbO0gW0tRw9rakdnaQbaWooa1tSOztYNsLUUNa2tHZmsH2VqKGtbWjszWDrK1FDWsrR2ZrR1kaylqWFs7Mls7yNZS1LC2dmS2dpCtpahhbe3IbO0gW0tRw9rakdnaQbaWooa1tSOztYNsLUUNa2tHZmsH2VqKGtbWjszWDrK1FDWsrR2ZrR1kaylqWFs7Mls7yNZS1AcRjstWhWwtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZLZ2kK2lqGFt7chs7SBbS1HD2tqR2dpBtpaihrW1I7O1g2wtRQ1ra0dmawfZWooa1taOzNYOsrUUNaytHZmtHWRrKWpYWzsyWzvI1lLUsLZ2ZrZ2kq2lqGlt7cxs7SRbS1HT2tqZ2dpJtpaiprW1M7O1k2wtRU1ra2dmayfZWoqa1tbOzNZOsrUUNa2tnZmtnWRrKWpaWzszWzvJ1lLUtLZ2ZrZ2kq2lqGlt7cxs7SRbS1HT2tqZ2dpJtpaiprW1M7O1k2wtRU1ra2dmayfZWoqa1tbOzNZOsrUUNa2tnZmtnWRrKeqDCMdlq0K2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbOzNbO8nWUtS0tnZmtnaSraWoaW3tzGztJFtLUdPa2pnZ2km2lqKmtbUzs7WTbC1FTWtrZ2ZrJ9laiprW1s7M1k6ytRQ1ra2dma2dZGspalpbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRT1QYTjslUhW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrV2ZrV1kaylqWVu7Mlu7yNZS1LK2dmW2dpGtpahlbe3KbO0iW0tRy9raldnaRbaWopa1tSuztYtsLUUta2tXZmsX2VqKWtbWrszWLrK1FLWsrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK+iDCcdmqkK2lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1tbuzNZusrUUta2t3Zmt3WRrKWpbW7szW7vJ1lLUtrZ2Z7Z2k62lqG1t7c5s7SZbS1Hb2tqd2dpNtpaitrW1O7O1m2wtRW1ra3dmazfZWora1taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRX0Q4bhsVcjWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrT2ZrD9laijrW1p7M1h6ytRR1rK09ma09ZGsp6lhbezJbe8jWUtSxtvZktvaQraWoY23tyWztIVtLUcfa2pPZ2kO2lqKOtbUns7WHbC1FHWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqI+iHBctipkaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61tTeztZdsLUVda2tvZmsv2VqKutbW3szWXrK1FHWtrb2Zrb1kaynqWlt7M1t7ydZS1LW29ma29pKtpahrbe3NbO0lW0tR19ram9naS7aWoq61te1Zhmu/+7z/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";
const templateEn=
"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Q2IwuP0BUEsDBBQAAAAIACoHkV1oT5o5bioAANqzAQAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDEueG1sjdxfjx3WeZ3x+34KgjduL2px73f/NSwH6XLTBEgLo3Gaa1oaWUQkDkFOLKefviRlOWb5YHldkfPMObPPEaEFcuaH/cu/+eP33z37w8Pbd68eX3/5s/bzFz979vD6q8evX73+/Zc/++ff/t1/PT/7m1/9p1/+8Rc/PL7913ffPjw8PXv/jNfvfvHHL59/+/T05hdffPHuq28fvn/57uePbx5ev//cN49vv3/59P7Dt7//4t2btw8vv/74tO+/+6K/eLG++P7lq9fPf/X+C36sv3n74bdvXv7+4Z8env75zW/ePvvm1dNvH3/zPnz5vD3/4le//OKTR3787f959fDDu08+evbu28cf/sfbV1//46vXD+++fP7i+bMPr/d3j4//+uHT//D1h/TjSa8fnv37P7357tXTh6//7OnxzT8+fPOkh++++/L53/bnz15+9fTqDw+/ef+wL5//7vHp6fH7D59//uzd08un9+mbt4//9+H1X76uD1//04/+46X93cf/FO/f1NcP37z8t++e/vfjD3//8Or33344e374In/8xVeP373706/Pvn/1+uOL+v7lHz/++sOrr5++/fJ5H8+fffvq668fXn98Y1/927v3r+pffvxc+/NX+fHZ/U/P7v/x7JU/u/707Przs+uvnf3Ff7yFj2/51y+fXn744O3jD8/efnwXH9/t+Om5f37/H/84vvrwmL99/6D3f2b7/Z/Gl8/fPb39+Jk//Oq/f//mu8d/f3h49g+//nDKH34868/P+m/8rP/18vsHerj44b9+ePPy7dP3D6+fnv3nxzdP7/8nePndf/nk+V98fC9/8ZZ68pb6x9PqT/99P77ez5P+In12TCXH1OfHfJ5U5piRHDM+P+bzpGGOmckx8/NjPk+a5piVHLM+P+bzpGWO2ckx+/NjPk/a5piTHHM+P+bzpGOOuckx9/NjPk+65pj2ItqCF58fBE1/2T4/KpudBkd93vSX7fOjojlosAfQ1NwitGgSGmwCNDW3Ci2ahQa7AE3NLUOLpqHBNkBTc+vQonlosA/Q1NxCtGgiGmwENDW3Ei2aiQY7AU3NLUWLpqLBVkBTc2vRo7XosBbQ1N1a9GgtOqwFNHW3Fj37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tnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2pXZ2kW2lqKWtbUrs7WLbC1FLWtrV2ZrF9lailrW1q7M1i6ytRS1rK1dma1dZGspallbuzJbu8jWUtSytnZltnaRraWoZW3tymztIltLUcva2p3Z2k22lqK2tbU7s7WbbC1FbWtrd2ZrN9laitrW1u7M1m6ytRS1ra3dma3dZGspaltbuzNbu8nWUtS2tnZntnaTraWobW3tzmztJltLUdva2p3Z2k22lqK2tbU7s7WbbC1FbWtrd2ZrN9laitrW1u7M1m6ytRS1ra3dma3dZGspaltbuzNbu8nWUtS2tnZntnaTraWoTyIcl60K2VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3ObO0mW0tR29randnaTbaWora1tTuztZtsLUVta2t3Zms32VqK2tbW7szWbrK1FLWtrd2Zrd1kaylqW1u7M1u7ydZS1La2dme2dpOtpahtbe3JbO0hW0tRx9rak9naQ7aWoo61tSeztYdsLUUda2tPZmsP2VqKOtbWnszWHrK1FHWsrT2ZrT1kaynqWFt7Mlt7yNZS1LG29mS29pCtpahjbe3JbO0hW0tRx9rak9naQ7aWoo61tSeztYdsLUUda2tPZmsP2VqKOtbWnszWHrK1FHWsrT2ZrT1kaynqWFt7Mlt7yNZS1CcRjstWhWwtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2ZLb2kK2lqGNt7cls7SFbS1HH2tqT2dpDtpaijrW1J7O1h2wtRR1ra09maw/ZWoo61taezNYesrUUdaytPZmtPWRrKepYW3syW3vI1lLUsbb2Zrb2kq2lqGtt7c1s7SVbS1HX2tqb2dpLtpairrW1N7O1l2wtRV1ra29may/ZWoq61tbezNZesrUUda2tvZmtvWRrKepaW3szW3vJ1lLUtbb2Zrb2kq2lqGtt7c1s7SVbS1HX2tqb2dpLtpairrW1N7O1l2wtRV1ra29may/ZWoq61tbezNZesrUUda2tvZmtvWRrKeqTCMdlq0K2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpbezNbe8nWUtS1tvZmtvaSraWoa23tzWztJVtLUdfa2pvZ2ku2lqKutbU3s7WXbC1FXWtrb2ZrL9lairrW1t7M1l6ytRR1ra29ma29ZGsp6lpb215kuPbHx/3/B2LVp5WOjKblx8fBkTAun9afjnz/67tvHx6efv3y6eWHx755+fuH//ny7e9fvX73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";
