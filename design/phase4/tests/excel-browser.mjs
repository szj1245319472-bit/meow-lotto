/**
 * Node 24: node design/phase4/tests/excel-browser.mjs > excel-qa.html
 * Open the resulting *test page* in a recent browser, then discard it.
 * Optional first argument: a synthetic compressed workbook with 1,000 test
 * rows, headers 员工编号/姓名/部门（选填）, IDs 000001…001000. Never use
 * private data: the optional synthetic fixture is embedded in that page.
 * Runtime and these tests need no packages, network, or persisted app state.
 */
import { readFileSync } from "node:fs"
import { stripTypeScriptTypes } from "node:module"

async function excelTests(sample) {
  const passed=[]
  function ok(condition, check){
    if(!condition) throw new Error(check)
    passed.push(check)
  }
  async function rejectFile(file, message, check, locale="en"){
    const result=await readRosterXlsx(file, locale)
    ok(!result.rows.length && message.test(result.errors.join("\n")),check+" (no partial rows)")
  }
  const localSheet = (body, styles="", strings="", target="worksheets/sheet2.xml") => makeWorkbook({
    "xl/workbook.xml":'<workbook xmlns="'+sheetNS+'" xmlns:r="'+officeRel+'"><sheets><sheet state="hidden" r:id="hidden"/><sheet r:id="roster"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<Relationships xmlns="'+packageRel+'"><Relationship Id="roster" Target="'+target+'" Type="'+officeRel+'/worksheet"/></Relationships>',
    "xl/worksheets/sheet2.xml":'<worksheet xmlns="'+sheetNS+'"><sheetData>'+body+'</sheetData></worksheet>',
    ...(styles ? {"xl/styles.xml":styles} : {}),
    ...(strings ? {"xl/sharedStrings.xml": strings} : {})
  })
  const h='<row r="1">'+stringCell("A1","Employee ID")+stringCell("B1","Name")+'</row>'
  const person=(r,id,name)=>'<row r="'+r+'">'+stringCell("A"+r,id)+stringCell("B"+r,name)+'</row>'
  const good=person(2,"0001","李明")
  for(const lang of ["zh","en"]){
    const blob=templateXlsx(lang)
    ok(blob.type===MIME && new Uint8Array(await blob.arrayBuffer()).slice(0,2).join(",")==="80,75",lang+" template is an Excel ZIP")
    await rejectFile(blob,lang==="zh"?/名单为空/:/Empty roster/,lang+" template has correct headers and no placeholder entrants",lang)
  }
  if(sample) {
    const uploaded=new File([Uint8Array.from(atob(sample), c=>c.charCodeAt(0))],"synthetic.xlsx",{type:MIME})
    const start=performance.now()
    const parsed=await readRosterXlsx(uploaded,"zh")
    ok(!parsed.errors.length && parsed.rows.length===1000 &&
      parsed.rows.every((r,i)=>r.id===String(i+1).padStart(6,"0") && r.name && r.department),
      "Independent compressed 1,000-row File: "+Math.round(performance.now()-start)+" ms")
  }
  const fixture=localSheet(h+good+'<row r="3"/>'+person(7,"  0002 ", " 李明 "))
  const read=await readRosterXlsx(await fixture.arrayBuffer())
  ok(!read.errors.length && read.rows.length===2 && read.rows[1].name==="李明" &&
     read.rows[1].id==="0002" && read.rows[0].department==="","Repeated names, trimmed fields, sparse rows and optional department")
  await rejectFile(localSheet(h+good+person(9,"０００１","同编号")),/第 9 行.*第 2 行/,"Unicode duplicate IDs report both row numbers","zh")
  await rejectFile(localSheet(h+person(2,"idA","Sample")+person(3,"IDA","Sample")),/Row 3.*row 2/,"Case-insensitive duplicate IDs")
  await rejectFile(localSheet(h+good+person(7,"","No ID")),/Row 7/,"Missing ID")
  await rejectFile(localSheet(h+good+person(4,"Z","  ")),/Row 4/,"Missing name")
  await rejectFile(localSheet(h+good+person(4,"Z","a".repeat(129))),/Row 4/,"Name length limit")
  await rejectFile(localSheet(h+good+person(4,"Z","bad\u200bname")),/Row 4/,"Invisible controls")
  await rejectFile(localSheet(h.replace("</row>",stringCell("C1","工号")+"</row>")+good),/Duplicate column/,"Duplicate headers across languages")
  await rejectFile(localSheet(h.replace("Employee ID","CODE")+good),/Headers/,"Required ID header")
  await rejectFile(localSheet(h+good+'<row r="3"><c r="A3"><f>1+1</f><v>2</v></c>'+stringCell("B3","name")+'</row>'),/Row 3.*formulas/,"Formula with cached result")
  await rejectFile(localSheet(h+good+'<row r="3"><c r="A3"><v>1234567890123456</v></c>'+stringCell("B3","X")+'</row>'),/Row 3.*text/,"Reject unsafe 16-digit numeric IDs")
  await rejectFile(localSheet(h+good,"","","https://example.invalid/s.xml"),/Could not read/,"Never follow linked worksheets")
  await rejectFile(localSheet(h+good+'<!DOCTYPE bad>'),/Could not read/,"Reject DTDs")
  await rejectFile(new Uint8Array(12*1024*1024+1),/large/,"Compressed size cap")
  await rejectFile(new Uint8Array([1,2,3]),/Could not read/,"Truncated file")
  const corrupt=new Uint8Array(await fixture.arrayBuffer())
  corrupt[70]^=1
  await rejectFile(corrupt,/Could not read/,"Checksum verification")
  const custom=localSheet(
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>'+
    '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="1"><v>123</v></c></row>',
    '<styleSheet><numFmts><numFmt numFmtId="166" formatCode="000000"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="166"/></cellXfs></styleSheet>',
    '<sst><si><t>姓名</t></si><si><t>工号</t></si><si><r><t>张</t></r><r><t>三</t></r><rPh><t>pinyin</t></rPh></si></sst>',"/xl/worksheets/sheet2.xml")
  const rich=await readRosterXlsx(custom)
  ok(!rich.errors.length && rich.rows[0].name==="张三" && rich.rows[0].id==="000123",
    "Shared strings, rich text, phonetic guides, custom zero-padded IDs, reordered columns")
  const winners=Array.from({length:1000},(_,i)=>({id:String(i+1).padStart(6,"0"),name:"测试 "+i,department:"Team "+i%10}))
  winners[0].name="=1+1"
  winners[1].name="@someone & <tag>"
  winners[2].name="-cost + _x0041_ 😺"
  const draw={id:"d1",prize:{id:"p",name:"+Prize"},winners,createdAt:"2026-12-01T10:30:00+08:00"}
  const file=historyFromDraws([draw,{...draw,id:"d2",confirmedAt:"2026-12-01T10:31:02+08:00"}],"zh")
  const bytes=new Uint8Array(await file.arrayBuffer())
  const doc=await openZip(bytes)("xl/worksheets/sheet1.xml","worksheet")
  ok(nodes(doc,"f").length===0 && nodes(doc,"row").length===1001 && nodes(doc,"autoFilter")[0].getAttribute("ref")==="A1:F1001",
    "Only confirmed winners exported; no executable formulas, correct filter range")
  const cells=nodes(nodes(doc,"row")[1],"c")
  ok(cells[0].textContent==="1" && cells[1].textContent==="+Prize" &&
    cells[5].getAttribute("s")==="3" && Number(cells[5].textContent)>40000,"Numeric dates, prize text and round number")
  const start=performance.now()
  const reread=await readRosterXlsx(bytes)
  ok(!reread.errors.length && JSON.stringify(reread.rows)===JSON.stringify(winners),
    "1,000-row output round trip incl. literal =/@/Unicode: "+Math.round(performance.now()-start)+" ms")
  return passed
}

const code=stripTypeScriptTypes(readFileSync(new URL("../excel.ts",import.meta.url),"utf8"))
const sample=process.argv[2]?readFileSync(process.argv[2]).toString("base64"):""
const html=[
  '<!doctype html><meta charset="utf-8"><title>Excel QA</title><main><h1>Checking workbooks…</h1><pre></pre></main><script type="module">',
  code,excelTests.toString(),"try { const passed = await excelTests("+JSON.stringify(sample)+");",
  'document.querySelector("h1").textContent="PASS: "+passed.length+" checks";',
  'document.querySelector("pre").textContent=passed.join("\\n"); }',
  'catch(e) {document.querySelector("h1").textContent="FAIL: "+e.message;',
  'document.querySelector("pre").textContent=e.stack;}',
  '</script>'
]
process.stdout.write(html.join("\n"))
