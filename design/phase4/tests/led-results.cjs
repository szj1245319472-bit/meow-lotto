const assert=require("node:assert/strict"),fs=require("node:fs"),p=require("node:path"),vm=require("node:vm");
const text=fs.readFileSync(p.join(__dirname,"../../led-results.js"),"utf8");
const code=vm.runInNewContext(text+";({stageLedOutcome,stageLedDir,stageLedClean,stageLedFit})");
const data=Array.from({length:1000},(_,i)=>({number:i+1,name:"虛構 👩🏽‍💻 人工 "+(i+1),id:"SECRET-"+i,department:"PRIVATE"}));
const collect=[];
for(let page=1;page<=167;page++){
 const frame=code.stageLedOutcome(data,true,page);
 assert.equal(frame.pages,167);assert.equal(frame.page,page);
 assert.equal(frame.rows.length,page===167?4:6);assert.equal(frame.rows[0].number,(page-1)*6+1);
 for(const row of frame.rows){assert.ok(!Object.hasOwn(row,"id"));assert.ok(!Object.hasOwn(row,"department"));collect.push(row.number);}
}
assert.equal(new Set(collect).size,1000);
assert.equal(code.stageLedOutcome(data,true,-10).page,1);assert.equal(code.stageLedOutcome(data,true,1100).page,167);
assert.equal(code.stageLedOutcome([],true,1),null);
assert.equal(code.stageLedOutcome(data.slice(0,3),false,1,5).shown,3);
assert.equal(code.stageLedDir("ليلى أحمد"),"rtl");assert.equal(code.stageLedDir("林曉星"),"ltr");
assert.equal(code.stageLedClean("林\u202e 漢\n <img>"),"林 漢 <img>");
const shape={measureText:label=>({width:Array.from(label).length})};
assert.equal(code.stageLedFit(shape,"A👩🏽‍💻B",5),"A…");
assert.equal(code.stageLedFit(shape,"Jordan","7"),"Jordan");
console.log("PASS: 1,000 LED rows across 167 pages, complete coverage, plain text and RTL, grapheme-safe truncation, no employee IDs or departments.");
